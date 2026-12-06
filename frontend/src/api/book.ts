// #ifdef MP-WEIXIN
import { callHarmony } from '@/mp/cloud'
// #endif
import { http, unwrapItem, unwrapPage } from './http'
import type { BookItem, Page } from './types'

export interface BookListParams {
  keyword?: string
  category?: string
  page?: number
  pageSize?: number
}

export interface BookWriteParams {
  name: string
  category: string
  description: string
  occurredOn: string
}

export type BookId = BookItem['id']

export function fetchBooks(params: BookListParams = {}): Promise<Page<BookItem>> {
  // #ifdef MP-WEIXIN
  return callHarmony<BookItem[]>('book.list', {
    keyword: params.keyword,
    category: params.category,
  }).then(unwrapPage)
  // #endif
  // #ifndef MP-WEIXIN
  return http.get<BookItem[]>('/books', { page: 1, pageSize: 100, ...params }).then(unwrapPage)
  // #endif
}

export function fetchBookDetail(id: BookId): Promise<BookItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<BookItem>('book.detail', { id }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.get<BookItem>('/books/detail', { id }).then(unwrapItem)
  // #endif
}

export function createBook(params: BookWriteParams): Promise<BookItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<BookItem>('book.create', { ...params }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.post<BookItem>('/books', params).then(unwrapItem)
  // #endif
}

export function updateBook(id: BookId, params: BookWriteParams): Promise<BookItem> {
  // #ifdef MP-WEIXIN
  return callHarmony<BookItem>('book.update', { id, ...params }).then(unwrapItem)
  // #endif
  // #ifndef MP-WEIXIN
  return http.put<BookItem>('/books', params, { id }).then(unwrapItem)
  // #endif
}

export function deleteBook(id: BookId): Promise<void> {
  // #ifdef MP-WEIXIN
  return callHarmony('book.delete', { id }).then(() => undefined)
  // #endif
  // #ifndef MP-WEIXIN
  return http.delete<void>('/books', { id }).then(() => undefined)
  // #endif
}
