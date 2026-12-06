// #ifdef MP-WEIXIN
import { callHarmony } from '@/mp/cloud'
// #endif
import { apiBaseURL, ApiError, CODE_OK, http, queryString, unwrapItem, unwrapPage } from './http'
import type { ApiResponse, Direction, Page, RecordItem, RecordSummary } from './types'

/** 总账、礼簿详情、亲友详情共用同一套筛选。 */
export interface RecordFilter {
  bookId?: string | number
  personId?: string | number
  direction?: Direction | ''
  from?: string
  to?: string
  keyword?: string
}

export interface RecordListParams extends RecordFilter {
  page?: number
  pageSize?: number
}

export interface RecordCreateParams {
  personId?: string | number
  personName?: string
  personRemark?: string
  bookId: string | number
  direction: Direction
  amountCent: number
  matter: string
  note: string
  occurredOn: string
}

export interface RecordUpdateParams {
  personId: string | number
  bookId: string | number
  direction: Direction
  amountCent: number
  matter: string
  note: string
  occurredOn: string
}

export type RecordId = RecordItem['id']

export function fetchRecords(params: RecordListParams = {}): Promise<Page<RecordItem>> {
  // #ifdef MP-WEIXIN
  return callHarmony<RecordItem[]>('record.list', {
    page: 1,
    pageSize: 20,
    ...params,
    bookId: params.bookId || undefined,
    personId: params.personId || undefined,
  }).then(unwrapPage)
  // #endif
  // #ifndef MP-WEIXIN
  return http.get<RecordItem[]>('/records', { page: 1, pageSize: 20, ...params }).then(unwrapPage)
  // #endif
}

export function fetchRecordSummary(filter: RecordFilter = {}): Promise<RecordSummary> {
  // #ifdef MP-WEIXIN
  return callHarmony<RecordSummary>('record.summary', {
    ...filter,
    bookId: filter.bookId || undefined,
    personId: filter.personId || undefined,
  }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.get<RecordSummary>('/records/summary', filter).then(unwrapItem)
  // #endif
}

export function fetchRecordDetail(id: RecordId): Promise<RecordItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<RecordItem>('record.detail', { id }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.get<RecordItem>('/records/detail', { id }).then(unwrapItem)
  // #endif
}

export function createRecord(params: RecordCreateParams): Promise<RecordItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<RecordItem>('record.create', { ...params }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.post<RecordItem>('/records', params).then(unwrapItem)
  // #endif
}

export function updateRecord(id: RecordId, params: RecordUpdateParams): Promise<RecordItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<RecordItem>('record.update', { id, ...params }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.put<RecordItem>('/records', params, { id }).then(unwrapItem)
  // #endif
}

export function deleteRecord(id: RecordId): Promise<void> {
  // #ifdef MP-WEIXIN
  return callHarmony('record.delete', { id }).then(() => undefined)
  // #endif
  // #ifndef MP-WEIXIN
  return http.delete<void>('/records', { id }).then(() => undefined)
  // #endif
}

/** 按筛选导出 CSV 并触发浏览器下载；不选筛选条件即导出全部。仅 H5。 */
export async function downloadRecordsCSV(filter: RecordFilter = {}): Promise<void> {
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
}
