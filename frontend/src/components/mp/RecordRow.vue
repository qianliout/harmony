<script setup lang="ts">
import DirTag from '@/components/DirTag.vue'
import Money from '@/components/Money.vue'
import type { RecordItem } from '@/api/types'
import { formatDate } from '@/utils/date'

defineProps<{
  record: RecordItem
  /** person：显示礼簿/事情；book：显示亲友；ledger：显示亲友 + 礼簿/事情 */
  mode?: 'ledger' | 'person' | 'book'
}>()

defineEmits<{ click: [] }>()
</script>

<template>
  <view class="row card" @click="$emit('click')">
    <view class="row__main">
      <view class="row__top">
        <DirTag :direction="record.direction" />
        <text class="row__title">{{ record.personDisplayName }}</text>
        <Money :cent="record.amountCent" :direction="record.direction" size="m" />
      </view>
      <view class="row__meta">
        <text>{{ formatDate(record.occurredOn) }}</text>
        <text v-if="mode !== 'book' && record.direction === 'in' && record.bookName"> · {{ record.bookName }}</text>
        <text v-if="mode !== 'book' && record.direction === 'out' && record.matter"> · {{ record.matter }}</text>
        <text v-if="record.note"> · {{ record.note }}</text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.row {
  padding: var(--sp-3) var(--sp-4);
  margin-bottom: var(--sp-2);
}

.row__top {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}

.row__title {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--c-ink-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row__meta {
  margin-top: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--c-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
