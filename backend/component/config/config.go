package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"

	"github.com/goccy/go-yaml"

	"harmony/infra/consts"
	"harmony/infra/rdb"
)

type Config struct {
	Server    ServerConfig    `yaml:"server"`
	Database  DatabaseConfig  `yaml:"database"`
	Storage   StorageConfig   `yaml:"storage"`
	Recognize RecognizeConfig `yaml:"recognize"`
	Backup    BackupConfig    `yaml:"backup"`
}

type ServerConfig struct {
	Host string `yaml:"host"`
	Port int64  `yaml:"port"`
	Mode string `yaml:"mode"`
}

// DatabaseConfig：driver=sqlite 时用 path；driver=mysql 时用 host/port/user/password/name。
type DatabaseConfig struct {
	Driver   string `yaml:"driver"`
	Path     string `yaml:"path"`
	Host     string `yaml:"host"`
	Port     int64  `yaml:"port"`
	User     string `yaml:"user"`
	Password string `yaml:"password"`
	Name     string `yaml:"name"`
}

// ToRDB 转成 rdb 连接参数。
func (c DatabaseConfig) ToRDB() rdb.Config {
	return rdb.Config{
		Driver:   c.Driver,
		Path:     c.Path,
		Host:     c.Host,
		Port:     c.Port,
		User:     c.User,
		Password: c.Password,
		Name:     c.Name,
	}
}

type StorageConfig struct {
	UploadDir string `yaml:"uploadDir"`
}

type RecognizeConfig struct {
	Provider       string  `yaml:"provider"`
	BaseURL        string  `yaml:"baseURL"`
	APIKey         string  `yaml:"apiKey"`
	Model          string  `yaml:"model"`
	TimeoutSeconds int64   `yaml:"timeoutSeconds"`
	Temperature    float64 `yaml:"temperature"`
	HighResolution bool    `yaml:"highResolution"`
	DailyLimit     int64   `yaml:"dailyLimit"`
}

type BackupConfig struct {
	Dir      string `yaml:"dir"`
	KeepDays int    `yaml:"keepDays"`
}

// Global 是全局配置，由 Load 填充。
var Global = Default()

// Default 返回默认配置：本机开发只监听 127.0.0.1:8080，默认 SQLite。
func Default() *Config {
	return &Config{
		Server: ServerConfig{Host: "127.0.0.1", Port: 8080, Mode: consts.ServerModeDebug},
		Database: DatabaseConfig{
			Driver:   consts.DBDriverSQLite,
			Path:     "data/harmony.db",
			Host:     "127.0.0.1",
			Port:     3306,
			User:     "root",
			Password: "",
			Name:     "harmony",
		},
		Storage: StorageConfig{UploadDir: "data/uploads"},
		Recognize: RecognizeConfig{
			Provider:       "qwen",
			BaseURL:        "https://dashscope.aliyuncs.com/compatible-mode/v1",
			Model:          "qwen3-vl-plus",
			TimeoutSeconds: 90,
			Temperature:    0,
			HighResolution: true,
			DailyLimit:     100,
		},
		Backup: BackupConfig{Dir: "data/backups", KeepDays: 7},
	}
}

// Load 解析 path 处的 YAML（path 为空则跳过），再用环境变量覆盖，结果写入 Global。
func Load(path string) error {
	cfg := Default()
	if path != "" {
		if err := loadFile(path, cfg); err != nil {
			return err
		}
	}
	applyEnv(cfg)
	if err := cfg.Validate(); err != nil {
		return err
	}
	Global = cfg
	return nil
}

func loadFile(path string, cfg *Config) error {
	content, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("read config file: %w", err)
	}
	// 严格模式：未知键视为笔误，静默丢弃会让配置里的声明在启动后凭空失效。
	if err := yaml.UnmarshalWithOptions(content, cfg, yaml.Strict()); err != nil {
		return fmt.Errorf("parse config file: %w", err)
	}
	return nil
}

func (cfg *Config) Validate() error {
	if strings.TrimSpace(cfg.Server.Host) == "" {
		return fmt.Errorf("server host is empty")
	}
	if cfg.Server.Port <= 0 || cfg.Server.Port > 65535 {
		return fmt.Errorf("server port must be in 1..65535, got %d", cfg.Server.Port)
	}
	if !consts.ValidServerMode(cfg.Server.Mode) {
		return fmt.Errorf("unsupported server mode %q", cfg.Server.Mode)
	}
	cfg.Database.Driver = strings.ToLower(strings.TrimSpace(cfg.Database.Driver))
	if !consts.ValidDBDriver(cfg.Database.Driver) {
		return fmt.Errorf("unsupported database driver %q", cfg.Database.Driver)
	}
	switch cfg.Database.Driver {
	case consts.DBDriverSQLite:
		if strings.TrimSpace(cfg.Database.Path) == "" {
			return fmt.Errorf("database path is empty")
		}
	case consts.DBDriverMySQL:
		if strings.TrimSpace(cfg.Database.Host) == "" {
			return fmt.Errorf("database host is empty")
		}
		if cfg.Database.Port <= 0 || cfg.Database.Port > 65535 {
			return fmt.Errorf("database port must be in 1..65535, got %d", cfg.Database.Port)
		}
		if strings.TrimSpace(cfg.Database.User) == "" {
			return fmt.Errorf("database user is empty")
		}
		if strings.TrimSpace(cfg.Database.Name) == "" {
			return fmt.Errorf("database name is empty")
		}
	}
	if cfg.Storage.UploadDir == "" {
		return fmt.Errorf("storage uploadDir is empty")
	}
	if cfg.Recognize.TimeoutSeconds <= 0 {
		return fmt.Errorf("recognize timeoutSeconds must be positive")
	}
	if cfg.Recognize.DailyLimit < 0 {
		return fmt.Errorf("recognize dailyLimit must be non-negative")
	}
	if cfg.Backup.KeepDays < 0 {
		return fmt.Errorf("backup keepDays must be non-negative")
	}
	return nil
}

func applyEnv(cfg *Config) {
	envStr("SERVER_HOST", &cfg.Server.Host)
	envInt("SERVER_PORT", &cfg.Server.Port)
	envStr("SERVER_MODE", &cfg.Server.Mode)
	envStr("HARMONY_DATABASE_DRIVER", &cfg.Database.Driver)
	envStr("HARMONY_DATABASE_PATH", &cfg.Database.Path)
	envStr("HARMONY_DATABASE_HOST", &cfg.Database.Host)
	envInt("HARMONY_DATABASE_PORT", &cfg.Database.Port)
	envStr("HARMONY_DATABASE_USER", &cfg.Database.User)
	envStr("HARMONY_DATABASE_PASSWORD", &cfg.Database.Password)
	envStr("HARMONY_DATABASE_NAME", &cfg.Database.Name)
	envStr("HARMONY_STORAGE_UPLOAD_DIR", &cfg.Storage.UploadDir)
	envStr("HARMONY_RECOGNIZE_PROVIDER", &cfg.Recognize.Provider)
	envStr("HARMONY_RECOGNIZE_BASE_URL", &cfg.Recognize.BaseURL)
	envStr("HARMONY_RECOGNIZE_MODEL", &cfg.Recognize.Model)
	envStr("HARMONY_RECOGNIZE_API_KEY", &cfg.Recognize.APIKey)
	if cfg.Recognize.APIKey == "" {
		envStr("DASHSCOPE_API_KEY", &cfg.Recognize.APIKey)
	}
	if cfg.Recognize.APIKey == "" {
		envStr("ALI_BAILIAN_API_KEY", &cfg.Recognize.APIKey)
	}
	envInt("HARMONY_RECOGNIZE_TIMEOUT_SECONDS", &cfg.Recognize.TimeoutSeconds)
	envStr("HARMONY_BACKUP_DIR", &cfg.Backup.Dir)
}

func envStr(key string, dst *string) {
	if v, ok := os.LookupEnv(key); ok {
		*dst = v
	}
}

func envInt(key string, dst *int64) {
	v, ok := os.LookupEnv(key)
	if !ok {
		return
	}
	n, err := strconv.ParseInt(v, 10, 64)
	// 取值不是整数时保留默认值，不中断启动。
	if err != nil {
		return
	}
	*dst = n
}
