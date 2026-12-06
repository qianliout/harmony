// #ifdef MP-WEIXIN
import { callHarmony } from '@/mp/cloud'
// #endif
import { http, unwrapItem, unwrapPage } from './http'
import type { Page, PersonItem } from './types'

export interface PersonListParams {
  keyword?: string
  page?: number
  pageSize?: number
}

export interface PersonWriteParams {
  name: string
  remark: string
}

export type PersonId = PersonItem['id']

export function fetchPersons(params: PersonListParams = {}): Promise<Page<PersonItem>> {
  // #ifdef MP-WEIXIN
  return callHarmony<PersonItem[]>('person.list', {
    keyword: params.keyword,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 50,
  }).then(unwrapPage)
  // #endif
  // #ifndef MP-WEIXIN
  return http.get<PersonItem[]>('/persons', { page: 1, pageSize: 50, ...params }).then(unwrapPage)
  // #endif
}

export function fetchPersonDetail(id: PersonId): Promise<PersonItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<PersonItem>('person.detail', { id }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.get<PersonItem>('/persons/detail', { id }).then(unwrapItem)
  // #endif
}

export function createPerson(params: PersonWriteParams): Promise<PersonItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<PersonItem>('person.create', { ...params }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.post<PersonItem>('/persons', params).then(unwrapItem)
  // #endif
}

export function updatePerson(id: PersonId, params: PersonWriteParams): Promise<PersonItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<PersonItem>('person.update', { id, ...params }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.put<PersonItem>('/persons', params, { id }).then(unwrapItem)
  // #endif
}

export function deletePerson(id: PersonId): Promise<void> {
  // #ifdef MP-WEIXIN
  return callHarmony('person.delete', { id }).then(() => undefined)
  // #endif
  // #ifndef MP-WEIXIN
  return http.delete<void>('/persons', { id }).then(() => undefined)
  // #endif
}
