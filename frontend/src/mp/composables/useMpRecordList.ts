import { computed, reactive, ref, watch } from 'vue'

import { deleteRecord, fetchRecords, fetchRecordSummary, fetchRelatedRecords, type RecordFilter } from '@/api/record'
import type { Direction, PageCursor, RecordItem, RecordSummary } from '@/api/types'
import { confirm, toast } from '@/mp/nav'
import { useMpUiStore } from '@/stores/mp'

const PAGE_SIZE = 20

export interface MpRecordFilterState {
  bookId: string | number
  direction: string
  from: string
  to: string
  keyword: string
}

function emptyFilter(): MpRecordFilterState {
  return { bookId: '', direction: '', from: '', to: '', keyword: '' }
}

/** 总账按页读取，详情页一次读取相关往来。 */
export function useMpRecordList(fixed: () => RecordFilter = () => ({}), mode: 'paged' | 'all' = 'paged') {
  const ui = useMpUiStore()
  const filter = reactive<MpRecordFilterState>(emptyFilter())
  const cursor = ref<PageCursor | null>(null)
  const items = ref<RecordItem[]>([])
  const total = ref(0)
  const summary = ref<RecordSummary>({ count: 0, inCent: 0, outCent: 0 })
  const loading = ref(false)
  const loadingMore = ref(false)
  const error = ref('')
  let seq = 0

  const query = computed<RecordFilter>(() => ({
    bookId: filter.bookId || undefined,
    direction: (filter.direction as Direction) || undefined,
    from: filter.from || undefined,
    to: filter.to || undefined,
    keyword: filter.keyword.trim() || undefined,
    ...fixed(),
  }))

  const hasMore = computed(() => cursor.value !== null)
  const hasFilters = computed(() =>
    Boolean(filter.bookId || filter.direction || filter.from || filter.to || filter.keyword.trim()),
  )

  async function reload(): Promise<void> {
    const current = ++seq
    loading.value = true
    loadingMore.value = false
    error.value = ''
    cursor.value = null
    const filterSnapshot = query.value
    try {
      const [list, sum] = await Promise.all([
        mode === 'all'
          ? fetchRelatedRecords(filterSnapshot)
          : fetchRecords({ ...filterSnapshot, pageSize: PAGE_SIZE }),
        fetchRecordSummary(filterSnapshot),
      ])
      if (current !== seq) return
      items.value = list.items
      total.value = list.total
      cursor.value = list.nextCursor
      summary.value = sum
    } catch (err) {
      if (current === seq) {
        items.value = []
        total.value = 0
        error.value = err instanceof Error ? err.message : '加载失败'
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
      const list = await fetchRecords({ ...query.value, cursor: next, pageSize: PAGE_SIZE })
      if (current !== seq) return
      items.value = items.value.concat(list.items)
      total.value = list.total
      cursor.value = list.nextCursor
    } catch (err) {
      if (current === seq) toast(err instanceof Error ? err.message : '加载失败')
    } finally {
      if (current === seq) loadingMore.value = false
    }
  }

  function reset(): void {
    Object.assign(filter, emptyFilter())
  }

  async function remove(record: RecordItem): Promise<boolean> {
    const ok = await confirm(`删除 ${record.personDisplayName} 的这条记录？此操作不能撤销。`)
    if (!ok) return false
    try {
      await deleteRecord(record.id)
      toast('已删除', 'success')
      ui.markChanged()
      return true
    } catch (err) {
      toast(err instanceof Error ? err.message : '删除失败')
      return false
    }
  }

  watch(filter, () => void reload())

  return {
    filter,
    items,
    total,
    summary,
    loading,
    loadingMore,
    error,
    hasMore,
    hasFilters,
    reload,
    loadMore,
    reset,
    remove,
  }
}
