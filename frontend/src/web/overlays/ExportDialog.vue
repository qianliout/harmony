<script setup lang="ts">
// 总账导出：可选礼簿、亲友、方向；不选即导出全部往来为 CSV。
import { onMounted, reactive, ref } from 'vue'

import { fetchBooks } from '@/api/book'
import { fetchPersons } from '@/api/person'
import { downloadRecordsCSV } from '@/api/record'
import type { BookItem, Direction, PersonItem } from '@/api/types'
import { useWebUiStore } from '@/stores/web'
import Modal from '@/web/components/Modal.vue'
import Segmented from '@/web/components/Segmented.vue'

const emit = defineEmits<{ close: [] }>()

const ui = useWebUiStore()
const exporting = ref(false)
const error = ref('')
const books = ref<BookItem[]>([])
const persons = ref<PersonItem[]>([])
const form = reactive({
  bookId: 0,
  personId: 0,
  direction: '' as Direction | '',
})

const directionOptions = [
  { value: '', label: '全部' },
  { value: 'in', label: '收' },
  { value: 'out', label: '送' },
]

async function exportCSV(): Promise<void> {
  exporting.value = true
  error.value = ''
  try {
    await downloadRecordsCSV({
      bookId: form.bookId || undefined,
      personId: form.personId || undefined,
      direction: form.direction || undefined,
    })
    ui.toast('已开始下载')
    emit('close')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '导出失败'
  } finally {
    exporting.value = false
  }
}

onMounted(() => {
  fetchBooks({ pageSize: 100 })
    .then((page) => {
      books.value = page.items
    })
    .catch(() => {
      books.value = []
    })
  fetchPersons({ pageSize: 100 })
    .then((page) => {
      persons.value = page.items
    })
    .catch(() => {
      persons.value = []
    })
})
</script>

<template>
  <div class="web-mask" @click="emit('close')" />
  <Modal title="导出往来" @close="emit('close')">
    <div v-if="error" class="web-alert web-alert--err">{{ error }}</div>
    <p class="web-muted export-hint">不选筛选项即导出全部往来。金额单位为元，含日期与备注等完整字段。</p>
    <div class="web-field">
      <label for="export-book">礼簿</label>
      <select id="export-book" v-model.number="form.bookId" class="web-select">
        <option :value="0">全部礼簿</option>
        <option v-for="book in books" :key="book.id" :value="book.id">{{ book.name }}</option>
      </select>
    </div>
    <div class="web-field">
      <label for="export-person">亲友</label>
      <select id="export-person" v-model.number="form.personId" class="web-select">
        <option :value="0">全部亲友</option>
        <option v-for="person in persons" :key="person.id" :value="person.id">{{ person.displayName }}</option>
      </select>
    </div>
    <div class="web-field">
      <label>方向</label>
      <Segmented v-model="form.direction" :options="directionOptions" variant="dir" />
    </div>
    <template #footer>
      <button class="web-btn" type="button" @click="emit('close')">取消</button>
      <button class="web-btn web-btn--primary" type="button" :disabled="exporting" @click="exportCSV">
        {{ exporting ? '导出中…' : '导出 CSV' }}
      </button>
    </template>
  </Modal>
</template>

<style lang="scss" scoped>
.export-hint {
  margin: 0 0 var(--sp-4);
  line-height: 1.5;
}

.web-field + .web-field {
  margin-top: var(--sp-4);
}
</style>
