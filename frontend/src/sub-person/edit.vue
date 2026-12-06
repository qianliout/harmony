<script setup lang="ts">
// 新建 / 编辑亲友：姓名全局唯一，备注仅补充。
import { onLoad } from '@dcloudio/uni-app'
import { computed, onBeforeUnmount, reactive, ref } from 'vue'

import { ApiError } from '@/api/http'
import { createPerson, fetchPersonDetail, fetchPersons, updatePerson } from '@/api/person'
import type { PersonItem } from '@/api/types'
import { back, go, inputValue, queryId, toast } from '@/mp/nav'
import { useMpUiStore } from '@/stores/mp'

const ui = useMpUiStore()
const personId = ref('')
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const duplicate = ref(false)
const suggestions = ref<PersonItem[]>([])
let suggestTimer: ReturnType<typeof setTimeout> | undefined

const form = reactive({
  name: '',
  remark: '',
})

const title = computed(() => (personId.value ? '编辑亲友' : '新建亲友'))

async function load(): Promise<void> {
  if (!personId.value) return
  loading.value = true
  try {
    const person = await fetchPersonDetail(personId.value)
    form.name = person.name
    form.remark = person.remark
    uni.setNavigationBarTitle({ title: '编辑亲友' })
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败'
  } finally {
    loading.value = false
  }
}

function onNameInput(event: Event): void {
  form.name = inputValue(event)
  if (suggestTimer) clearTimeout(suggestTimer)
  const keyword = form.name.trim()
  if (!keyword || personId.value) {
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
  form.remark = inputValue(event)
}

function applySuggestion(person: PersonItem): void {
  form.name = person.name
  form.remark = person.remark
  suggestions.value = []
  duplicate.value = true
  error.value = `已有亲友「${person.displayName}」。若是同一人请返回详情；若是不同人，请把姓名写具体，例如「${person.name}.龙凤」。`
}

async function save(): Promise<void> {
  if (!form.name.trim()) {
    error.value = '请填写姓名'
    return
  }
  saving.value = true
  error.value = ''
  duplicate.value = false
  const params = { name: form.name.trim(), remark: form.remark.trim() }
  try {
    const saved = personId.value
      ? await updatePerson(personId.value, params)
      : await createPerson(params)
    toast(personId.value ? '亲友已保存' : '亲友已新建', 'success')
    ui.markChanged()
    if (personId.value) {
      back()
    } else {
      go(`/sub-person/detail?id=${saved.id}`, 'redirect')
    }
  } catch (err) {
    duplicate.value = err instanceof ApiError && err.custom?.reason === 'duplicate_person'
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

onLoad((query) => {
  personId.value = queryId(query)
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
        <view v-if="error" class="alert" :class="duplicate ? 'alert--warn' : 'alert--err'">{{ error }}</view>

        <view class="form-card">
          <view class="field">
            <text class="field__label">姓名</text>
            <input
              class="field__input"
              :value="form.name"
              maxlength="32"
              placeholder="必填，全局唯一"
              @input="onNameInput"
            />
          </view>
          <view class="field">
            <text class="field__label">备注</text>
            <input
              class="field__input"
              :value="form.remark"
              maxlength="32"
              placeholder="选填，如 表叔"
              @input="onRemarkInput"
            />
          </view>
        </view>

        <view v-if="suggestions.length" class="suggest card">
          <view
            v-for="person in suggestions"
            :key="person.id"
            class="suggest__item"
            @click="applySuggestion(person)"
          >
            <text>{{ person.displayName }}</text>
            <text class="caption">往来 {{ person.recordCount }} 笔</text>
          </view>
        </view>

        <view class="hint caption">
          同名不同人请把姓名写具体，如「刘强.龙凤」。备注不参与去重。
        </view>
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

.alert--warn {
  background: var(--c-pending-light);
  color: var(--c-pending);
}

.suggest {
  margin-top: var(--sp-3);
  overflow: hidden;
}

.suggest__item {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4);
  box-shadow: inset 0 -1px 0 var(--c-divider);
}

.hint {
  margin-top: var(--sp-3);
  padding: 0 4px;
}

.screen {
  padding-bottom: calc(72px + env(safe-area-inset-bottom));
}
</style>
