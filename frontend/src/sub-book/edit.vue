<script setup lang="ts">
// 新建 / 编辑礼簿：名称、种类、日期、备注。
import { onLoad } from '@dcloudio/uni-app'
import { computed, reactive, ref } from 'vue'

import { createBook, fetchBookDetail, updateBook } from '@/api/book'
import { back, go, inputValue, queryId, toast } from '@/mp/nav'
import { bookCategories } from '@/styles/palette'
import { useMpUiStore } from '@/stores/mp'
import { todayString } from '@/utils/date'

const ui = useMpUiStore()
const bookId = ref('')
const loading = ref(false)
const saving = ref(false)
const error = ref('')

const form = reactive({
  name: '',
  category: bookCategories[0].code as string,
  description: '',
  occurredOn: todayString(),
})

const title = computed(() => (bookId.value ? '编辑礼簿' : '新建礼簿'))
const categoryIndex = computed(() => {
  const index = bookCategories.findIndex((item) => item.code === form.category)
  return index >= 0 ? index : 0
})

async function load(): Promise<void> {
  if (!bookId.value) return
  loading.value = true
  try {
    const book = await fetchBookDetail(bookId.value)
    form.name = book.name
    form.category = book.category
    form.description = book.description
    form.occurredOn = book.occurredOn || todayString()
    uni.setNavigationBarTitle({ title: '编辑礼簿' })
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function onNameInput(event: Event): void {
  form.name = inputValue(event)
}

function onDescInput(event: Event): void {
  form.description = inputValue(event)
}

function onCategoryChange(event: Event): void {
  const index = Number((event as unknown as { detail: { value: string } }).detail.value)
  form.category = bookCategories[index]?.code || bookCategories[0].code
}

function onDateChange(event: Event): void {
  form.occurredOn = inputValue(event)
}

async function save(): Promise<void> {
  if (!form.name.trim()) {
    error.value = '请填写礼簿名称'
    return
  }
  saving.value = true
  error.value = ''
  const params = {
    name: form.name.trim(),
    category: form.category.trim(),
    description: form.description.trim(),
    occurredOn: form.occurredOn,
  }
  try {
    const saved = bookId.value ? await updateBook(bookId.value, params) : await createBook(params)
    toast(bookId.value ? '礼簿已保存' : '礼簿已新建', 'success')
    ui.markChanged()
    if (bookId.value) {
      back()
    } else {
      go(`/sub-book/detail?id=${saved.id}`, 'redirect')
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

onLoad((query) => {
  bookId.value = queryId(query)
  uni.setNavigationBarTitle({ title: title.value })
  void load()
})
</script>

<template>
  <view class="screen">
    <view class="page">
      <view v-if="loading" class="loading-tip">加载中…</view>
      <template v-else>
        <view v-if="error" class="alert alert--err">{{ error }}</view>

        <view class="form-card">
          <view class="field">
            <text class="field__label">名称</text>
            <input
              class="field__input"
              :value="form.name"
              maxlength="64"
              placeholder="如 2024 年婚宴礼簿"
              @input="onNameInput"
            />
          </view>
          <picker mode="selector" :range="[...bookCategories]" range-key="label" :value="categoryIndex" @change="onCategoryChange">
            <view class="field">
              <text class="field__label">种类</text>
              <text class="field__value">
                {{ bookCategories.find((item) => item.code === form.category)?.label || form.category }}
              </text>
              <text class="field__arrow">›</text>
            </view>
          </picker>
          <picker mode="date" :value="form.occurredOn" @change="onDateChange">
            <view class="field">
              <text class="field__label">日期</text>
              <text class="field__value">{{ form.occurredOn || '选择日期' }}</text>
              <text class="field__arrow">›</text>
            </view>
          </picker>
          <view class="field field--area">
            <text class="field__label">备注</text>
            <textarea
              class="field__textarea"
              :value="form.description"
              maxlength="256"
              placeholder="存放位置、起始年份等"
              @input="onDescInput"
            />
          </view>
        </view>

        <view class="hint caption">记一笔选中该礼簿时，日期会自动带出，可再改。</view>
      </template>
    </view>

    <view class="bottom-bar">
      <view class="btn btn--secondary bottom-bar__btn" @click="back">取消</view>
      <view class="btn btn--primary bottom-bar__btn bottom-bar__btn--main" :class="{ 'btn--disabled': saving }" @click="save">
        {{ saving ? '保存中…' : '保存' }}
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.alert {
  margin: var(--sp-3) 0;
  padding: var(--sp-3);
  border-radius: var(--r-s);
  font-size: 13px;
  line-height: 20px;
}

.alert--err {
  background: var(--c-danger-light);
  color: var(--c-danger);
}

.field--area {
  align-items: flex-start;
  min-height: 96px;
  padding-top: 14px;
  padding-bottom: 14px;
}

.field__textarea {
  flex: 1;
  min-height: 72px;
  font-size: 15px;
  color: var(--c-ink-1);
  text-align: right;
}

.hint {
  margin-top: var(--sp-3);
  padding: 0 4px;
}

.screen {
  padding-bottom: calc(72px + env(safe-area-inset-bottom));
}
</style>
