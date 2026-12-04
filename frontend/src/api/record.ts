import { apiBaseURL, ApiError, CODE_OK, http, queryString, unwrapItem, unwrapPage } from './http'
import type { ApiResponse, Direction, Page, RecordItem, RecordSummary } from './types'

/** 总账、礼簿详情、亲友详情共用同一套筛选。 */
export interface RecordFilter {
  bookId?: number
  personId?: number
  direction?: Direction | ''
  from?: string
  to?: string
  keyword?: string
}

export interface RecordListParams extends RecordFilter {
  page?: number
  pageSize?: number
}

export function fetchRecords(params: RecordListParams = {}): Promise<Page<RecordItem>> {
  return http.get<RecordItem[]>('/records', { page: 1, pageSize: 20, ...params }).then(unwrapPage)
}

export function fetchRecordSummary(filter: RecordFilter = {}): Promise<RecordSummary> {
  return http.get<RecordSummary>('/records/summary', filter).then(unwrapItem)
}

export function fetchRecordDetail(id: number): Promise<RecordItem> {
  return http.get<RecordItem>('/records/detail', { id }).then(unwrapItem)
}

export interface RecordCreateParams {
  personId?: number
  personName?: string
  personRemark?: string
  bookId: number
  direction: Direction
  amountCent: number
  matter: string
  note: string
  occurredOn: string
}

export interface RecordUpdateParams {
  personId: number
  bookId: number
  direction: Direction
  amountCent: number
  matter: string
  note: string
  occurredOn: string
}

export function createRecord(params: RecordCreateParams): Promise<RecordItem> {
  return http.post<RecordItem>('/records', params).then(unwrapItem)
}

export function updateRecord(id: number, params: RecordUpdateParams): Promise<RecordItem> {
  return http.put<RecordItem>('/records', params, { id }).then(unwrapItem)
}

export function deleteRecord(id: number): Promise<void> {
  return http.delete<void>('/records', { id }).then(() => undefined)
}

/** 按筛选导出 CSV 并触发浏览器下载；不选筛选条件即导出全部。仅 H5。 */
export async function downloadRecordsCSV(filter: RecordFilter = {}): Promise<void> {
  // #ifdef H5
  const res = await fetch(`${apiBaseURL()}/records/export${queryString(filter)}`, {
    headers: { 'X-Client-Platform': 'h5' },
  })
  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    const body = (await res.json().catch(() => null)) as ApiResponse<unknown> | null
    if (!body || typeof body.code !== 'number') {
      throw new ApiError(res.status, `导出失败（HTTP ${res.status}）`)
    }
    if (body.code !== CODE_OK) {
      throw new ApiError(body.code, body.msg || body.err || '导出失败', body.data, body.custom)
    }
    throw new ApiError(-1, '导出失败：服务返回了意外的 JSON')
  }
  if (!res.ok) {
    throw new ApiError(res.status, `导出失败（HTTP ${res.status}）`)
  }
  const blob = await res.blob()
  const objectURL = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectURL
  anchor.download = '往来.csv'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(objectURL)
  // #endif
  // #ifndef H5
  throw new ApiError(-1, '当前端不支持导出')
  // #endif
}
