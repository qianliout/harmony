# AGENTS.md — harmony

## 项目

人情往来账本。产品形态为微信小程序：微信云开发按家庭共享账本。不做 AI/识别，不部署独立后端。

- 前端：`frontend/`，uni-app（Vue 3 + TypeScript + Vite）；产出微信小程序；Node 由 pnpm 按 `devEngines.runtime` 自动下载。
- 数据：微信云开发；云函数与说明在 `frontend/src/cloudfunctions/`；集合含 family、family_member、person、book、record。
- 需求：`docs/project/需求.md`，是业务规则的唯一依据。
- 文档：`docs/`，索引见 `docs/README.md`。

## 开发规则

1. 不允许空目录或 stub 占位；建了目录就必须有真实内容，宁可先不建。
1. 前端使用 `<script setup lang="ts">` 与 Composition API；页面在 `src/pages.json` 声明，主包只放 tab 页，其余页面放分包；接口调用放 `src/api/<领域>.ts`，经 `mp/cloud.ts` 调云函数。不做 AI/识别。
1. 页面按手机画布设计；视觉遵循「朱砂礼簿」主题，颜色、字号、间距只引用 `frontend/src/styles/tokens.scss` 中的 token。
1. 改动至少保证 `pnpm build`（类型检查 + 微信小程序构建）通过。
