import { callHarmony } from '@/mp/cloud'
import type { FamilyItem } from '@/api/types'
import { unwrapItem } from '@/api/http'

export function fetchFamilies(): Promise<FamilyItem[]> {
  return callHarmony<FamilyItem[]>('family.list').then(unwrapItem)
}

export function createFamily(name: string): Promise<FamilyItem> {
  return callHarmony<FamilyItem>('family.create', { name }).then(unwrapItem)
}

export function joinFamily(inviteCode: string): Promise<FamilyItem> {
  return callHarmony<FamilyItem>('family.join', { inviteCode }).then(unwrapItem)
}

export function refreshInvite(familyId: string): Promise<{ inviteCode: string }> {
  return callHarmony<{ inviteCode: string }>('family.refreshInvite', { familyId }).then(unwrapItem)
}

export function leaveFamily(familyId: string): Promise<void> {
  return callHarmony('family.leave', { familyId }).then(() => undefined)
}

export function dissolveFamily(familyId: string): Promise<void> {
  return callHarmony('family.dissolve', { familyId }).then(() => undefined)
}

export function fetchFamilyMembers(familyId: string): Promise<Array<{ openid: string; role: string; nickname: string; joinedAt: number }>> {
  return callHarmony<Array<{ openid: string; role: string; nickname: string; joinedAt: number }>>('family.members', {
    familyId,
  }).then(unwrapItem)
}

export function kickFamilyMember(familyId: string, targetOpenid: string): Promise<void> {
  return callHarmony('family.kick', { familyId, targetOpenid }).then(() => undefined)
}
