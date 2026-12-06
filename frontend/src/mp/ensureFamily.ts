import { getCurrentFamilyId, initCloud } from '@/mp/cloud'
import { toast } from '@/mp/nav'

/** 进入账本页面前确认已选家庭；否则跳到家庭 tab。 */
export function ensureFamilySelected(): boolean {
  try {
    initCloud()
  } catch (err) {
    toast(err instanceof Error ? err.message : '云开发未就绪')
    uni.switchTab({ url: '/pages/family/index' })
    return false
  }
  if (!getCurrentFamilyId()) {
    toast('请先选择或创建一个家庭')
    uni.switchTab({ url: '/pages/family/index' })
    return false
  }
  return true
}
