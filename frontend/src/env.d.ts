/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}

interface ImportMetaEnv {
  readonly VITE_MP_API_BASE?: string
  readonly VITE_MP_CLOUD_ENV?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
