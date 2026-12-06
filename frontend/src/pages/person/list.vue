<script setup lang="ts">
// 亲友 tab：搜索、列表、新建。
import { onReachBottom, onShow } from '@dcloudio/uni-app'
import { onBeforeUnmount, ref, watch } from 'vue'

import { fetchPersons } from '@/api/person'
import type { PageCursor, PersonItem } from '@/api/types'
import Money from '@/components/Money.vue'
import PersonAvatar from '@/components/PersonAvatar.vue'
import { ensureFamilySelected } from '@/mp/ensureFamily'
import { go, inputValue, toast } from '@/mp/nav'
import { relativeSince } from '@/utils/date'

const keywordInput = ref('')
const keyword = ref('')
const persons = ref<PersonItem[]>([])
const total = ref(0)
const cursor = ref<PageCursor | null>(null)
const loading = ref(false)
const loadingMore = ref(false)
const error = ref('')
let keywordTimer: ReturnType<typeof setTimeout> | undefined
let seq = 0

const PAGE_SIZE = 30

async function reload(): Promise<void> {
  const current = ++seq
  loading.value = true
  loadingMore.value = false
  error.value = ''
  cursor.value = null
  try {
    const result = await fetchPersons({
      keyword: keyword.value || undefined,
      pageSize: PAGE_SIZE,
    })
    if (current !== seq) return
    persons.value = result.items
    total.value = result.total
    cursor.value = result.nextCursor
  } catch (err) {
    if (current === seq) {
      persons.value = []
      total.value = 0
      error.value = err instanceof Error ? err.message : '加载失败'
      toast(error.value)
    }
  } finally {
    if (current === seq) loading.value = false
  }
}

async function loadMore(): Promise<void> {
  const next = cursor.value
  if (!next || loading.value || loadingMore.value) return
  const current = seq
  loadingMore.value = true
  try {
    const result = await fetchPersons({
      keyword: keyword.value || undefined,
      cursor: next,
      pageSize: PAGE_SIZE,
    })
    if (current !== seq) return
    persons.value = persons.value.concat(result.items)
    total.value = result.total
    cursor.value = result.nextCursor
  } catch (err) {
    if (current === seq) toast(err instanceof Error ? err.message : '加载失败')
  } finally {
    if (current === seq) loadingMore.value = false
  }
}

watch(keywordInput, (value) => {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    keyword.value = value.trim()
    void reload()
  }, 250)
})

function onKeywordInput(event: Event): void {
  keywordInput.value = inputValue(event)
}

function openPerson(id: string | number): void {
  go(`/sub-person/detail?id=${id}`)
}

function createPerson(): void {
  go('/sub-person/edit')
}

onShow(() => {
  if (!ensureFamilySelected()) return
  void reload()
})

onReachBottom(() => {
  void loadMore()
})

onBeforeUnmount(() => {
  if (keywordTimer) clearTimeout(keywordTimer)
})
</script>

<template>
  <view class="screen screen--tab">
    <view class="page">
      <view class="toolbar card">
        <view class="search-box">
          <text class="search-box__icon">⌕</text>
          <input
            class="search-box__input"
            :value="keywordInput"
            placeholder="搜索姓名、备注"
            confirm-type="search"
            @input="onKeywordInput"
          />
        </view>
        <text class="caption toolbar__meta">{{ total }} 人</text>
      </view>

      <view v-if="error" class="empty-tip">{{ error }}</view>
      <view v-else-if="loading && !persons.length" class="loading-tip">加载中…</view>
      <view v-else-if="!persons.length" class="empty-tip">
        {{ keyword ? '没有符合条件的亲友' : '还没有亲友，先新建一位吧' }}
      </view>
      <view v-else class="list card">
        <view v-for="person in persons" :key="person.id" class="item" @click="openPerson(person.id)">
          <PersonAvatar :id="person.id" :name="person.name" :size="40" />
          <view class="item__body">
            <text class="item__name">{{ person.name }}</text>
            <text v-if="person.remark" class="item__remark">{{ person.remark }}</text>
            <text class="item__meta">
              往来 {{ person.recordCount }} 笔
              <text v-if="person.lastOn"> · {{ relativeSince(person.lastOn) }}</text>
            </text>
          </view>
          <view class="item__money">
            <Money :cent="person.inCent" direction="in" size="s" />
            <Money :cent="person.outCent" direction="out" size="s" />
          </view>
        </view>
      </view>
      <view v-if="persons.length" class="loading-tip" @click="loadMore">
        {{ loadingMore ? '加载中…' : cursor ? '上拉或点击加载更多' : '没有更多了' }}
      </view>
    </view>

    <view class="fab" @click="createPerson">新建</view>
  </view>
</template>

<style lang="scss" scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.search-box {
  flex: 1;
}

.toolbar__meta {
  flex: none;
}

.list {
  overflow: hidden;
}

.item {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  box-shadow: inset 0 -1px 0 var(--c-divider);
}

.item:last-child {
  box-shadow: none;
}

.item__body {
  flex: 1;
  min-width: 0;
}

.item__name {
  display: block;
  font-size: 15px;
  font-weight: 600;
  color: var(--c-ink-1);
}

.item__remark {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  line-height: 18px;
  color: var(--c-ink-3);
}

.item__meta {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--c-ink-3);
}

.item__money {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.fab {
  position: fixed;
  right: 20px;
  bottom: calc(72px + env(safe-area-inset-bottom));
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 48px;
  padding: 0 18px;
  border-radius: var(--r-full);
  background: var(--c-primary);
  color: var(--c-on-primary);
  font-size: 15px;
  font-weight: 600;
  box-shadow: var(--shadow-float);
}

@media (min-width: 521px) {
  .fab {
    right: calc(50% - 215px + 20px);
  }
}
</style>
