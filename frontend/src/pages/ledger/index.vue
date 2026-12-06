<script setup lang="ts">
// 总账 tab：全部收送记录，筛选、合计、记一笔。
import { onReachBottom, onShow } from '@dcloudio/uni-app'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { fetchBooks } from '@/api/book'
import type { BookItem } from '@/api/types'
import RecordRow from '@/components/mp/RecordRow.vue'
import SummaryStrip from '@/components/mp/SummaryStrip.vue'
import { useMpRecordList } from '@/mp/composables/useMpRecordList'
import { ensureFamilySelected } from '@/mp/ensureFamily'
import { go, inputValue } from '@/mp/nav'

const list = useMpRecordList()
const books = ref<BookItem[]>([])
const keywordInput = ref('')
let keywordTimer: ReturnType<typeof setTimeout> | undefined

const bookOptions = computed(() => [{ id: '' as string | number, name: '全部礼簿' }, ...books.value])
const bookLabel = computed(
  () => bookOptions.value.find((item) => item.id === list.filter.bookId)?.name || '全部礼簿',
)

const directionOptions = [
  { value: '', label: '全部' },
  { value: 'in', label: '收' },
  { value: 'out', label: '送' },
]

watch(keywordInput, (value) => {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    list.filter.keyword = value.trim()
  }, 250)
})

function onKeywordInput(event: Event): void {
  keywordInput.value = inputValue(event)
}

function clearFilters(): void {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordInput.value = ''
  list.reset()
}

function chooseDirection(value: string): void {
  list.filter.direction = value
}

function onBookChange(event: Event): void {
  const index = Number((event as unknown as { detail: { value: string } }).detail.value)
  list.filter.bookId = bookOptions.value[index]?.id ?? ''
}

function openEntry(): void {
  go('/sub-record/form')
}

function openRecord(id: string | number): void {
  go(`/sub-record/form?id=${id}`)
}

async function loadBooks(): Promise<void> {
  try {
    books.value = (await fetchBooks()).items
  } catch {
    books.value = []
  }
}

onShow(() => {
  if (!ensureFamilySelected()) return
  void list.reload()
  void loadBooks()
})

onReachBottom(() => {
  void list.loadMore()
})

onBeforeUnmount(() => {
  if (keywordTimer) clearTimeout(keywordTimer)
})
</script>

<template>
  <view class="screen screen--tab">
    <view class="page">
      <SummaryStrip :summary="list.summary.value" />

      <view class="toolbar card">
        <view class="search-box">
          <text class="search-box__icon">⌕</text>
          <input
            class="search-box__input"
            :value="keywordInput"
            placeholder="搜索亲友、事情、备注"
            confirm-type="search"
            @input="onKeywordInput"
          />
        </view>
        <view class="filters">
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
          <picker mode="selector" :range="bookOptions" range-key="name" @change="onBookChange">
            <view class="chip chip--flat">{{ bookLabel }}</view>
          </picker>
          <text v-if="list.hasFilters.value" class="btn btn--text btn--small" @click="clearFilters">清除</text>
        </view>
      </view>

      <view v-if="list.error.value" class="empty-tip">{{ list.error.value }}</view>
      <view v-else-if="list.loading.value && !list.items.value.length" class="loading-tip">加载中…</view>
      <view v-else-if="!list.items.value.length" class="empty-tip">
        {{ list.hasFilters.value ? '没有符合条件的记录' : '还没有记录，记下第一笔吧' }}
      </view>
      <template v-else>
        <RecordRow
          v-for="record in list.items.value"
          :key="record.id"
          :record="record"
          mode="ledger"
          @click="openRecord(record.id)"
        />
        <view class="loading-tip" @click="list.loadMore">
          {{ list.loadingMore.value ? '加载中…' : list.hasMore.value ? '上拉或点击加载更多' : '没有更多了' }}
        </view>
      </template>
    </view>

    <view class="fab" @click="openEntry">记一笔</view>
  </view>
</template>

<style lang="scss" scoped>
.toolbar {
  padding: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.filters {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
  flex-wrap: wrap;
}

.segmented {
  flex: 1;
  min-width: 160px;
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
