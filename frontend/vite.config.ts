import uni from '@dcloudio/vite-plugin-uni'
import fs from 'fs-extra'
import path from 'path'
import { defineConfig } from 'vite'

// 小程序云开发：见 src/mp/cloud.ts 与 cloudfunctions/。
export default defineConfig(() => {
  const plugins = [uni()]

  if (process.env.UNI_PLATFORM === 'mp-weixin') {
    plugins.push({
      name: 'copy-cloudfunctions',
      buildStart() {
        const from = path.join(process.env.UNI_INPUT_DIR || path.join(__dirname, 'src'), 'cloudfunctions')
        const to = path.join(process.env.UNI_OUTPUT_DIR || '', 'cloudfunctions')
        if (fs.existsSync(from) && process.env.UNI_OUTPUT_DIR) {
          fs.copySync(from, to)
        }
      },
    })
  }

  return { plugins }
})
