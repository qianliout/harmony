# AGENTS.md — harmony

## 项目

人情往来账本。本机 Web 与微信小程序分轨：Web 走本地 Go API；小程序走微信云开发，按家庭共享；两端数据暂不打通。不做 AI/识别。

- 后端：`backend/`，入口 `backend/cmd/harmony/main.go`，配置在 `backend/component/config`，本机配置 `backend/configs/config-local.yaml`；仅服务本机 Web。
- 前端：`frontend/`，uni-app（Vue 3 + TypeScript + Vite）+ wot-design-uni；同一套代码产出 H5 与微信小程序；Node 由 pnpm 按 `devEngines.runtime` 自动下载。
- 本机 Web 数据：默认 SQLite（`database.driver: sqlite`，文件 `backend/data/harmony.db`）；可改配置切 MySQL。建表快照分别在 `backend/migrate/sqlite/` 与 `backend/migrate/mysql/`，均为纯 Go 驱动。
- 小程序数据：微信云开发；云函数与说明在 `frontend/src/cloudfunctions/`；集合含 family、family_member、person、book、record。
- 需求：`docs/project/需求.md`，是业务规则的唯一依据。
- 文档：`docs/`，索引见 `docs/README.md`。

## 开发规则

1. 不允许空目录或 stub 占位；建了目录就必须有真实内容，宁可先不建。
1. 后端 Go 改动先走 `go` skill，并按改动层加载 `go-api-layer`、`go-service-layer`、`go-query-dal`、`go-model-hierarchy`。
1. 后端分层固定：`api` 只做 HTTP 适配，`service` 只做业务编排，`store` 只做持久化，`infra/model` 管理字段生命周期；禁止跨层访问 DB、GORM 或 SQL。
1. 业务表落地时，建表 SQL 以全量快照维护在 `backend/migrate/sqlite/` 与 `backend/migrate/mysql/`（两套语义对齐），服务启动不自动迁移；改 schema 同时改两份快照，并用 `harmony migrate` 补齐。
1. API 前缀 `/api/v1`，传输层恒返回 HTTP 200，业务状态放 `code`；时间字段用 `int64` 毫秒，JSON 字段用小驼峰。
1. 前端使用 `<script setup lang="ts">` 与 Composition API；页面在 `src/pages.json` 声明，主包只放 tab 页，其余页面放分包；接口调用放 `src/api/<领域>.ts`；H5 经 `http.ts`，小程序经 `mp/cloud.ts` 调云函数；平台分支用运行时 `UNI_PLATFORM`（避免 vue-tsc 对 `#ifdef` 拆分文件的重复导出），页面与资源仍可用条件编译。不做 AI/识别。
1. 页面按手机画布设计（桌面浏览器中居中为 430px）；视觉遵循"朱砂礼簿"主题，颜色、字号、间距只引用 `frontend/src/styles/tokens.scss` 中的 token。
1. 后端改动至少保证 `CGO_ENABLED=0 go build ./...`、`go vet ./...`、`go test ./test` 通过；前端改动至少保证 `pnpm build`（类型检查 + H5 + 小程序构建）通过。
