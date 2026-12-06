<script setup lang="ts">
import { computed } from 'vue'

import Money from '@/components/Money.vue'
import type { RecordSummary } from '@/api/types'

const props = withDefaults(
  defineProps<{ summary: RecordSummary; showDiff?: boolean }>(),
  { showDiff: false },
)

const diffCent = computed(() => props.summary.inCent - props.summary.outCent)
</script>

<template>
  <view class="strip card">
    <view class="strip__item">
      <text class="strip__label">总收</text>
      <Money :cent="summary.inCent" direction="in" size="s" />
    </view>
    <view class="strip__item">
      <text class="strip__label">总送</text>
      <Money :cent="summary.outCent" direction="out" size="s" />
    </view>
    <view v-if="showDiff" class="strip__item">
      <text class="strip__label">差额</text>
      <Money :cent="diffCent" size="s" />
    </view>
    <view class="strip__item">
      <text class="strip__label">笔数</text>
      <text class="strip__count">{{ summary.count }}</text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.strip {
  display: flex;
  padding: var(--sp-3) var(--sp-2);
  margin-bottom: var(--sp-3);
}

.strip__item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.strip__label {
  font-size: 12px;
  color: var(--c-ink-3);
}

.strip__count {
  font-family: $font-num;
  font-size: 14px;
  font-weight: 600;
  color: var(--c-ink-1);
}
</style>
