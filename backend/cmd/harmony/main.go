// Package main 是 harmony 服务入口：为 Web 端与后续小程序提供 /api/v1 REST 接口，并托管 H5 构建产物。
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"

	bookapi "harmony/component/book/api"
	bookservice "harmony/component/book/service"
	bookstore "harmony/component/book/store"
	"harmony/component/config"
	healthapi "harmony/component/health/api"
	healthservice "harmony/component/health/service"
	personapi "harmony/component/person/api"
	personservice "harmony/component/person/service"
	personstore "harmony/component/person/store"
	recognizeapi "harmony/component/recognize/api"
	recognizeservice "harmony/component/recognize/service"
	recognizestore "harmony/component/recognize/store"
	recordapi "harmony/component/record/api"
	recordservice "harmony/component/record/service"
	recordstore "harmony/component/record/store"
	"harmony/infra/consts"
	"harmony/infra/logger"
	"harmony/infra/middleware"
	recognizemodel "harmony/infra/model/recognize"
	"harmony/infra/rdb"
	"harmony/infra/response"
	"harmony/migrate"
	"harmony/web"

	"gorm.io/gorm"
)

// version 由构建参数注入：-ldflags "-X main.version=$(git describe --tags --always)"。
var version = consts.ServiceVersion

func main() {
	// SetDefault 必须先于任何构造执行：每个 struct 都从默认 logger 构建自己的 logger，更早构建的会沿用旧输出。
	if err := logger.SetDefault(logger.WithConsole()); err != nil {
		fmt.Fprintf(os.Stderr, "set default logger failed: %v\n", err)
		os.Exit(1)
	}
	log := logger.New(logger.WithModule(consts.ServiceName))

	if len(os.Args) > 1 && !strings.HasPrefix(os.Args[1], "-") {
		command := os.Args[1]
		args := os.Args[2:]
		switch command {
		case "migrate":
			if err := runMigrate(args, log); err != nil {
				log.Error(context.Background()).Err(err).Msg("migrate failed")
				os.Exit(1)
			}
			return
		case "backup":
			if err := runBackup(args, log); err != nil {
				log.Error(context.Background()).Err(err).Msg("backup failed")
				os.Exit(1)
			}
			return
		default:
			fmt.Fprintf(os.Stderr, "unknown command %q; available: migrate, backup\n", command)
			os.Exit(2)
		}
	}

	fs := flag.NewFlagSet("harmony", flag.ExitOnError)
	configPath := fs.String("config", "", "YAML config file path; falls back to defaults and env vars")
	_ = fs.Parse(os.Args[1:])
	if err := config.Load(*configPath); err != nil {
		log.Error(context.Background()).Err(err).Msg("load config failed")
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := run(ctx, log, config.Global); err != nil {
		log.Error(ctx).Err(err).Msg("run server failed")
		os.Exit(1)
	}
}

func loadConfig(args []string) error {
	fs := flag.NewFlagSet("harmony", flag.ExitOnError)
	path := fs.String("config", "", "YAML config file path")
	_ = fs.Parse(args)
	return config.Load(*path)
}

// runMigrate 按配置驱动执行对应全量快照；快照可重复执行。
func runMigrate(args []string, log *logger.Logger) error {
	if err := loadConfig(args); err != nil {
		return err
	}
	cfg := config.Global.Database
	statements, err := migrate.Statements(cfg.Driver)
	if err != nil {
		return err
	}
	db, err := rdb.Open(cfg.ToRDB())
	if err != nil {
		return err
	}
	defer func() { _ = db.Close() }()
	if err := db.Transaction(func(tx *gorm.DB) error {
		for _, statement := range statements {
			if err := tx.Exec(statement).Error; err != nil {
				return fmt.Errorf("execute schema statement: %w", err)
			}
		}
		return migrate.EnsureColumns(tx)
	}); err != nil {
		return err
	}
	event := log.Info(context.Background()).Str("driver", cfg.Driver)
	if cfg.Driver == consts.DBDriverSQLite {
		mode, _ := db.JournalMode(context.Background())
		event = event.Str("path", cfg.Path).Str("journalMode", mode)
	} else {
		event = event.Str("host", cfg.Host).Int64("port", cfg.Port).Str("name", cfg.Name)
	}
	event.Msg("migrate done")
	return nil
}

// runBackup：SQLite 用 VACUUM INTO；MySQL 请用 mysqldump（见 deploy/backup.sh）。
func runBackup(args []string, log *logger.Logger) error {
	if err := loadConfig(args); err != nil {
		return err
	}
	cfg := config.Global
	if cfg.Database.Driver != consts.DBDriverSQLite {
		return fmt.Errorf("backup command only supports sqlite; use mysqldump for mysql")
	}
	db, err := rdb.Open(cfg.Database.ToRDB())
	if err != nil {
		return err
	}
	defer func() { _ = db.Close() }()
	if err := os.MkdirAll(cfg.Backup.Dir, 0o750); err != nil {
		return err
	}
	stamp := time.Now().Format("20060102-1504")
	target := filepath.Join(cfg.Backup.Dir, "harmony-"+stamp+".db")
	escaped := strings.ReplaceAll(target, "'", "''")
	if err := db.Get().Exec("VACUUM INTO '" + escaped + "'").Error; err != nil {
		return fmt.Errorf("vacuum into backup: %w", err)
	}
	if cfg.Backup.KeepDays > 0 {
		cutoff := time.Now().AddDate(0, 0, -cfg.Backup.KeepDays)
		entries, err := os.ReadDir(cfg.Backup.Dir)
		if err == nil {
			for _, entry := range entries {
				info, infoErr := entry.Info()
				if infoErr != nil || entry.IsDir() || !strings.HasPrefix(entry.Name(), "harmony-") {
					continue
				}
				if info.ModTime().Before(cutoff) {
					_ = os.Remove(filepath.Join(cfg.Backup.Dir, entry.Name()))
				}
			}
		}
	}
	log.Info(context.Background()).Str("path", target).Msg("backup done")
	return nil
}

// run 装配依赖、注册路由并提供 HTTP 服务，直到 ctx 结束。
func run(ctx context.Context, log *logger.Logger, cfg *config.Config) error {
	db, err := rdb.Open(cfg.Database.ToRDB())
	if err != nil {
		return fmt.Errorf("open database: %w", err)
	}
	opened := log.Info(ctx).Str("driver", db.Driver())
	if cfg.Database.Driver == consts.DBDriverSQLite {
		journalMode, modeErr := db.JournalMode(ctx)
		if modeErr != nil {
			log.Warn(ctx).Err(modeErr).Msg("check journal mode failed")
		} else {
			opened = opened.Str("path", cfg.Database.Path).Str("journalMode", journalMode)
		}
	} else {
		opened = opened.Str("host", cfg.Database.Host).Int64("port", cfg.Database.Port).Str("name", cfg.Database.Name)
	}
	opened.Msg("database opened")
	defer func() {
		closeErr := db.Close()
		if closeErr != nil {
			log.Error(ctx).Err(closeErr).Msg("close database failed")
		}
	}()

	personDao := personstore.NewPersonDao(db)
	bookDao := bookstore.NewBookDao(db)
	recordDao := recordstore.NewRecordDao(db)
	recognizeTaskDao := recognizestore.NewRecognizeTaskDao(db)

	healthSrv := healthservice.NewHealthSrv(db)
	personSrv := personservice.NewPersonSrv(personDao, recordDao)
	bookSrv := bookservice.NewBookSrv(bookDao, recordDao)
	recordSrv := recordservice.NewRecordSrv(recordDao, personDao, bookDao, personSrv)
	recognizer := recognizeservice.NewOpenAICompatRecognizer(cfg.Recognize)
	recognizeSrv := recognizeservice.NewRecognizeSrv(recognizeTaskDao, personDao, bookDao, personSrv, recordSrv,
		recognizer, cfg.Recognize, cfg.Storage.UploadDir)
	if err := recognizeSrv.FailStaleRecognizeTask(ctx, &recognizemodel.FailStaleRecognizeTaskParam{}); err != nil {
		log.Warn(ctx).Err(err).Msg("mark stale recognize tasks failed")
	}

	healthAPI := healthapi.NewHealthAPI(healthSrv)
	personAPI := personapi.NewPersonAPI(personSrv)
	bookAPI := bookapi.NewBookAPI(bookSrv)
	recordAPI := recordapi.NewRecordAPI(recordSrv)
	recognizeAPI := recognizeapi.NewRecognizeAPI(recognizeSrv)

	gin.SetMode(cfg.Server.Mode)
	engine := gin.New()
	engine.Use(gin.Recovery())
	engine.MaxMultipartMemory = 8 << 20

	v1 := engine.Group("/api/v1", middleware.RequestID(), middleware.Owner(), middleware.AccessLog())
	healthapi.RegisterRoutes(v1, healthAPI)
	personapi.RegisterRoutes(v1, personAPI)
	bookapi.RegisterRoutes(v1, bookAPI)
	recordapi.RegisterRoutes(v1, recordAPI)
	recognizeapi.RegisterRoutes(v1, recognizeAPI)

	if err := os.MkdirAll(cfg.Storage.UploadDir, 0o755); err != nil {
		return fmt.Errorf("create upload dir: %w", err)
	}
	registerH5(engine)

	addr := fmt.Sprintf("%s:%d", cfg.Server.Host, cfg.Server.Port)
	srv := &http.Server{Addr: addr, Handler: engine}
	log.Info(ctx).Str("addr", addr).Msg("harmony server listening")

	errCh := make(chan error, 1)
	go func() {
		err := srv.ListenAndServe()
		serveFailed := err != nil && !errors.Is(err, http.ErrServerClosed)
		if serveFailed {
			errCh <- err
		}
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), time.Second*5)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			return fmt.Errorf("shutdown server: %w", err)
		}
		return nil
	}
}

// registerH5 托管 make release 复制到 web/dist 的 H5 产物；未构建时只提供 API。
func registerH5(engine *gin.Engine) {
	var fileServer http.Handler
	if dist, err := fs.Sub(web.Files, "dist"); err == nil {
		if _, err := fs.Stat(dist, "index.html"); err == nil {
			fileServer = http.FileServer(http.FS(dist))
		}
	}
	engine.NoRoute(func(c *gin.Context) {
		path := c.Request.URL.Path
		if strings.HasPrefix(path, "/api/") || strings.HasPrefix(path, "/uploads/") {
			response.JSONError(c, response.NotFound("接口不存在", "route not found"))
			return
		}
		if fileServer == nil {
			c.String(http.StatusOK, "harmony API is running. Run `make release` to bundle the H5 build, or use `pnpm dev:h5`.")
			return
		}
		// H5 使用 hash 路由，静态服务器只需要按文件路径返回资源。
		fileServer.ServeHTTP(c.Writer, c.Request)
	})
}
