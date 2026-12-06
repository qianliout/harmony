/** 小程序导航与轻提示；H5 桌面壳继续用 web/nav。 */

export function go(url: string, mode: 'navigate' | 'redirect' | 'reLaunch' = 'navigate'): void {
  if (mode === 'redirect') {
    uni.redirectTo({ url })
    return
  }
  if (mode === 'reLaunch') {
    uni.reLaunch({ url })
    return
  }
  uni.navigateTo({ url })
}

export function back(): void {
  uni.navigateBack({ fail: () => uni.switchTab({ url: '/pages/ledger/index' }) })
}

export function toast(title: string, icon: 'none' | 'success' = 'none'): void {
  uni.showToast({ title, icon, duration: 2200 })
}

export function confirm(content: string, title = '确认'): Promise<boolean> {
  return new Promise((resolve) => {
    uni.showModal({
      title,
      content,
      confirmColor: '#C8372D',
      success: (res) => resolve(Boolean(res.confirm)),
      fail: () => resolve(false),
    })
  })
}

export function inputValue(event: Event): string {
  return (event as unknown as { detail: { value: string } }).detail.value
}

export function queryId(query: Record<string, string | undefined> | undefined): string {
  return String(query?.id || '').trim()
}

export function queryParam(query: Record<string, string | undefined> | undefined, key: string): string {
  return String(query?.[key] || '').trim()
}
