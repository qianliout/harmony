import uni from '@dcloudio/vite-plugin-uni'
import fs from 'fs-extra'
import path from 'path'
import { defineConfig, loadEnv } from 'vite'

// H5 开发服务器把 /api 代理到本机后端（REST 前缀 /api/v1），目标地址可用 VITE_PROXY_TARGET 覆盖。
// 小程序云开发：见 src/mp/cloud.ts 与 cloudfunctions/。
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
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

  return {
    plugins,
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: env.VITE_PROXY_TARGET || 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
        '/uploads': {
          target: env.VITE_PROXY_TARGET || 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
      },
    },
  }
})
