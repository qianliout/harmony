import { callHarmony } from '@/mp/cloud'
import { unwrapItem, unwrapPage } from './http'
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
  return callHarmony<BookItem[]>('book.list', {
    keyword: params.keyword,
    category: params.category,
  }).then(unwrapPage)
}

export function fetchBookDetail(id: BookId): Promise<BookItem> {
  return callHarmony<BookItem>('book.detail', { id }).then(unwrapItem)
}

export function createBook(params: BookWriteParams): Promise<BookItem> {
  return callHarmony<BookItem>('book.create', { ...params }).then(unwrapItem)
}

export function updateBook(id: BookId, params: BookWriteParams): Promise<BookItem> {
  return callHarmony<BookItem>('book.update', { id, ...params }).then(unwrapItem)
}

export function deleteBook(id: BookId): Promise<void> {
  return callHarmony('book.delete', { id }).then(() => undefined)
}
