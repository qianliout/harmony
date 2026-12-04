# 人情往来账本

把多本纸质人情礼簿数字化成一份电子总账：能记、能查、能改。后端 Go + Gin + GORM，数据库默认 SQLite，可配置切换 MySQL（均为纯 Go 驱动）；前端 uni-app（Vue 3 + TypeScript），识别走阿里云百炼通义千问视觉模型（默认 qwen3-vl-plus）。

需求见 [docs/project/需求.md](docs/project/需求.md)，实施方案见 [docs/project/方案.md](docs/project/方案.md)。

## 已实现

- 礼簿：新建、编辑、删除（有记录时阻止），按名称、种类查询；种类预置人情礼、火炮、其他，可自定义。
- 亲友：姓名全局唯一（同名不同人写成「刘强.龙凤」这类）；备注仅补充；按姓名、备注、拼音首字母查找；新建时输入姓名给出候选提示；有记录时阻止删除。
- 记录：收挂礼簿、送记事情；记一笔时可按姓名匹配已有亲友，找不到自动新建；同一礼簿收礼不能重复同一亲友。
- 总账：所有礼簿合并，按礼簿、方向、日期、关键词筛选，顶部显示总收、总送、笔数；礼簿详情只看本簿收礼，亲友详情看全部收送。
- 识别（仅 H5）：上传礼簿照片 → 后台识别 → 四列核对表（确认、姓名、金额、备注）→ 选礼簿和方向后批量写入；写入前校验本批与礼簿内重名。
- 本机单用户，无登录；所有数据归属 `owner_id = 1`。

## 环境

- Go 1.25+，构建不需要 CGO。
- 默认 SQLite；可选 MySQL 8+。
- pnpm 12+；Node 由 pnpm 按 `frontend/package.json` 的 `devEngines.runtime` 自动下载。
- 本机默认：后端 `127.0.0.1:8080`，H5 开发 `http://localhost:5173`。

## 初始化与启动

本机一键部署（构建 H5 与二进制 → migrate → 后台启动 → 健康检查），完成后打开 http://127.0.0.1:8080：

```bash
./deploy/local.sh                   # 构建并启动；已在运行则先停止
./deploy/local.sh start --no-build  # 跳过构建，用现有二进制启动
./deploy/local.sh restart           # 不构建，直接重启
./deploy/local.sh stop | status | logs
```

pid 与日志在 `backend/data/harmony.pid`、`backend/data/harmony.log`。开发时分别启动后端与 H5：

```bash
make -C backend migrate          # 按配置驱动建表，可重复执行
make -C backend run              # 启动后端
cd frontend && pnpm install && pnpm dev:h5   # 启动 H5，/api 代理到 8080
```

改表结构时同时改 `backend/migrate/sqlite/schema.sql` 与 `backend/migrate/mysql/schema.sql`，再执行 migrate。SQLite 字段变化大时可备份后删除 `backend/data/harmony.db*` 重建。

## 配置

`backend/configs/config-local.yaml` 里用 `database.driver` 切换后端：

```yaml
database:
  driver: "sqlite"          # 或 "mysql"
  path: "data/harmony.db"   # sqlite
  host: "127.0.0.1"         # mysql
  port: 3306
  user: "root"
  password: ""
  name: "harmony"
```

识别的 API Key 只放环境变量：

```bash
export DASHSCOPE_API_KEY=sk-...   # 或 HARMONY_RECOGNIZE_API_KEY / ALI_BAILIAN_API_KEY
```

也可用 `HARMONY_DATABASE_DRIVER` 等环境变量覆盖数据库配置。

## 交付

```bash
make release                      # 本机单二进制，内置 H5
./backend/bin/harmony -config backend/configs/config-local.yaml
./backend/bin/harmony backup -config backend/configs/config-local.yaml   # 仅 sqlite：VACUUM INTO
# mysql 备份见 deploy/backup.sh（mysqldump）
```

## 验证

```bash
cd backend && CGO_ENABLED=0 go build ./... && go vet ./... && go test ./test -count=1
# 可选：HARMONY_DATABASE_DRIVER=mysql HARMONY_DATABASE_PASSWORD=root go test ./test -count=1
cd frontend && pnpm build         # vue-tsc + H5 + 小程序
```

`backend/test` 默认临时 SQLite 文件；可切 MySQL 测试库。覆盖礼簿、亲友（姓名唯一）、记录（收送规则、礼簿内同人禁止）、识别批量写入。

## 目录

```text
backend/
├── cmd/harmony/          服务入口与 migrate/backup 子命令
├── component/<领域>/      api / service / store 三层：person、book、record、recognize、health
├── infra/                 consts、logger、response、rdb、middleware、model、utils
├── migrate/sqlite/        SQLite 全量建表快照
├── migrate/mysql/         MySQL 全量建表快照
├── configs/               本机配置
├── test/                  service 集成测试
└── web/                   H5 构建产物嵌入目录
frontend/src/
├── pages/web/ sub-web/    H5 页面：总账、礼簿、亲友、识别
├── web/                   H5 外壳、视图、抽屉、组件
├── api/                   请求封装与按领域接口
├── components/            通用展示组件
├── stores/ styles/ utils/
deploy/                    本机一键部署 local.sh；服务器用的 systemd、Caddy、备份与发布脚本
```

## API 约定

- 前缀 `/api/v1`；传输层恒为 HTTP 200，业务状态在 `code`：400 参数错误、404 不存在、409 冲突（`custom.reason` 为 `duplicate_person`、`duplicate_book_person`、`person_ambiguous`、`has_reference`、`state_conflict`）。
- 不使用路径参数：GET/DELETE 参数走 query，POST 走 JSON body，PUT 的 `id` 走 query、其余走 body。
- 金额以“分”为单位、字段以 `Cent` 结尾；日期 `YYYY-MM-DD`；时间戳 `int64` 毫秒；JSON 字段小驼峰。
- 列表响应带 `totalItems`、`itemsPerPage`、`startIndex`，分页参数 `page`、`pageSize`。
