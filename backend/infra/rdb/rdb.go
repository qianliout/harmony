// Package rdb 提供 MySQL 连接与事务封装，DAL 通过 rdb.Get() 使用。
package rdb

import (
	"context"
	"fmt"
	"net/url"
	"time"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

const driverName = "mysql"

// Config 是打开 MySQL 连接所需的参数。
type Config struct {
	Host     string
	Port     int64
	User     string
	Password string
	Name     string
}

// DSN 生成 go-sql-driver/mysql 连接串。
func (c Config) DSN() string {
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
	db     *gorm.DB
	driver string
}

// Open 打开 MySQL 连接。
func Open(cfg Config) (*RDB, error) {
	if cfg.Host == "" || cfg.Port <= 0 || cfg.User == "" || cfg.Name == "" {
		return nil, fmt.Errorf("database host/port/user/name is required")
	}
	gdb, err := gorm.Open(mysql.Open(cfg.DSN()), &gorm.Config{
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
	return &RDB{db: gdb, driver: driverName}, nil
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
