.PHONY: release-mp dev-mp

# 构建微信小程序产物（含复制 cloudfunctions）。
release-mp:
	cd frontend && pnpm install && pnpm build

dev-mp:
	cd frontend && pnpm install && pnpm dev:mp-weixin
