<script setup lang="ts">
// 家庭：创建 / 加入 / 切换；管理员可换码、踢人、解散。
import { onShow } from '@dcloudio/uni-app'
import { computed, ref, watch } from 'vue'

import type { FamilyItem } from '@/api/types'
import {
  createFamily,
  dissolveFamily,
  fetchFamilies,
  fetchFamilyMembers,
  joinFamily,
  kickFamilyMember,
  leaveFamily,
  refreshInvite,
} from '@/mp/family'
import { getCurrentFamilyId, initCloud, setCurrentFamilyId } from '@/mp/cloud'
import { confirm, inputValue, toast } from '@/mp/nav'

interface FamilyMemberItem {
  openid: string
  role: string
  nickname: string
  joinedAt: number
}

const families = ref<FamilyItem[]>([])
const members = ref<FamilyMemberItem[]>([])
const loading = ref(false)
const membersLoading = ref(false)
const currentId = ref('')
const createName = ref('')
const joinCode = ref('')
const gateMode = ref<'create' | 'join'>('create')

const currentFamily = computed(() => families.value.find((f) => f.id === currentId.value) || null)
const isCurrentAdmin = computed(() => currentFamily.value?.role === 'admin')

function memberLabel(member: FamilyMemberItem): string {
  const nick = member.nickname.trim()
  if (nick) return nick
  const tail = member.openid.slice(-4) || '????'
  return member.role === 'admin' ? `管理员 ·${tail}` : `成员 ·${tail}`
}

async function reloadMembers(familyId: string): Promise<void> {
  if (!familyId) {
    members.value = []
    return
  }
  membersLoading.value = true
  try {
    members.value = await fetchFamilyMembers(familyId)
  } catch (err) {
    members.value = []
    toast(err instanceof Error ? err.message : '成员加载失败')
  } finally {
    membersLoading.value = false
  }
}

async function reload(): Promise<void> {
  loading.value = true
  try {
    initCloud()
    families.value = await fetchFamilies()
    currentId.value = getCurrentFamilyId()
    if (currentId.value && !families.value.some((f) => f.id === currentId.value)) {
      setCurrentFamilyId('')
      currentId.value = ''
    }
    if (!currentId.value && families.value.length === 1) {
      selectFamily(families.value[0])
    }
    await reloadMembers(currentId.value)
  } catch (err) {
    toast(err instanceof Error ? err.message : '加载失败')
  } finally {
    loading.value = false
  }
}

function selectFamily(family: FamilyItem): void {
  setCurrentFamilyId(family.id)
  currentId.value = family.id
  toast(`已切换到「${family.name}」`, 'success')
}

async function onCreate(): Promise<void> {
  try {
    const family = await createFamily(createName.value)
    createName.value = ''
    setCurrentFamilyId(family.id)
    currentId.value = family.id
    toast('家庭已创建', 'success')
    await reload()
  } catch (err) {
    toast(err instanceof Error ? err.message : '创建失败')
  }
}

async function onJoin(): Promise<void> {
  try {
    const family = await joinFamily(joinCode.value)
    joinCode.value = ''
    setCurrentFamilyId(family.id)
    currentId.value = family.id
    toast(`已加入「${family.name}」`, 'success')
    await reload()
  } catch (err) {
    toast(err instanceof Error ? err.message : '加入失败')
  }
}

async function onRefreshInvite(family: FamilyItem): Promise<void> {
  try {
    const res = await refreshInvite(family.id)
    family.inviteCode = res.inviteCode
    toast(`新邀请码：${res.inviteCode}`, 'none')
  } catch (err) {
    toast(err instanceof Error ? err.message : '刷新失败')
  }
}

async function onLeave(family: FamilyItem): Promise<void> {
  const ok = await confirm(`退出家庭「${family.name}」？`)
  if (!ok) return
  try {
    await leaveFamily(family.id)
    if (currentId.value === family.id) {
      setCurrentFamilyId('')
      currentId.value = ''
    }
    toast('已退出', 'success')
    await reload()
  } catch (err) {
    toast(err instanceof Error ? err.message : '退出失败')
  }
}

async function onDissolve(family: FamilyItem): Promise<void> {
  const ok = await confirm(`解散家庭「${family.name}」？账本数据会全部删除，且不能恢复。`)
  if (!ok) return
  try {
    await dissolveFamily(family.id)
    if (currentId.value === family.id) {
      setCurrentFamilyId('')
      currentId.value = ''
    }
    toast('家庭已解散', 'success')
    await reload()
  } catch (err) {
    toast(err instanceof Error ? err.message : '解散失败')
  }
}

async function onKick(member: FamilyMemberItem): Promise<void> {
  if (!currentFamily.value) return
  const ok = await confirm(`移除「${memberLabel(member)}」？对方将无法再访问本家庭账本。`)
  if (!ok) return
  try {
    await kickFamilyMember(currentFamily.value.id, member.openid)
    toast('已移除成员', 'success')
    await reload()
  } catch (err) {
    toast(err instanceof Error ? err.message : '移除失败')
  }
}

function copyCode(code: string): void {
  uni.setClipboardData({
    data: code,
    success: () => toast('邀请码已复制', 'success'),
  })
}

watch(currentId, (id) => {
  void reloadMembers(id)
})

onShow(() => {
  void reload()
})
</script>

<template>
  <view class="screen screen--tab">
    <view class="page fam">
      <view class="fam-hero" :class="{ 'fam-hero--empty': !currentFamily }">
        <text class="fam-hero__name">{{ currentFamily ? currentFamily.name : '选择家庭后开始记账' }}</text>
        <text class="fam-hero__desc">
          {{
            currentFamily
              ? `${currentFamily.memberCount} 位成员 · ${currentFamily.role === 'admin' ? '管理员' : '成员'}`
              : '创建新家庭，或用邀请码加入家人的账本'
          }}
        </text>
        <view v-if="currentFamily" class="fam-hero__invite" @click="copyCode(currentFamily.inviteCode)">
          <text class="fam-hero__invite-label">邀请码</text>
          <text class="fam-hero__invite-code">{{ currentFamily.inviteCode }}</text>
          <text class="fam-hero__invite-action">复制</text>
        </view>
      </view>

      <view class="fam-gate card">
        <view class="segmented">
          <view
            class="segmented__item"
            :class="{ 'segmented__item--on': gateMode === 'create' }"
            @click="gateMode = 'create'"
          >
            创建家庭
          </view>
          <view
            class="segmented__item"
            :class="{ 'segmented__item--on': gateMode === 'join' }"
            @click="gateMode = 'join'"
          >
            加入家庭
          </view>
        </view>

        <view v-if="gateMode === 'create'" class="fam-gate__body">
          <input
            class="input-box fam-gate__input"
            :value="createName"
            placeholder="家庭名称，如：刘家账本"
            maxlength="20"
            @input="createName = inputValue($event)"
          />
          <view class="btn btn--primary fam-gate__btn" @click="onCreate">创建</view>
        </view>
        <view v-else class="fam-gate__body">
          <input
            class="input-box fam-gate__input"
            :value="joinCode"
            placeholder="输入 6 位邀请码"
            maxlength="6"
            @input="joinCode = inputValue($event)"
          />
          <view class="btn btn--primary fam-gate__btn" @click="onJoin">加入</view>
        </view>
      </view>

      <view v-if="currentFamily" class="fam-section">
        <text class="fam-section__title">当前成员</text>
        <text class="fam-section__meta">{{ membersLoading ? '…' : `${members.length} 人` }}</text>
      </view>
      <view v-if="currentFamily" class="fam-members card">
        <view v-if="membersLoading && !members.length" class="loading-tip">加载中…</view>
        <view v-else-if="!members.length" class="empty-tip">暂无成员</view>
        <view v-else class="fam-members__list">
          <view v-for="member in members" :key="member.openid" class="fam-members__row">
            <view class="fam-members__main">
              <text class="fam-members__name">{{ memberLabel(member) }}</text>
              <text class="fam-members__role">{{ member.role === 'admin' ? '管理员' : '成员' }}</text>
            </view>
            <text
              v-if="isCurrentAdmin && member.role !== 'admin'"
              class="fam-members__kick"
              @click="onKick(member)"
            >
              移除
            </text>
          </view>
        </view>
      </view>

      <view class="fam-section">
        <text class="fam-section__title">我的家庭</text>
        <text class="fam-section__meta">{{ loading ? '…' : `${families.length} 个` }}</text>
      </view>

      <view v-if="loading && !families.length" class="loading-tip">加载中…</view>
      <view v-else-if="!families.length" class="fam-empty card">
        <text class="fam-empty__title">还没有家庭</text>
        <text class="fam-empty__desc">上方创建后即可邀请家人一起记账</text>
      </view>
      <view v-else class="fam-list">
        <view
          v-for="family in families"
          :key="family.id"
          class="fam-item card"
          :class="{ 'fam-item--current': family.id === currentId }"
        >
          <view class="fam-item__top" @click="selectFamily(family)">
            <view class="fam-item__mark">
              <text class="fam-item__mark-text">{{ family.name.slice(0, 1) }}</text>
            </view>
            <view class="fam-item__main">
              <view class="fam-item__row">
                <text class="fam-item__name">{{ family.name }}</text>
                <text v-if="family.id === currentId" class="chip chip--on">当前</text>
              </view>
              <text class="fam-item__meta">
                {{ family.memberCount }} 人 · {{ family.role === 'admin' ? '管理员' : '成员' }}
              </text>
            </view>
            <text v-if="family.id !== currentId" class="fam-item__enter">进入</text>
          </view>

          <view class="fam-item__code">
            <text class="fam-item__code-label">邀请码</text>
            <text class="fam-item__code-value">{{ family.inviteCode }}</text>
            <text class="fam-item__link" @click="copyCode(family.inviteCode)">复制</text>
            <text
              v-if="family.role === 'admin'"
              class="fam-item__link"
              @click="onRefreshInvite(family)"
            >
              换码
            </text>
          </view>

          <view class="fam-item__foot">
            <text
              v-if="family.role !== 'admin'"
              class="fam-item__danger"
              @click="onLeave(family)"
            >
              退出家庭
            </text>
            <text
              v-if="family.role === 'admin'"
              class="fam-item__danger"
              @click="onDissolve(family)"
            >
              解散家庭
            </text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>
