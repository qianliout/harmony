// Package migrate 内嵌 SQLite / MySQL 全量建表快照，供 migrate 子命令与测试使用。
package migrate

import (
	_ "embed"
	"fmt"
	"strings"

	"harmony/infra/consts"
)

//go:embed sqlite/schema.sql
var sqliteSchema string

//go:embed mysql/schema.sql
var mysqlSchema string

// Schema 返回指定驱动的完整建表快照。
func Schema(driver string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(driver)) {
	case consts.DBDriverSQLite:
		return sqliteSchema, nil
	case consts.DBDriverMySQL:
		return mysqlSchema, nil
	default:
		return "", fmt.Errorf("unsupported database driver %q", driver)
	}
}

// Statements 按分号切分指定驱动的快照；快照里没有存储过程，不需要更复杂的解析。
func Statements(driver string) ([]string, error) {
	schema, err := Schema(driver)
	if err != nil {
		return nil, err
	}
	parts := strings.Split(schema, ";")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed == "" {
			continue
		}
		out = append(out, trimmed)
	}
	return out, nil
}
