<script setup lang="ts">
// 新建 / 编辑亲友：姓名全局唯一；备注仅补充，不参与去重。
import { onBeforeUnmount, reactive, ref } from 'vue'

import { ApiError } from '@/api/http'
import { createPerson, fetchPersons, updatePerson } from '@/api/person'
import type { PersonItem } from '@/api/types'
import Modal from '@/web/components/Modal.vue'

const props = defineProps<{ person: PersonItem | null }>()
const emit = defineEmits<{ close: []; saved: [person: PersonItem] }>()

const saving = ref(false)
const error = ref('')
const duplicate = ref(false)
const suggestions = ref<PersonItem[]>([])
let suggestTimer: ReturnType<typeof setTimeout> | undefined
const form = reactive({
  name: props.person?.name ?? '',
  remark: props.person?.remark ?? '',
})

function onNameInput(): void {
  if (suggestTimer) clearTimeout(suggestTimer)
  const keyword = form.name.trim()
  if (!keyword || props.person) {
    suggestions.value = []
    return
  }
  suggestTimer = setTimeout(() => {
    fetchPersons({ keyword, pageSize: 8 })
      .then((page) => {
        suggestions.value = page.items.filter((item) => item.id !== props.person?.id)
      })
      .catch(() => {
        suggestions.value = []
      })
  }, 200)
}

function applySuggestion(person: PersonItem): void {
  form.name = person.name
  form.remark = person.remark
  suggestions.value = []
  error.value = `已有亲友「${person.displayName}」。若是同一人请取消；若是不同人，请把姓名写具体，例如「${person.name}.龙凤」。`
  duplicate.value = true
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
    const saved = props.person ? await updatePerson(props.person.id, params) : await createPerson(params)
    emit('saved', saved)
  } catch (err) {
    duplicate.value = err instanceof ApiError && err.custom?.reason === 'duplicate_person'
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

onBeforeUnmount(() => {
  if (suggestTimer) clearTimeout(suggestTimer)
})
</script>

<template>
  <div class="web-mask" @click="emit('close')" />
  <Modal :title="person ? '编辑亲友' : '新建亲友'" @close="emit('close')">
    <div v-if="error" class="web-alert" :class="duplicate ? 'web-alert--warn' : 'web-alert--err'">{{ error }}</div>
    <div class="web-field-row">
      <div class="web-field person-name">
        <label for="person-name">姓名</label>
        <input
          id="person-name"
          v-model="form.name"
          class="web-input"
          maxlength="32"
          placeholder="怎么称呼"
          autocomplete="off"
          @input="onNameInput"
        />
        <div v-if="suggestions.length" class="web-card person-suggest">
          <button
            v-for="item in suggestions"
            :key="item.id"
            type="button"
            class="person-suggest__item"
            @click="applySuggestion(item)"
          >
            {{ item.displayName }}
            <small class="web-muted">往来 {{ item.recordCount }} 笔</small>
          </button>
        </div>
      </div>
      <div class="web-field">
        <label for="person-remark">亲友备注</label>
        <input id="person-remark" v-model="form.remark" class="web-input" maxlength="32" placeholder="选填，如 表叔、联络方式" />
      </div>
    </div>
    <span class="web-field__hint">姓名全局唯一。同名不同人请写具体，如「刘强.龙凤」；备注只作补充，不参与去重。</span>
    <template #footer>
      <button class="web-btn" type="button" @click="emit('close')">取消</button>
      <button class="web-btn web-btn--primary" type="button" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存' }}
      </button>
    </template>
  </Modal>
</template>

<style lang="scss" scoped>
.person-name {
  position: relative;
}

.person-suggest {
  position: absolute;
  z-index: 2;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  max-height: 220px;
  overflow: auto;
  padding: var(--sp-1);
}

.person-suggest__item {
  display: flex;
  width: 100%;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-2) var(--sp-3);
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  font: inherit;
  color: inherit;

  &:hover {
    background: var(--surface-muted);
  }
}
</style>
