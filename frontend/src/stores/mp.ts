import { defineStore } from 'pinia'
import { ref } from 'vue'

/** 小程序写操作后递增，列表与详情据此刷新。 */
export const useMpUiStore = defineStore('mpUi', () => {
  const revision = ref(0)

  function markChanged(): void {
    revision.value += 1
  }

  return { revision, markChanged }
})
