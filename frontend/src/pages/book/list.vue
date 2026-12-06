<script setup lang="ts">
// 礼簿 tab：按名称/种类筛选，新建与进入详情。
import { onShow } from '@dcloudio/uni-app'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { fetchBooks } from '@/api/book'
import type { BookItem } from '@/api/types'
import Money from '@/components/Money.vue'
import { ensureFamilySelected } from '@/mp/ensureFamily'
import { go, inputValue, toast } from '@/mp/nav'
import { bookCategories, bookCategoryColor, paletteOf } from '@/styles/palette'
import { useMpUiStore } from '@/stores/mp'
import { formatFullDate } from '@/utils/date'

const ui = useMpUiStore()
const keywordInput = ref('')
const keyword = ref('')
const category = ref('')
const books = ref<BookItem[]>([])
const loading = ref(false)
const error = ref('')
let keywordTimer: ReturnType<typeof setTimeout> | undefined
let seq = 0

const categoryOptions = computed(() => [{ code: '', label: '全部' }, ...bookCategories])

function categoryStyle(code: string): Record<string, string> {
  const color = paletteOf(bookCategoryColor(code))
  return { background: color.light, color: color.main }
}

async function reload(): Promise<void> {
  const current = ++seq
  loading.value = true
  error.value = ''
  try {
    const result = await fetchBooks({
      keyword: keyword.value || undefined,
      category: category.value || undefined,
    })
    if (current !== seq) return
    books.value = result.items
  } catch (err) {
    if (current === seq) {
      books.value = []
      error.value = err instanceof Error ? err.message : '加载失败'
      toast(error.value)
    }
  } finally {
    if (current === seq) loading.value = false
  }
}

watch(keywordInput, (value) => {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    keyword.value = value.trim()
    void reload()
  }, 250)
})

watch(category, () => void reload())

watch(
  () => ui.revision,
  () => void reload(),
)

function onKeywordInput(event: Event): void {
  keywordInput.value = inputValue(event)
}

function openBook(id: string | number): void {
  go(`/sub-book/detail?id=${id}`)
}

function createBook(): void {
  go('/sub-book/edit')
}

onShow(() => {
  if (!ensureFamilySelected()) return
  void reload()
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
            placeholder="搜索礼簿名称或备注"
            confirm-type="search"
            @input="onKeywordInput"
          />
        </view>
        <view class="chips">
          <text
            v-for="option in categoryOptions"
            :key="option.code"
            class="chip"
            :class="{ 'chip--on': category === option.code }"
            @click="category = option.code"
          >
            {{ option.label }}
          </text>
        </view>
      </view>

      <view v-if="error" class="empty-tip">{{ error }}</view>
      <view v-else-if="loading && !books.length" class="loading-tip">加载中…</view>
      <view v-else-if="!books.length" class="empty-tip">
        {{ keyword || category ? '没有符合条件的礼簿' : '还没有礼簿，先新建一本吧' }}
      </view>
      <view v-else class="books">
        <view v-for="book in books" :key="book.id" class="book card" @click="openBook(book.id)">
          <view class="book__head">
            <text class="book__name">{{ book.name }}</text>
            <text class="book__cat" :style="categoryStyle(book.category)">{{ book.categoryLabel }}</text>
          </view>
          <view class="book__meta">
            <text v-if="book.occurredOn">{{ formatFullDate(book.occurredOn) }}</text>
            <text> · {{ book.recordCount }} 笔</text>
          </view>
          <view v-if="book.description" class="book__desc">{{ book.description }}</view>
          <view class="book__foot">
            <text class="caption">收礼合计</text>
            <Money :cent="book.inCent" direction="in" size="m" />
          </view>
        </view>
      </view>
    </view>

    <view class="fab" @click="createBook">新建</view>
  </view>
</template>

<style lang="scss" scoped>
.toolbar {
  padding: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
}

.books {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.book {
  padding: var(--sp-4);
}

.book__head {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}

.book__name {
  flex: 1;
  min-width: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--c-ink-1);
}

.book__cat {
  flex: none;
  padding: 2px 8px;
  border-radius: var(--r-xs);
  font-size: 12px;
}

.book__meta {
  margin-top: 6px;
  font-size: 12px;
  color: var(--c-ink-3);
}

.book__desc {
  margin-top: 8px;
  font-size: 13px;
  color: var(--c-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.book__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: var(--sp-3);
  padding-top: var(--sp-3);
  box-shadow: inset 0 1px 0 var(--c-divider);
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
