# 微信云开发（小程序）

小程序业务跑在云函数 `harmony` 与云数据库上，不依赖自建服务器。

## 开通

1. 微信开发者工具打开本项目（仓库根或 `frontend`，需能看到 `cloudfunctions`）。
1. 顶部「云开发」开通环境，记下环境 ID。
1. 在 `frontend/.env.development` / `.env.production` 填写：

```bash
VITE_MP_CLOUD_ENV=你的环境ID
```

1. 云开发控制台创建集合：
   - `family`
   - `family_member`
   - `person`
   - `book`
   - `record`
1. 每个集合的权限选「仅管理端可读写」（所有读写经云函数；不要对客户端开放读写）。
1. 右键 `cloudfunctions/harmony` → 上传并部署：云端安装依赖。
1. 重新编译小程序：`pnpm dev:mp-weixin` 或 `pnpm build:mp-weixin`。

## 集合字段（要点）

- `family`：name、inviteCode、adminOpenid、createdAt、updatedAt
- `family_member`：familyId、openid、role（admin|member）、nickname、joinedAt
- `person` / `book` / `record`：均含 familyId；业务字段与前端类型对齐

## 体验版给家人

1. 开发者工具上传代码。
1. 公众平台把家人加为体验者。
1. 选为体验版后扫码使用。
