<script setup lang="ts">
// 记一笔 / 编辑记录：方向、亲友、礼簿或事情、金额、日期、备注。
import { onLoad } from '@dcloudio/uni-app'
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'

import { fetchBooks } from '@/api/book'
import { ApiError } from '@/api/http'
import { fetchPersonDetail, fetchPersons } from '@/api/person'
import { createRecord, deleteRecord, fetchRecordDetail, updateRecord } from '@/api/record'
import type { BookItem, Direction, PersonItem } from '@/api/types'
import { back, confirm, inputValue, toast } from '@/mp/nav'
import { useMpUiStore } from '@/stores/mp'
import { centToChinese } from '@/utils/chinese-amount'
import { todayString } from '@/utils/date'
import { centToYuanText, yuanToCent } from '@/utils/money'

interface PersonCandidate {
  id: string | number
  name: string
  remark: string
}

const ui = useMpUiStore()
const recordId = ref<string | number>('')
const books = ref<BookItem[]>([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const suggestions = ref<PersonItem[]>([])
const candidates = ref<PersonCandidate[]>([])
let suggestTimer: ReturnType<typeof setTimeout> | undefined
let presetPersonId: string | number = ''
let presetBookId: string | number = ''
let presetDirection: Direction | '' = ''

const form = reactive({
  direction: 'in' as Direction,
  personId: '' as string | number,
  personLabel: '',
  personQuery: '',
  personRemark: '',
  bookId: '' as string | number,
  matter: '',
  amountText: '',
  date: todayString(),
  note: '',
})

const title = computed(() => (recordId.value ? '编辑记录' : '记一笔'))
const amountCent = computed(() => yuanToCent(form.amountText))
const upper = computed(() => (amountCent.value > 0 ? centToChinese(amountCent.value) : ''))
const isNewPerson = computed(() => !form.personId && form.personQuery.trim() !== '')
const bookIndex = computed(() => {
  const index = books.value.findIndex((item) => item.id === form.bookId)
  return index >= 0 ? index : 0
})
const selectedBookName = computed(
  () => books.value.find((item) => item.id === form.bookId)?.name || (books.value.length ? '请选择礼簿' : '还没有礼簿'),
)

function applyBookDate(): void {
  if (recordId.value || form.direction !== 'in') return
  const book = books.value.find((item) => item.id === form.bookId)
  if (book?.occurredOn) form.date = book.occurredOn
}

function choosePerson(person: { id: string | number; name: string; remark: string; displayName?: string }): void {
  form.personId = person.id
  form.personLabel = person.displayName || (person.remark ? `${person.name} · ${person.remark}` : person.name)
  form.personQuery = form.personLabel
  form.personRemark = ''
  suggestions.value = []
  candidates.value = []
}

function onPersonInput(event: Event): void {
  form.personQuery = inputValue(event)
  form.personId = ''
  candidates.value = []
  if (suggestTimer) clearTimeout(suggestTimer)
  const keyword = form.personQuery.trim()
  if (!keyword) {
    suggestions.value = []
    return
  }
  suggestTimer = setTimeout(() => {
    fetchPersons({ keyword, pageSize: 8 })
      .then((page) => {
        suggestions.value = page.items
      })
      .catch(() => {
        suggestions.value = []
      })
  }, 200)
}

function onAmountInput(event: Event): void {
  form.amountText = inputValue(event)
}

function onMatterInput(event: Event): void {
  form.matter = inputValue(event)
}

function onRemarkInput(event: Event): void {
  form.personRemark = inputValue(event)
}

function onNoteInput(event: Event): void {
  form.note = inputValue(event)
}

function onBookChange(event: Event): void {
  const index = Number((event as unknown as { detail: { value: string } }).detail.value)
  form.bookId = books.value[index]?.id || ''
}

function onDateChange(event: Event): void {
  form.date = inputValue(event)
}

function setDirection(direction: Direction): void {
  form.direction = direction
}

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    books.value = (await fetchBooks()).items
    if (recordId.value) {
      const record = await fetchRecordDetail(recordId.value)
      form.direction = record.direction
      choosePerson({ id: record.personId, name: record.personName, remark: record.personRemark })
      form.bookId = record.bookId
      form.matter = record.matter
      form.amountText = record.amountCent ? centToYuanText(record.amountCent) : ''
      form.date = record.occurredOn
      form.note = record.note
      return
    }
    if (presetDirection) form.direction = presetDirection
    if (presetPersonId) {
      choosePerson(await fetchPersonDetail(presetPersonId))
    }
    form.bookId = presetBookId || books.value[0]?.id || ''
    applyBookDate()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function validate(): string {
  if (!form.personId && !form.personQuery.trim()) return '请选择或填写亲友'
  if (recordId.value && !form.personId) return '请从候选里选择亲友'
  if (form.direction === 'in' && !form.bookId) return '收礼需要选择礼簿'
  if (!form.date) return '请选择日期'
  return ''
}

function resetForNext(): void {
  form.personId = ''
  form.personLabel = ''
  form.personQuery = ''
  form.personRemark = ''
  form.amountText = ''
  form.note = ''
  suggestions.value = []
  candidates.value = []
}

async function save(again: boolean): Promise<void> {
  error.value = validate()
  if (error.value) return
  saving.value = true
  const bookId = form.direction === 'in' ? form.bookId : ''
  const matter = form.direction === 'out' ? form.matter.trim() : ''
  try {
    if (recordId.value) {
      await updateRecord(recordId.value, {
        personId: form.personId,
        bookId,
        direction: form.direction,
        amountCent: amountCent.value,
        matter,
        note: form.note.trim(),
        occurredOn: form.date,
      })
      toast('已保存修改', 'success')
    } else {
      await createRecord({
        personId: form.personId || undefined,
        personName: form.personId ? undefined : form.personQuery.trim(),
        personRemark: form.personId ? undefined : form.personRemark.trim(),
        bookId,
        direction: form.direction,
        amountCent: amountCent.value,
        matter,
        note: form.note.trim(),
        occurredOn: form.date,
      })
      toast(`已记下：${form.personQuery.trim()}`, 'success')
    }
    ui.markChanged()
    if (again && !recordId.value) {
      resetForNext()
      return
    }
    back()
  } catch (err) {
    const ambiguous = err instanceof ApiError && err.custom?.reason === 'person_ambiguous' && Array.isArray(err.data)
    if (ambiguous) {
      candidates.value = (err as ApiError).data as PersonCandidate[]
    }
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!recordId.value) return
  const ok = await confirm('删除这条记录？此操作不能撤销。')
  if (!ok) return
  try {
    await deleteRecord(recordId.value)
    ui.markChanged()
    toast('已删除', 'success')
    back()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败'
  }
}

watch(
  () => form.direction,
  (direction) => {
    if (direction !== 'in') return
    if (!form.bookId) form.bookId = books.value[0]?.id || ''
    applyBookDate()
  },
)

watch(() => form.bookId, applyBookDate)

onLoad((query) => {
  recordId.value = query?.id || ''
  presetPersonId = query?.personId || ''
  presetBookId = query?.bookId || ''
  presetDirection = query?.direction === 'out' || query?.direction === 'in' ? query.direction : ''
  uni.setNavigationBarTitle({ title: title.value })
  void load()
})

onBeforeUnmount(() => {
  if (suggestTimer) clearTimeout(suggestTimer)
})
</script>

<template>
  <view class="screen">
    <view class="page">
      <view v-if="loading" class="loading-tip">加载中…</view>
      <template v-else>
        <view v-if="error" class="alert alert--err">{{ error }}</view>

        <view v-if="candidates.length" class="alert alert--warn">
          <text>选择是哪一位：</text>
          <view class="candidate-list">
            <view
              v-for="item in candidates"
              :key="item.id"
              class="chip chip--on"
              @click="choosePerson(item)"
            >
              {{ item.remark ? `${item.name} · ${item.remark}` : item.name }}
            </view>
          </view>
        </view>

        <view class="form-card">
          <view class="field field--block">
            <text class="field__label">方向</text>
            <view class="segmented">
              <view
                class="segmented__item"
                :class="{ 'segmented__item--on': form.direction === 'in' }"
                @click="setDirection('in')"
              >
                收
              </view>
              <view
                class="segmented__item"
                :class="{ 'segmented__item--on': form.direction === 'out' }"
                @click="setDirection('out')"
              >
                送
              </view>
            </view>
          </view>

          <view class="field field--block">
            <text class="field__label">亲友</text>
            <input
              class="field__full"
              :value="form.personQuery"
              placeholder="姓名或拼音首字母"
              @input="onPersonInput"
            />
            <text v-if="form.personId" class="field__hint">已选：{{ form.personLabel }}</text>
            <text v-else-if="isNewPerson" class="field__hint">未选已有亲友时按姓名匹配；找不到就新建。</text>
          </view>

          <view v-if="suggestions.length" class="suggest">
            <view
              v-for="person in suggestions"
              :key="person.id"
              class="suggest__item"
              @click="choosePerson(person)"
            >
              <text>{{ person.displayName }}</text>
              <text class="caption">往来 {{ person.recordCount }} 笔</text>
            </view>
          </view>

          <view v-if="isNewPerson && !recordId" class="field">
            <text class="field__label">备注</text>
            <input
              class="field__input"
              :value="form.personRemark"
              maxlength="32"
              placeholder="亲友备注，选填"
              @input="onRemarkInput"
            />
          </view>

          <picker
            v-if="form.direction === 'in'"
            mode="selector"
            :range="books"
            range-key="name"
            :value="bookIndex"
            @change="onBookChange"
          >
            <view class="field">
              <text class="field__label">礼簿</text>
              <text class="field__value">{{ selectedBookName }}</text>
              <text class="field__arrow">›</text>
            </view>
          </picker>
          <view v-else class="field">
            <text class="field__label">事情</text>
            <input
              class="field__input"
              :value="form.matter"
              maxlength="128"
              placeholder="如：张三升学酒"
              @input="onMatterInput"
            />
          </view>

          <view class="field">
            <text class="field__label">金额</text>
            <input
              class="field__input"
              type="digit"
              :value="form.amountText"
              placeholder="元"
              @input="onAmountInput"
            />
          </view>
          <view v-if="upper" class="upper">{{ upper }}</view>

          <picker mode="date" :value="form.date" @change="onDateChange">
            <view class="field">
              <text class="field__label">日期</text>
              <text class="field__value">{{ form.date || '选择日期' }}</text>
              <text class="field__arrow">›</text>
            </view>
          </picker>

          <view class="field field--area">
            <text class="field__label">备注</text>
            <textarea
              class="field__textarea"
              :value="form.note"
              maxlength="256"
              placeholder="礼品、火炮等补充信息"
              @input="onNoteInput"
            />
          </view>
        </view>
      </template>
    </view>

    <view class="bottom-bar">
      <view v-if="recordId" class="btn btn--danger bottom-bar__btn" @click="remove">删除</view>
      <view
        v-if="!recordId"
        class="btn btn--secondary bottom-bar__btn"
        :class="{ 'btn--disabled': saving }"
        @click="save(true)"
      >
        再记一笔
      </view>
      <view
        class="btn btn--primary bottom-bar__btn bottom-bar__btn--main"
        :class="{ 'btn--disabled': saving }"
        @click="save(false)"
      >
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

.alert--warn {
  background: var(--c-pending-light);
  color: var(--c-pending);
}

.candidate-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}

.field--block {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  min-height: auto;
  padding-top: 12px;
  padding-bottom: 12px;
}

.field--block .field__label {
  width: auto;
}

.field__full {
  width: 100%;
  font-size: 15px;
  color: var(--c-ink-1);
  text-align: left;
}

.field__hint {
  font-size: 12px;
  color: var(--c-ink-3);
  line-height: 18px;
}

.suggest {
  box-shadow: inset 0 1px 0 var(--c-divider);
}

.suggest__item {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4);
  box-shadow: inset 0 -1px 0 var(--c-divider);
}

.upper {
  padding: 0 16px 10px;
  text-align: right;
  font-size: 12px;
  color: var(--c-ink-3);
  box-shadow: inset 0 -1px 0 var(--c-divider);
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

.screen {
  padding-bottom: calc(72px + env(safe-area-inset-bottom));
}
</style>
