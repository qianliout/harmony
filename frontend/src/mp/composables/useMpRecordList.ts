import { computed, reactive, ref, watch } from 'vue'

import { deleteRecord, fetchRecords, fetchRecordSummary, type RecordFilter } from '@/api/record'
import type { Direction, RecordItem, RecordSummary } from '@/api/types'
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

/** 总账、礼簿详情、亲友详情共用：筛选驱动列表与合计，支持上拉加载更多。 */
export function useMpRecordList(fixed: () => RecordFilter = () => ({})) {
  const ui = useMpUiStore()
  const filter = reactive<MpRecordFilterState>(emptyFilter())
  const page = ref(1)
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

  const hasMore = computed(() => items.value.length < total.value)
  const hasFilters = computed(() =>
    Boolean(filter.bookId || filter.direction || filter.from || filter.to || filter.keyword.trim()),
  )

  async function reload(): Promise<void> {
    const current = ++seq
    loading.value = true
    error.value = ''
    page.value = 1
    try {
      const [list, sum] = await Promise.all([
        fetchRecords({ ...query.value, page: 1, pageSize: PAGE_SIZE }),
        fetchRecordSummary(query.value),
      ])
      if (current !== seq) return
      items.value = list.items
      total.value = list.total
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
    if (!hasMore.value || loading.value || loadingMore.value) return
    const current = seq
    loadingMore.value = true
    try {
      const next = page.value + 1
      const list = await fetchRecords({ ...query.value, page: next, pageSize: PAGE_SIZE })
      if (current !== seq) return
      items.value = items.value.concat(list.items)
      total.value = list.total
      page.value = next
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

  watch(
    () => ({ ...filter, ...fixed() }),
    () => void reload(),
    { deep: true },
  )
  watch(
    () => ui.revision,
    () => void reload(),
  )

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
