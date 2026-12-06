<script setup lang="ts">
// 礼簿详情：资料 + 本簿收礼记录。
import { onLoad, onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import { ref, watch } from 'vue'

import { deleteBook, fetchBookDetail } from '@/api/book'
import type { BookItem } from '@/api/types'
import RecordRow from '@/components/mp/RecordRow.vue'
import SummaryStrip from '@/components/mp/SummaryStrip.vue'
import { useMpRecordList } from '@/mp/composables/useMpRecordList'
import { back, confirm, go, queryId, toast } from '@/mp/nav'
import { useMpUiStore } from '@/stores/mp'
import { formatFullDate } from '@/utils/date'

const ui = useMpUiStore()
const bookId = ref('')
const book = ref<BookItem | null>(null)
const loading = ref(false)
const error = ref('')

const list = useMpRecordList(() => ({
  bookId: bookId.value || undefined,
  direction: 'in',
}))

async function loadBook(): Promise<void> {
  if (!bookId.value) return
  loading.value = true
  error.value = ''
  try {
    book.value = await fetchBookDetail(bookId.value)
    uni.setNavigationBarTitle({ title: book.value.name })
  } catch (err) {
    book.value = null
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function openEdit(): void {
  go(`/sub-book/edit?id=${bookId.value}`)
}

function openEntry(): void {
  go(`/sub-record/form?bookId=${bookId.value}&direction=in`)
}

function openRecord(id: string | number): void {
  go(`/sub-record/form?id=${id}`)
}

async function remove(): Promise<void> {
  if (!book.value) return
  const ok = await confirm(`删除礼簿「${book.value.name}」？有关联记录时会阻止删除。`)
  if (!ok) return
  try {
    await deleteBook(book.value.id)
    toast('礼簿已删除', 'success')
    ui.markChanged()
    back()
  } catch (err) {
    toast(err instanceof Error ? err.message : '删除失败')
  }
}

watch(
  () => ui.revision,
  () => void loadBook(),
)

onLoad((query) => {
  bookId.value = queryId(query)
})

onShow(() => {
  void loadBook()
  if (bookId.value) void list.reload()
})

onPullDownRefresh(async () => {
  await Promise.all([loadBook(), list.reload()])
  uni.stopPullDownRefresh()
})

onReachBottom(() => {
  void list.loadMore()
})
</script>

<template>
  <view class="screen">
    <view class="page">
      <view v-if="error" class="empty-tip">{{ error }}</view>
      <view v-else-if="loading && !book" class="loading-tip">加载中…</view>
      <template v-else-if="book">
        <view class="hero card">
          <text class="hero__name">{{ book.name }}</text>
          <text class="hero__meta">
            {{ book.categoryLabel }}
            <text v-if="book.occurredOn"> · {{ formatFullDate(book.occurredOn) }}</text>
            · {{ book.recordCount }} 笔
          </text>
          <text v-if="book.description" class="hero__desc">{{ book.description }}</text>
        </view>

        <SummaryStrip :summary="list.summary.value" />

        <view class="actions">
          <view class="btn btn--secondary btn--small" @click="openEdit">编辑</view>
          <view class="btn btn--secondary btn--small" @click="openEntry">记一笔</view>
          <view class="btn btn--danger btn--small" @click="remove">删除</view>
        </view>

        <view v-if="list.error.value" class="empty-tip">{{ list.error.value }}</view>
        <view v-else-if="list.loading.value && !list.items.value.length" class="loading-tip">加载中…</view>
        <view v-else-if="!list.items.value.length" class="empty-tip">这本礼簿还没有收礼记录</view>
        <template v-else>
          <RecordRow
            v-for="record in list.items.value"
            :key="record.id"
            :record="record"
            mode="book"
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
  margin-top: 6px;
  font-size: 13px;
  color: var(--c-ink-3);
}

.hero__desc {
  display: block;
  margin-top: 10px;
  font-size: 14px;
  line-height: 22px;
  color: var(--c-ink-2);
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
</style>
