import { callHarmony } from '@/mp/cloud'
import { unwrapItem, unwrapPage } from './http'
import type { Direction, Page, PageCursor, RecordItem, RecordSummary } from './types'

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
  cursor?: PageCursor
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
  return callHarmony<RecordItem[]>('record.list', {
    page: 1,
    pageSize: 20,
    ...params,
    bookId: params.bookId || undefined,
    personId: params.personId || undefined,
  }).then(unwrapPage)
}

export function fetchRelatedRecords(filter: RecordFilter): Promise<Page<RecordItem>> {
  return callHarmony<RecordItem[]>('record.list', { ...filter, all: true }).then(unwrapPage)
}

export function fetchRecordSummary(filter: RecordFilter = {}): Promise<RecordSummary> {
  return callHarmony<RecordSummary>('record.summary', {
    ...filter,
    bookId: filter.bookId || undefined,
    personId: filter.personId || undefined,
  }).then(unwrapItem)
}

export function fetchRecordDetail(id: RecordId): Promise<RecordItem> {
  return callHarmony<RecordItem>('record.detail', { id }).then(unwrapItem)
}

export function createRecord(params: RecordCreateParams): Promise<RecordItem> {
  return callHarmony<RecordItem>('record.create', { ...params }).then(unwrapItem)
}

export function updateRecord(id: RecordId, params: RecordUpdateParams): Promise<RecordItem> {
  return callHarmony<RecordItem>('record.update', { id, ...params }).then(unwrapItem)
}

export function deleteRecord(id: RecordId): Promise<void> {
  return callHarmony('record.delete', { id }).then(() => undefined)
}
