<script setup lang="ts">
// 应用根组件：承载全局样式；页面由 pages.json 声明。
import { onLaunch, onPageNotFound } from '@dcloudio/uni-app'

import { initCloud } from '@/mp/cloud'

onLaunch(() => {
  try {
    initCloud()
  } catch {
    // 家庭页会再次提示配置云环境
  }
})

onPageNotFound(() => {
  uni.reLaunch({ url: '/pages/family/index' })
})
</script>

<style lang="scss">
@import './styles/tokens.scss';
@import './styles/base.scss';

page {
  min-height: 100%;
  background: var(--c-bg);
  color: var(--c-ink-1);
  font-family: $font-sans;
  font-size: 15px;
  line-height: 22px;
  -webkit-font-smoothing: antialiased;
}
</style>
