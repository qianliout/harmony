// Package rdb 提供 SQLite / MySQL 连接与事务封装，DAL 通过 rdb.Get() 使用。
package rdb

import (
	"context"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"

	"harmony/infra/consts"
)

// Config 是打开数据库连接所需的参数；Driver 决定走哪套字段。
type Config struct {
	Driver   string
	Path     string
	Host     string
	Port     int64
	User     string
	Password string
	Name     string
}

// MySQLDSN 生成 go-sql-driver/mysql 连接串。
func (c Config) MySQLDSN() string {
	user := url.UserPassword(c.User, c.Password).String()
	addr := fmt.Sprintf("%s:%d", c.Host, c.Port)
	query := url.Values{}
	query.Set("parseTime", "true")
	query.Set("loc", "Local")
	query.Set("charset", "utf8mb4")
	query.Set("timeout", "5s")
	query.Set("readTimeout", "10s")
	query.Set("writeTimeout", "10s")
	return fmt.Sprintf("%s@tcp(%s)/%s?%s", user, addr, c.Name, query.Encode())
}

// RDB 是 DAL 层唯一的数据库入口。
type RDB struct {
	db          *gorm.DB
	driver      string
	path        string
	journalMode string
}

// Open 按 Driver 打开 SQLite 或 MySQL。
func Open(cfg Config) (*RDB, error) {
	driver := strings.ToLower(strings.TrimSpace(cfg.Driver))
	switch driver {
	case consts.DBDriverSQLite:
		return openSQLite(cfg.Path)
	case consts.DBDriverMySQL:
		return openMySQL(cfg)
	default:
		return nil, fmt.Errorf("unsupported database driver %q", cfg.Driver)
	}
}

func openSQLite(path string) (*RDB, error) {
	if strings.TrimSpace(path) == "" {
		return nil, fmt.Errorf("database path is empty")
	}
	dir := filepath.Dir(path)
	if dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o750); err != nil {
			return nil, fmt.Errorf("create database dir: %w", err)
		}
	}
	dsn := "file:" + path +
		"?_pragma=journal_mode(WAL)" +
		"&_pragma=busy_timeout(5000)" +
		"&_pragma=foreign_keys(0)" +
		"&_pragma=synchronous(NORMAL)" +
		"&_txlock=immediate"
	gdb, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{
		Logger: gormlogger.Default.LogMode(gormlogger.Silent),
	})
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	sqlDB, err := gdb.DB()
	if err != nil {
		return nil, fmt.Errorf("database handle: %w", err)
	}
	sqlDB.SetMaxOpenConns(4)
	sqlDB.SetMaxIdleConns(4)
	sqlDB.SetConnMaxLifetime(0)

	var journalMode string
	if err := gdb.Raw("PRAGMA journal_mode").Scan(&journalMode).Error; err != nil {
		return nil, fmt.Errorf("check journal mode: %w", err)
	}
	return &RDB{db: gdb, driver: consts.DBDriverSQLite, path: path, journalMode: journalMode}, nil
}

func openMySQL(cfg Config) (*RDB, error) {
	if cfg.Host == "" || cfg.Port <= 0 || cfg.User == "" || cfg.Name == "" {
		return nil, fmt.Errorf("database host/port/user/name is required")
	}
	gdb, err := gorm.Open(mysql.Open(cfg.MySQLDSN()), &gorm.Config{
		Logger: gormlogger.Default.LogMode(gormlogger.Silent),
	})
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	sqlDB, err := gdb.DB()
	if err != nil {
		return nil, fmt.Errorf("database handle: %w", err)
	}
	sqlDB.SetMaxOpenConns(20)
	sqlDB.SetMaxIdleConns(5)
	sqlDB.SetConnMaxLifetime(time.Hour)

	pingCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(pingCtx); err != nil {
		_ = sqlDB.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}
	return &RDB{db: gdb, driver: consts.DBDriverMySQL}, nil
}

// New 用已有连接构造 RDB；测试传入事务句柄后，嵌套的 Transaction 走 savepoint，随外层回滚。
func New(db *gorm.DB, driver string) *RDB {
	return &RDB{db: db, driver: driver}
}

func (r *RDB) Get() *gorm.DB {
	return r.db
}

func (r *RDB) Driver() string {
	return r.driver
}

func (r *RDB) Path() string {
	return r.path
}

// JournalMode 返回 SQLite 启动时 PRAGMA journal_mode；MySQL 返回空串。
func (r *RDB) JournalMode(ctx context.Context) (string, error) {
	if r.driver != consts.DBDriverSQLite {
		return "", nil
	}
	if r.journalMode != "" {
		return r.journalMode, nil
	}
	var mode string
	if err := r.db.WithContext(ctx).Raw("PRAGMA journal_mode").Scan(&mode).Error; err != nil {
		return "", err
	}
	return mode, nil
}

func (r *RDB) Ping(ctx context.Context) error {
	sqlDB, err := r.db.DB()
	if err != nil {
		return err
	}
	return sqlDB.PingContext(ctx)
}

func (r *RDB) Close() error {
	sqlDB, err := r.db.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}

func (r *RDB) AutoMigrate(dst ...any) error {
	return r.db.AutoMigrate(dst...)
}

func (r *RDB) Transaction(fn func(tx *gorm.DB) error) error {
	return r.db.Transaction(fn)
}
