<script setup lang="ts">
// 记一笔 / 编辑记录：新建可同一亲友多笔（每笔自选收送）；编辑仍为单条。
import { onLoad } from '@dcloudio/uni-app'
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'

import { fetchBooks } from '@/api/book'
import { ApiError } from '@/api/http'
import { fetchPersonDetail, fetchPersons, updatePerson } from '@/api/person'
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

interface EntryLine {
  key: string
  direction: Direction
  bookId: string | number
  matter: string
  amountText: string
  date: string
  note: string
}

const ui = useMpUiStore()
const recordId = ref<string | number>('')
const books = ref<BookItem[]>([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const lineErrorKey = ref('')
const suggestions = ref<PersonItem[]>([])
const candidates = ref<PersonCandidate[]>([])
let suggestTimer: ReturnType<typeof setTimeout> | undefined
let presetPersonId: string | number = ''
let presetBookId: string | number = ''
let presetDirection: Direction | '' = ''
let lineSeq = 0

const person = reactive({
  personId: '' as string | number,
  personQuery: '',
  personRemark: '',
})

/** 编辑态沿用单条字段。 */
const edit = reactive({
  direction: 'in' as Direction,
  bookId: '' as string | number,
  matter: '',
  amountText: '',
  date: todayString(),
  note: '',
})

const lines = ref<EntryLine[]>([])

const title = computed(() => (recordId.value ? '编辑记录' : '记一笔'))
const isNewPerson = computed(() => !person.personId && person.personQuery.trim() !== '')
const showPersonRemark = computed(() => person.personQuery.trim() !== '')
const personSelectedLabel = computed(() => {
  if (!person.personId) return ''
  const name = person.personQuery.trim()
  const remark = person.personRemark.trim()
  return remark ? `${name} · ${remark}` : name
})
const editAmountCent = computed(() => yuanToCent(edit.amountText))
const editUpper = computed(() => (editAmountCent.value > 0 ? centToChinese(editAmountCent.value) : ''))
const editBookIndex = computed(() => bookIndexOf(edit.bookId))
const editSelectedBookName = computed(() => bookNameOf(edit.bookId))
const hasInLine = computed(() => lines.value.some((line) => line.direction === 'in'))

function nextKey(): string {
  lineSeq += 1
  return `line-${lineSeq}`
}

function defaultBookId(): string | number {
  return presetBookId || books.value[0]?.id || ''
}

function createLine(direction: Direction = 'in'): EntryLine {
  const bookId = defaultBookId()
  const line: EntryLine = {
    key: nextKey(),
    direction,
    bookId,
    matter: '',
    amountText: '',
    date: todayString(),
    note: '',
  }
  applyBookDateToLine(line)
  return line
}

function bookIndexOf(bookId: string | number): number {
  const index = books.value.findIndex((item) => item.id === bookId)
  return index >= 0 ? index : 0
}

function bookNameOf(bookId: string | number): string {
  return books.value.find((item) => item.id === bookId)?.name || (books.value.length ? '请选择礼簿' : '还没有礼簿')
}

function applyBookDateToLine(line: EntryLine): void {
  if (line.direction !== 'in') return
  const book = books.value.find((item) => item.id === line.bookId)
  if (book?.occurredOn) line.date = book.occurredOn
}

function applyEditBookDate(): void {
  if (recordId.value || edit.direction !== 'in') return
  const book = books.value.find((item) => item.id === edit.bookId)
  if (book?.occurredOn) edit.date = book.occurredOn
}

function choosePerson(item: { id: string | number; name: string; remark: string; displayName?: string }): void {
  person.personId = item.id
  person.personQuery = item.name
  person.personRemark = item.remark || ''
  suggestions.value = []
  candidates.value = []
}

/** 已选亲友时把表单上的备注写回亲友资料。 */
async function syncSelectedPersonRemark(): Promise<void> {
  if (!person.personId) return
  const name = person.personQuery.trim()
  if (!name) return
  const updated = await updatePerson(person.personId, {
    name,
    remark: person.personRemark.trim(),
  })
  person.personQuery = updated.name
  person.personRemark = updated.remark
}

function onPersonInput(event: Event): void {
  person.personQuery = inputValue(event)
  person.personId = ''
  candidates.value = []
  if (suggestTimer) clearTimeout(suggestTimer)
  const keyword = person.personQuery.trim()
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

function onRemarkInput(event: Event): void {
  person.personRemark = inputValue(event)
}

function lineAmountCent(line: EntryLine): number {
  return yuanToCent(line.amountText)
}

function lineUpper(line: EntryLine): string {
  const cent = lineAmountCent(line)
  return cent > 0 ? centToChinese(cent) : ''
}

function setLineDirection(line: EntryLine, direction: Direction): void {
  line.direction = direction
  if (direction === 'in') {
    if (!line.bookId) line.bookId = defaultBookId()
    applyBookDateToLine(line)
  }
}

function onLineAmountInput(line: EntryLine, event: Event): void {
  line.amountText = inputValue(event)
}

function onLineMatterInput(line: EntryLine, event: Event): void {
  line.matter = inputValue(event)
}

function onLineNoteInput(line: EntryLine, event: Event): void {
  line.note = inputValue(event)
}

function onLineBookChange(line: EntryLine, event: Event): void {
  const index = Number((event as unknown as { detail: { value: string } }).detail.value)
  line.bookId = books.value[index]?.id || ''
  applyBookDateToLine(line)
}

function onLineDateChange(line: EntryLine, event: Event): void {
  line.date = inputValue(event)
}

function addLine(): void {
  lines.value.push(createLine(presetDirection || 'in'))
}

function removeLine(key: string): void {
  if (lines.value.length <= 1) return
  lines.value = lines.value.filter((line) => line.key !== key)
  if (lineErrorKey.value === key) lineErrorKey.value = ''
}

function onEditAmountInput(event: Event): void {
  edit.amountText = inputValue(event)
}

function onEditMatterInput(event: Event): void {
  edit.matter = inputValue(event)
}

function onEditNoteInput(event: Event): void {
  edit.note = inputValue(event)
}

function onEditBookChange(event: Event): void {
  const index = Number((event as unknown as { detail: { value: string } }).detail.value)
  edit.bookId = books.value[index]?.id || ''
}

function onEditDateChange(event: Event): void {
  edit.date = inputValue(event)
}

function setEditDirection(direction: Direction): void {
  edit.direction = direction
}

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    books.value = (await fetchBooks()).items
    if (recordId.value) {
      const record = await fetchRecordDetail(recordId.value)
      edit.direction = record.direction
      choosePerson({ id: record.personId, name: record.personName, remark: record.personRemark })
      edit.bookId = record.bookId
      edit.matter = record.matter
      edit.amountText = record.amountCent ? centToYuanText(record.amountCent) : ''
      edit.date = record.occurredOn
      edit.note = record.note
      return
    }
    if (presetPersonId) {
      choosePerson(await fetchPersonDetail(presetPersonId))
    }
    const direction = presetDirection || 'in'
    const line = createLine(direction)
    if (!line.bookId) line.bookId = defaultBookId()
    applyBookDateToLine(line)
    lines.value = [line]
    edit.bookId = defaultBookId()
    applyEditBookDate()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function validatePerson(): string {
  if (!person.personId && !person.personQuery.trim()) return '请选择或填写亲友'
  if (recordId.value && !person.personId) return '请从候选里选择亲友'
  return ''
}

function validateEdit(): string {
  const personErr = validatePerson()
  if (personErr) return personErr
  if (edit.direction === 'in' && !edit.bookId) return '收礼需要选择礼簿'
  if (!edit.date) return '请选择日期'
  return ''
}

function validateLines(): string {
  const personErr = validatePerson()
  if (personErr) return personErr
  if (!lines.value.length) return '请至少添加一笔'
  const inBooks = new Map<string, string>()
  for (let i = 0; i < lines.value.length; i += 1) {
    const line = lines.value[i]
    const label = `第 ${i + 1} 笔`
    if (line.direction === 'in') {
      if (!line.bookId) {
        lineErrorKey.value = line.key
        return `${label}：收礼需要选择礼簿`
      }
      const bookKey = String(line.bookId)
      const prev = inBooks.get(bookKey)
      if (prev) {
        lineErrorKey.value = line.key
        return `${label}与${prev}选了同一本礼簿，同人收礼不能重复`
      }
      inBooks.set(bookKey, label)
    }
    if (!line.date) {
      lineErrorKey.value = line.key
      return `${label}：请选择日期`
    }
  }
  lineErrorKey.value = ''
  return ''
}

async function saveEdit(): Promise<void> {
  error.value = validateEdit()
  if (error.value) return
  saving.value = true
  const bookId = edit.direction === 'in' ? edit.bookId : ''
  const matter = edit.direction === 'out' ? edit.matter.trim() : ''
  try {
    await syncSelectedPersonRemark()
    await updateRecord(recordId.value, {
      personId: person.personId,
      bookId,
      direction: edit.direction,
      amountCent: editAmountCent.value,
      matter,
      note: edit.note.trim(),
      occurredOn: edit.date,
    })
    ui.markChanged()
    toast('已保存修改', 'success')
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

async function saveCreate(): Promise<void> {
  error.value = validateLines()
  if (error.value) return
  saving.value = true
  let created = 0
  const hadPersonId = Boolean(person.personId)
  const typedRemark = person.personRemark.trim()
  try {
    if (hadPersonId) await syncSelectedPersonRemark()
    for (let i = 0; i < lines.value.length; i += 1) {
      const line = lines.value[i]
      lineErrorKey.value = line.key
      const bookId = line.direction === 'in' ? line.bookId : ''
      const matter = line.direction === 'out' ? line.matter.trim() : ''
      const record = await createRecord({
        personId: person.personId || undefined,
        personName: person.personId ? undefined : person.personQuery.trim(),
        personRemark: person.personId ? undefined : typedRemark,
        bookId,
        direction: line.direction,
        amountCent: lineAmountCent(line),
        matter,
        note: line.note.trim(),
        occurredOn: line.date,
      })
      created += 1
      if (!person.personId && record.personId) {
        choosePerson({
          id: record.personId,
          name: record.personName,
          remark: typedRemark || record.personRemark,
        })
        // 按姓名命中已有亲友时，create 不会改备注，这里补写一次。
        if (typedRemark) await syncSelectedPersonRemark()
      }
    }
    lineErrorKey.value = ''
    ui.markChanged()
    toast(created > 1 ? `已记下 ${created} 笔` : `已记下：${person.personQuery.trim()}`, 'success')
    back()
  } catch (err) {
    const ambiguous = err instanceof ApiError && err.custom?.reason === 'person_ambiguous' && Array.isArray(err.data)
    if (ambiguous) {
      candidates.value = (err as ApiError).data as PersonCandidate[]
      lineErrorKey.value = ''
    }
    const prefix = created > 0 ? `已保存 ${created} 笔，后续失败：` : ''
    error.value = prefix + (err instanceof Error ? err.message : '保存失败')
  } finally {
    saving.value = false
  }
}

async function save(): Promise<void> {
  if (recordId.value) {
    await saveEdit()
    return
  }
  await saveCreate()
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
  () => edit.direction,
  (direction) => {
    if (direction !== 'in') return
    if (!edit.bookId) edit.bookId = defaultBookId()
    applyEditBookDate()
  },
)

watch(() => edit.bookId, applyEditBookDate)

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
            <text class="field__label">亲友</text>
            <input
              class="field__full"
              :value="person.personQuery"
              placeholder="姓名或拼音首字母"
              @input="onPersonInput"
            />
            <text v-if="person.personId" class="field__hint">已选：{{ personSelectedLabel }}</text>
            <text v-else-if="isNewPerson" class="field__hint">未选已有亲友时按姓名匹配；找不到就新建。</text>
          </view>

          <view v-if="suggestions.length" class="suggest">
            <view
              v-for="item in suggestions"
              :key="item.id"
              class="suggest__item"
              @click="choosePerson(item)"
            >
              <text>{{ item.displayName }}</text>
              <text class="caption">往来 {{ item.recordCount }} 笔</text>
            </view>
          </view>

          <view v-if="showPersonRemark" class="field">
            <text class="field__label">备注</text>
            <input
              class="field__input"
              :value="person.personRemark"
              maxlength="32"
              placeholder="亲友备注，选填"
              @input="onRemarkInput"
            />
          </view>
        </view>

        <!-- 编辑：单条 -->
        <view v-if="recordId" class="form-card">
          <view class="field field--block">
            <text class="field__label">方向</text>
            <view class="segmented">
              <view
                class="segmented__item"
                :class="{ 'segmented__item--on': edit.direction === 'in' }"
                @click="setEditDirection('in')"
              >
                收
              </view>
              <view
                class="segmented__item"
                :class="{ 'segmented__item--on': edit.direction === 'out' }"
                @click="setEditDirection('out')"
              >
                送
              </view>
            </view>
          </view>

          <picker
            v-if="edit.direction === 'in'"
            mode="selector"
            :range="books"
            range-key="name"
            :value="editBookIndex"
            @change="onEditBookChange"
          >
            <view class="field">
              <text class="field__label">礼簿</text>
              <text class="field__value">{{ editSelectedBookName }}</text>
              <text class="field__arrow">›</text>
            </view>
          </picker>
          <view v-else class="field">
            <text class="field__label">事情</text>
            <input
              class="field__input"
              :value="edit.matter"
              maxlength="128"
              placeholder="如：张三升学酒"
              @input="onEditMatterInput"
            />
          </view>

          <view class="field">
            <text class="field__label">金额</text>
            <input
              class="field__input"
              type="digit"
              :value="edit.amountText"
              placeholder="元"
              @input="onEditAmountInput"
            />
          </view>
          <view v-if="editUpper" class="upper">{{ editUpper }}</view>

          <picker mode="date" :value="edit.date" @change="onEditDateChange">
            <view class="field">
              <text class="field__label">日期</text>
              <text class="field__value">{{ edit.date || '选择日期' }}</text>
              <text class="field__arrow">›</text>
            </view>
          </picker>

          <view class="field field--area">
            <text class="field__label">备注</text>
            <textarea
              class="field__textarea"
              :value="edit.note"
              maxlength="256"
              placeholder="礼品、火炮等补充信息"
              @input="onEditNoteInput"
            />
          </view>
        </view>

        <!-- 新建：多笔 -->
        <template v-else>
          <view
            v-for="(line, index) in lines"
            :key="line.key"
            class="form-card entry-card"
            :class="{ 'entry-card--err': lineErrorKey === line.key }"
          >
            <view class="entry-head">
              <text class="entry-head__title">第 {{ index + 1 }} 笔</text>
              <text
                v-if="lines.length > 1"
                class="entry-head__remove"
                @click="removeLine(line.key)"
              >
                删除
              </text>
            </view>

            <view class="field field--block">
              <text class="field__label">方向</text>
              <view class="segmented">
                <view
                  class="segmented__item"
                  :class="{ 'segmented__item--on': line.direction === 'in' }"
                  @click="setLineDirection(line, 'in')"
                >
                  收
                </view>
                <view
                  class="segmented__item"
                  :class="{ 'segmented__item--on': line.direction === 'out' }"
                  @click="setLineDirection(line, 'out')"
                >
                  送
                </view>
              </view>
            </view>

            <picker
              v-if="line.direction === 'in'"
              mode="selector"
              :range="books"
              range-key="name"
              :value="bookIndexOf(line.bookId)"
              @change="onLineBookChange(line, $event)"
            >
              <view class="field">
                <text class="field__label">礼簿</text>
                <text class="field__value">{{ bookNameOf(line.bookId) }}</text>
                <text class="field__arrow">›</text>
              </view>
            </picker>
            <view v-else class="field">
              <text class="field__label">事情</text>
              <input
                class="field__input"
                :value="line.matter"
                maxlength="128"
                placeholder="如：张三升学酒"
                @input="onLineMatterInput(line, $event)"
              />
            </view>

            <view class="field">
              <text class="field__label">金额</text>
              <input
                class="field__input"
                type="digit"
                :value="line.amountText"
                placeholder="元"
                @input="onLineAmountInput(line, $event)"
              />
            </view>
            <view v-if="lineUpper(line)" class="upper">{{ lineUpper(line) }}</view>

            <picker mode="date" :value="line.date" @change="onLineDateChange(line, $event)">
              <view class="field">
                <text class="field__label">日期</text>
                <text class="field__value">{{ line.date || '选择日期' }}</text>
                <text class="field__arrow">›</text>
              </view>
            </picker>

            <view class="field field--area">
              <text class="field__label">备注</text>
              <textarea
                class="field__textarea"
                :value="line.note"
                maxlength="256"
                placeholder="礼品、火炮等补充信息"
                @input="onLineNoteInput(line, $event)"
              />
            </view>
          </view>

          <view class="add-line" @click="addLine">+ 添加一笔</view>
          <view v-if="hasInLine" class="hint caption">收礼日期会随所选礼簿自动带出，可再改。</view>
        </template>
      </template>
    </view>

    <view class="bottom-bar">
      <view v-if="recordId" class="btn btn--danger bottom-bar__btn" @click="remove">删除</view>
      <view
        class="btn btn--primary bottom-bar__btn bottom-bar__btn--main"
        :class="{ 'btn--disabled': saving }"
        @click="save"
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

.entry-card--err {
  box-shadow: 0 0 0 1px var(--c-danger), var(--shadow-card);
}

.entry-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 4px;
}

.entry-head__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--c-ink-2);
}

.entry-head__remove {
  font-size: 13px;
  color: var(--c-danger);
}

.add-line {
  margin-top: var(--card-gap);
  padding: 14px;
  border-radius: var(--r-m);
  background: var(--c-surface);
  box-shadow: var(--shadow-card);
  text-align: center;
  font-size: 15px;
  color: var(--c-primary);
  font-weight: 600;
}

.hint {
  margin-top: var(--sp-3);
  padding: 0 4px;
}

.screen {
  padding-bottom: calc(72px + env(safe-area-inset-bottom));
}
</style>
