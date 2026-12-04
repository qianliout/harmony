package migrate

import (
	"gorm.io/gorm"
)

// EnsureColumns 给已存在的老库补齐增量列。
// MySQL 全量快照已含全部列；本轮不考虑旧库兼容，因此为空操作。
func EnsureColumns(tx *gorm.DB) error {
	_ = tx
	return nil
}
