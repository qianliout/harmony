# 人情往来账本

把多本纸质人情礼簿数字化成一份电子总账：能记、能查、能改。产品为微信小程序，数据存微信云开发，按家庭共享。

需求见 [docs/project/需求.md](docs/project/需求.md)，实施方案见 [docs/project/方案.md](docs/project/方案.md)。

## 已实现

- 礼簿：新建、编辑、删除（有记录时阻止），按名称、种类查询；种类预置人情礼、火炮、其他，可自定义。
- 亲友：家庭内姓名唯一；备注仅补充；按姓名查找；有记录时阻止删除。
- 记录：收挂礼簿、送记事情；记一笔时可按姓名匹配已有亲友，找不到自动新建；同一礼簿收礼不能重复同一亲友。
- 总账：按礼簿、方向、日期、关键词筛选，顶部显示总收、总送、笔数。
- 家庭：创建/加入/切换；管理员可换码、踢人、解散；成员共享账本。
- 不做 AI/识别；无自建服务器。

## 环境

- pnpm 12+；Node 由 pnpm 按 `frontend/package.json` 的 `devEngines.runtime` 自动下载。
- 微信开发者工具 + 已开通的云开发环境。

## 小程序（云开发）

见 [frontend/src/cloudfunctions/README.md](frontend/src/cloudfunctions/README.md)。

```bash
cd frontend
# 填写 VITE_MP_CLOUD_ENV 后
pnpm install
pnpm build
# 微信开发者工具导入 dist/build/mp-weixin，上传云函数 harmony
```

或根目录：`make release-mp`。

## 验证

```bash
cd frontend && pnpm build
```

## 目录

```text
frontend/src/
├── pages/ family ledger person book   小程序 tab
├── sub-*                              分包详情与表单
├── cloudfunctions/harmony             云函数
├── api/ mp/                           云函数调用
docs/                                  需求与方案
```
