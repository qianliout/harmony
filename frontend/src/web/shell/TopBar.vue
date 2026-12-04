<script setup lang="ts">
import WebIcon from '@/web/components/WebIcon.vue'

defineProps<{ title: string; crumbs?: string }>()
</script>

<template>
  <header class="web-top">
    <div class="web-crumbs">
      <template v-if="crumbs">
        <span class="web-crumbs__link">{{ crumbs }}</span>
        <WebIcon name="right" :size="14" />
      </template>
      <b class="web-crumbs__title">{{ title }}</b>
    </div>
  </header>
</template>
