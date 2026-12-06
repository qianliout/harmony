// 与云函数响应契约对齐：业务状态在 code，成功为 200。
// 字段名与云函数返回一一对应，金额单位为分，时间戳为毫秒，日期为 YYYY-MM-DD。

/** 云函数统一响应体。 */
export interface ApiResponse<T> {
  code: number
  msg: string
  err: string
  data: T
  totalItems: number
  itemsPerPage: number
  startIndex: number
  custom: Record<string, unknown> | null
}

/** 分页列表的展开结构。 */
export interface Page<T> {
  items: T[]
  total: number
  nextCursor: PageCursor | null
}

export interface PageCursor {
  time: number | null
  id: string
}

export type Direction = 'in' | 'out'

/** 实体 ID：云数据库 `_id` 为字符串；兼容历史 number。 */
export type EntityId = string | number

/** 亲友：姓名在家庭内唯一；备注仅补充，displayName 形如「张三 · 村东」。 */
export interface PersonItem {
  id: EntityId
  name: string
  remark: string
  displayName: string
  inCent: number
  outCent: number
  recordCount: number
  lastOn: string
  createdAt: number
  updatedAt: number
}

/** 礼簿只记收礼，合计只有收。 */
export interface BookItem {
  id: EntityId
  name: string
  category: string
  categoryLabel: string
  description: string
  occurredOn: string
  recordCount: number
  inCent: number
  createdAt: number
  updatedAt: number
}

/** 记录：收挂礼簿，送记事情（bookId 为空）。 */
export interface RecordItem {
  id: EntityId
  personId: EntityId
  personName: string
  personRemark: string
  personDisplayName: string
  bookId: EntityId
  bookName: string
  direction: Direction
  amountCent: number
  matter: string
  note: string
  occurredOn: string
  createdAt: number
  updatedAt: number
}

/** 记录筛选结果汇总，金额单位为分。 */
export interface RecordSummary {
  count: number
  inCent: number
  outCent: number
}

/** 家庭：多人共享一套礼簿与往来；同一人可加入多个家庭。 */
export interface FamilyItem {
  id: string
  name: string
  inviteCode: string
  role: 'admin' | 'member'
  memberCount: number
  createdAt: number
}
