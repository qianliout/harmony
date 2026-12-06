# 人情往来账本

把多本纸质人情礼簿数字化成一份电子总账：能记、能查、能改。本机 Web 用 Go + SQLite；微信小程序用微信云开发（按家庭共享）。

需求见 [docs/project/需求.md](docs/project/需求.md)，实施方案见 [docs/project/方案.md](docs/project/方案.md)。

## 已实现

- 礼簿：新建、编辑、删除（有记录时阻止），按名称、种类查询；种类预置人情礼、火炮、其他，可自定义。
- 亲友：姓名唯一（Web 为全局，小程序为家庭内）；备注仅补充；按姓名查找；有记录时阻止删除。
- 记录：收挂礼簿、送记事情；记一笔时可按姓名匹配已有亲友，找不到自动新建；同一礼簿收礼不能重复同一亲友。
- 总账：按礼簿、方向、日期、关键词筛选，顶部显示总收、总送、笔数。
- 本机 Web：单用户，无登录；数据在本地 SQLite；可导出 CSV。
- 微信小程序：云开发；家庭创建/加入/切换；家庭内共享账本；不做 AI/识别。

## 环境

- Go 1.25+，构建不需要 CGO。
- 默认 SQLite；可选 MySQL 8+（仅本机 Web 后端）。
- pnpm 12+；Node 由 pnpm 按 `frontend/package.json` 的 `devEngines.runtime` 自动下载。
- 本机默认：后端 `127.0.0.1:8080`，H5 开发 `http://localhost:5173`。

## 本机 Web 启动

```bash
./deploy/local.sh                   # 构建并启动；已在运行则先停止
make -C backend migrate
make -C backend run
cd frontend && pnpm install && pnpm dev:h5
```

## 小程序（云开发）

见 [frontend/src/cloudfunctions/README.md](frontend/src/cloudfunctions/README.md)。

```bash
cd frontend
# 填写 VITE_MP_CLOUD_ENV 后
pnpm build:mp-weixin
# 微信开发者工具导入 dist/build/mp-weixin，上传云函数 harmony
```

## 配置

`backend/configs/config-local.yaml` 里用 `database.driver` 切换后端数据库（仅 Web）。

## 验证

```bash
cd backend && CGO_ENABLED=0 go build ./... && go vet ./... && go test ./test -count=1
cd frontend && pnpm build
```

## 目录

```text
backend/                   本机 Web API（person/book/record/health）
frontend/src/
├── pages/web sub-web      H5 页面
├── pages/* cloudfunctions 小程序页面与云函数
├── api/                   运行时分平台：H5→HTTP，MP→云函数
deploy/                    本机/服务器部署脚本（Web）
```
