package consts

// 二元状态字段的取值，字段类型为 string。
const (
	TrueString  = "true"
	FalseString = "false"
)

// LocalOwnerID 是本机单用户固定归属，所有请求按该 owner 处理。
const LocalOwnerID int64 = 1

// 数据库驱动：本机默认 sqlite，可通过配置切到 mysql。
const (
	DBDriverSQLite = "sqlite"
	DBDriverMySQL  = "mysql"
)

func ValidDBDriver(v string) bool {
	return v == DBDriverSQLite || v == DBDriverMySQL
}

// 方向：收（别人来我家）/ 送（我去别人家）。
const (
	DirectionIn  = "in"
	DirectionOut = "out"
)

func ValidDirection(v string) bool {
	return v == DirectionIn || v == DirectionOut
}

// 礼簿种类：预置三类，前端允许输入自定义值。
const (
	BookCategoryRenqing = "renqing"
	BookCategoryHuopao  = "huopao"
	BookCategoryOther   = "other"
)

var BookCategoryLabels = map[string]string{
	BookCategoryRenqing: "人情礼",
	BookCategoryHuopao:  "火炮",
	BookCategoryOther:   "其他",
}

func CategoryLabel(code string) string {
	if label, ok := BookCategoryLabels[code]; ok {
		return label
	}
	return code
}

// 字段长度上限，按字符计。
const (
	PersonNameMaxLen   = 32
	PersonRemarkMaxLen = 32
	BookNameMaxLen     = 64
	BookCategoryMaxLen = 32
	RecordMatterMaxLen = 128
	RecordNoteMaxLen   = 256
)

// PersonDisplaySep 连接姓名与备注，展示为「张三 · 村东」。
const PersonDisplaySep = " · "

// 记录统计的分组列。
const (
	RecordGroupByNone   = ""
	RecordGroupByPerson = "person_id"
	RecordGroupByBook   = "book_id"
)

// 各资源允许的排序列，未列出的列一律拒绝。
var (
	PersonSortFields = map[string]bool{"": true, "id": true, "name": true, "created_at": true, "updated_at": true}
	BookSortFields   = map[string]bool{"": true, "id": true, "name": true, "created_at": true, "updated_at": true}
	RecordSortFields = map[string]bool{"": true, "id": true, "occurred_on": true, "amount_cent": true, "created_at": true}
)

// 错误 custom.reason。
const (
	ReasonHasReference        = "has_reference"
	ReasonStateConflict       = "state_conflict"
	ReasonDuplicatePerson     = "duplicate_person"
	ReasonPersonAmbiguous     = "person_ambiguous"
	ReasonDuplicateBookPerson = "duplicate_book_person"
)
