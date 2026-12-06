/** 微信云开发初始化与调用。仅小程序编译。 */

import { ApiError, CODE_OK } from '@/api/http'
import type { ApiResponse } from '@/api/types'

const FAMILY_KEY = 'harmony:currentFamilyId'
const ENV_KEY = 'harmony:cloudEnv'

let inited = false

export function cloudEnvId(): string {
  return (import.meta.env.VITE_MP_CLOUD_ENV || '').trim()
}

export function initCloud(): void {
  if (inited) return
  const env = cloudEnvId()
  // @ts-expect-error 微信小程序运行时提供 wx.cloud
  const cloud = typeof wx !== 'undefined' ? wx.cloud : null
  if (!cloud) {
    throw new ApiError(-1, '当前环境不支持云开发')
  }
  // 未填 VITE_MP_CLOUD_ENV 时走账号默认云环境（需已在开发者工具开通云开发）。
  if (env) {
    cloud.init({ env, traceUser: true })
    uni.setStorageSync(ENV_KEY, env)
  } else {
    cloud.init({ traceUser: true })
    uni.removeStorageSync(ENV_KEY)
  }
  inited = true
}

export function getCurrentFamilyId(): string {
  return String(uni.getStorageSync(FAMILY_KEY) || '')
}

export function setCurrentFamilyId(id: string): void {
  if (!id) {
    uni.removeStorageSync(FAMILY_KEY)
    return
  }
  uni.setStorageSync(FAMILY_KEY, id)
}

/** 调用 harmony 云函数；返回体与后端 HTTP 契约对齐（code/data/totalItems）。 */
export async function callHarmony<T>(action: string, data: object = {}): Promise<ApiResponse<T>> {
  initCloud()
  const familyId = getCurrentFamilyId()
  const payload = { action, familyId, ...data }
  const body = await new Promise<ApiResponse<T>>((resolve, reject) => {
    // @ts-expect-error 微信小程序运行时提供 wx.cloud
    wx.cloud.callFunction({
      name: 'harmony',
      data: payload,
      success: (result: { result?: ApiResponse<T> }) => {
        if (!result.result) {
          reject(new ApiError(-1, '云函数返回为空'))
          return
        }
        resolve(result.result)
      },
      fail: (err: { errMsg?: string }) => reject(new ApiError(-1, err.errMsg || '云函数调用失败')),
    })
  })
  if (typeof body.code !== 'number') {
    // 通常是云端部署的不是本项目的 harmony 函数（如模板函数），或旧版本未更新。
    console.error('[cloud] 云函数返回格式异常', body)
    throw new ApiError(-1, '云函数返回格式异常：请在开发者工具重新「上传并部署：云端安装依赖」harmony 函数')
  }
  if (body.code !== CODE_OK) {
    throw new ApiError(body.code, body.msg || body.err || '请求失败', body.data, body.custom)
  }
  return body
}
