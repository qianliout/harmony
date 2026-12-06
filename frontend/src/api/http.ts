// 云函数响应契约：业务码在 body.code，成功为 200；错误统一转成 ApiError。

import type { ApiResponse, Page, PageCursor } from './types'

export const CODE_OK = 200

/** 业务错误：code 为云函数业务码，网络失败时为 -1。 */
export class ApiError extends Error {
  constructor(
    public readonly code: number,
    message: string,
    public readonly data?: unknown,
    public readonly custom?: Record<string, unknown> | null,
  ) {
    super(message)
  }
}

/** 展开单条响应。 */
export function unwrapItem<T>(body: ApiResponse<T>): T {
  return body.data
}

/** 展开列表响应；约定列表 data 为数组，空列表为 []。 */
export function unwrapPage<T>(body: ApiResponse<T[]>): Page<T> {
  const nextCursor = (body.custom?.nextCursor as PageCursor | undefined) ?? null
  return { items: body.data ?? [], total: body.totalItems, nextCursor }
}
