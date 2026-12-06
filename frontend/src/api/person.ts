import { callHarmony } from '@/mp/cloud'
import { unwrapItem, unwrapPage } from './http'
import type { Page, PageCursor, PersonItem } from './types'

export interface PersonListParams {
  keyword?: string
  cursor?: PageCursor
  page?: number
  pageSize?: number
}

export interface PersonWriteParams {
  name: string
  remark: string
}

export type PersonId = PersonItem['id']

export function fetchPersons(params: PersonListParams = {}): Promise<Page<PersonItem>> {
  return callHarmony<PersonItem[]>('person.list', {
    keyword: params.keyword,
    cursor: params.cursor,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 50,
  }).then(unwrapPage)
}

export function fetchPersonDetail(id: PersonId): Promise<PersonItem> {
  return callHarmony<PersonItem>('person.detail', { id }).then(unwrapItem)
}

export function createPerson(params: PersonWriteParams): Promise<PersonItem> {
  return callHarmony<PersonItem>('person.create', { ...params }).then(unwrapItem)
}

export function updatePerson(id: PersonId, params: PersonWriteParams): Promise<PersonItem> {
  return callHarmony<PersonItem>('person.update', { id, ...params }).then(unwrapItem)
}

export function deletePerson(id: PersonId): Promise<void> {
  return callHarmony('person.delete', { id }).then(() => undefined)
}
