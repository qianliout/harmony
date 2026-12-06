<script setup lang="ts">
// 亲友详情：资料 + 全部往来。
import { onLoad, onReachBottom, onShow } from '@dcloudio/uni-app'
import { ref, watch } from 'vue'

import { deletePerson, fetchPersonDetail } from '@/api/person'
import type { PersonItem } from '@/api/types'
import PersonAvatar from '@/components/PersonAvatar.vue'
import RecordRow from '@/components/mp/RecordRow.vue'
import SummaryStrip from '@/components/mp/SummaryStrip.vue'
import { useMpRecordList } from '@/mp/composables/useMpRecordList'
import { back, confirm, go, queryId, toast } from '@/mp/nav'
import { useMpUiStore } from '@/stores/mp'

const ui = useMpUiStore()
const personId = ref('')
const person = ref<PersonItem | null>(null)
const loading = ref(false)
const error = ref('')

const list = useMpRecordList(() => ({ personId: personId.value || undefined }))

const directionOptions = [
  { value: '', label: '全部' },
  { value: 'in', label: '收' },
  { value: 'out', label: '送' },
]

async function loadPerson(): Promise<void> {
  if (!personId.value) return
  loading.value = true
  error.value = ''
  try {
    person.value = await fetchPersonDetail(personId.value)
    uni.setNavigationBarTitle({ title: person.value.displayName })
  } catch (err) {
    person.value = null
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function chooseDirection(value: string): void {
  list.filter.direction = value
}

function openEdit(): void {
  go(`/sub-person/edit?id=${personId.value}`)
}

function openEntry(): void {
  go(`/sub-record/form?personId=${personId.value}`)
}

function openRecord(id: string | number): void {
  go(`/sub-record/form?id=${id}`)
}

async function remove(): Promise<void> {
  if (!person.value) return
  const ok = await confirm(`删除亲友「${person.value.displayName}」？有关联记录时会阻止删除。`)
  if (!ok) return
  try {
    await deletePerson(person.value.id)
    toast('亲友已删除', 'success')
    ui.markChanged()
    back()
  } catch (err) {
    toast(err instanceof Error ? err.message : '删除失败')
  }
}

watch(
  () => ui.revision,
  () => void loadPerson(),
)

onLoad((query) => {
  personId.value = queryId(query)
})

onShow(() => {
  void loadPerson()
  if (personId.value) void list.reload()
})

onReachBottom(() => {
  void list.loadMore()
})
</script>

<template>
  <view class="screen">
    <view class="page">
      <view v-if="error" class="empty-tip">{{ error }}</view>
      <view v-else-if="loading && !person" class="loading-tip">加载中…</view>
      <template v-else-if="person">
        <view class="hero card">
          <PersonAvatar :id="person.id" :name="person.name" :size="52" />
          <view class="hero__body">
            <text class="hero__name">{{ person.displayName }}</text>
            <text class="hero__meta">往来 {{ person.recordCount }} 笔</text>
          </view>
        </view>

        <SummaryStrip :summary="list.summary.value" show-diff />

        <view class="actions">
          <view class="btn btn--secondary btn--small" @click="openEdit">编辑</view>
          <view class="btn btn--secondary btn--small" @click="openEntry">记一笔</view>
          <view class="btn btn--danger btn--small" @click="remove">删除</view>
        </view>

        <view class="segmented">
          <view
            v-for="option in directionOptions"
            :key="option.value"
            class="segmented__item"
            :class="{ 'segmented__item--on': list.filter.direction === option.value }"
            @click="chooseDirection(option.value)"
          >
            {{ option.label }}
          </view>
        </view>

        <view v-if="list.error.value" class="empty-tip">{{ list.error.value }}</view>
        <view v-else-if="list.loading.value && !list.items.value.length" class="loading-tip">加载中…</view>
        <view v-else-if="!list.items.value.length" class="empty-tip">还没有往来记录</view>
        <template v-else>
          <RecordRow
            v-for="record in list.items.value"
            :key="record.id"
            :record="record"
            mode="person"
            @click="openRecord(record.id)"
          />
          <view class="loading-tip">
            {{ list.loadingMore.value ? '加载中…' : list.hasMore.value ? '上拉加载更多' : '没有更多了' }}
          </view>
        </template>
      </template>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.hero {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-4);
  margin-bottom: var(--sp-3);
}

.hero__name {
  display: block;
  font-size: 18px;
  font-weight: 600;
  color: var(--c-ink-1);
}

.hero__meta {
  display: block;
  margin-top: 4px;
  font-size: 13px;
  color: var(--c-ink-3);
}

.actions {
  display: flex;
  gap: var(--sp-2);
  margin-bottom: var(--sp-3);
}

.actions .btn {
  flex: 1;
  padding: 0 8px;
}

.segmented {
  margin-bottom: var(--sp-3);
}
</style>
