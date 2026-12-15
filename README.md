# OpenClaw GoofToken 插件

> **实验性支持（Experimental）**：已在 OpenClaw `2026.12.11` 上完成本地 mock 实机验证（加载、设备登录、auth profile、Gateway、额度、模型目录与搜索）；能力可能随 OpenClaw 版本变化。

为 OpenClaw（固定校验版本 `2026.12.11`）提供原生 GoofToken 能力：账号设备码登录、API Key 自动签发（provision）、额度快照、实时模型目录、默认模型配置、`gt-search` 网页搜索，以及 `openclaw gooftoken` 管理命令。

**不包含远控（remote control）功能。**

## 要求

- OpenClaw `>= 2026.12.11`（插件 API 仍为 experimental，请固定版本并回归测试）
- Node.js `>= 22`
- 可访问 GoofToken OIDC issuer（默认 `https://www.gooftoken.cloud`）和网关（默认 `https://code.gooftoken.cloud`）

## 构建、安装与启用

```bash
# 发布后推荐直接安装 npm 包
openclaw plugins install @gooftoken/openclaw-gooftoken-plugin
openclaw plugins enable gooftoken

# 本地开发：在仓库根目录构建，并把不含 node_modules 的干净目录复制到插件目录外再 link
node packages/openclaw-gooftoken-plugin/scripts/build.mjs
rsync -a --delete --exclude node_modules --exclude .git \
  packages/openclaw-gooftoken-plugin/ /tmp/openclaw-gooftoken-plugin-build/
openclaw plugins install --link /tmp/openclaw-gooftoken-plugin-build --force
openclaw plugins enable gooftoken
```

- npm 包名为 `@gooftoken/openclaw-gooftoken-plugin`，公开仓为 `https://github.com/sparkjokerben/openclaw-gooftoken-plugin`。本地 link 需指向无 `node_modules` 的干净构建目录，避免宿主对 pnpm symlink 的安全扫描拦截。
- 产物入口为 `dist/index.js`，清单为包根 `openclaw.plugin.json`（`id: "gooftoken"`）。
- 若配置了 `plugins.allow`，需包含 `gooftoken`；`plugins.deny` 会阻止加载。
- 插件配置位于 `plugins.entries.gooftoken.{enabled,config}`。

## 设备码登录与 API Key

```bash
openclaw models auth login --provider gooftoken --method device
# 或在 onboarding / configure 中选择「GoofToken 账号（设备码登录）」
```

流程：申请 RFC 8628 设备码 → 终端/Control UI 展示授权地址与确认码（并尝试打开浏览器）→ 轮询 token → 自动调用 provision 获取 AI API Key → 返回 `gooftoken:default` 的 `api_key` auth profile、`configPatch`（`models.providers.gooftoken`、默认模型、网页搜索）和 `defaultModel`。默认 OIDC `client_id` 为 `openclaw-gooftoken-plugin`（provision 使用同名 AI API Key），可用 `GOOFTOKEN_CLIENT_ID` 覆盖。

- 取消：`Ctrl+C` 或宿主中止信号会取消轮询并清除挂起的设备码。
- 重试：设备码申请与 provision 由共享核心重试；轮询对 `authorization_pending` / `slow_down` 按 RFC 8628 处理，对瞬时网络错误最多重试 8 次；`access_denied` / `expired_token` 映射为 `device_code_denied` / `device_code_expired`。
- `credentialOnly` 登录只保存凭据与 provider 连接配置，不写默认模型与网页搜索选择；若 provision 成功但模型目录暂时不可用，仍保存 profile 并提示稍后运行 `openclaw gooftoken setup`。
- API Key 只通过 auth profile 交给 OpenClaw（声明 `secretStorage`，由宿主托管），不写入 `openclaw.json`，不打印到日志或命令输出。插件自身状态（登录 grant、pending login、账号/额度缓存、所选模型）保存在 `~/.gooftoken/openclaw-gooftoken-plugin/state.json`（0600，可用 `GOOFTOKEN_STATE` 或 `config.statePath` 覆盖）。

## 模型目录与默认模型

- 运行时 `catalog.run` 使用主机解析出的 auth profile Key（回退 `GOOFTOKEN_API_KEY`、插件状态）请求 `<gateway>/v1/models`，映射为 OpenClaw 模型行；模型目录 hook 同时设置 `catalog.liveModelDiscovery: true`，清单声明 `modelCatalog.discovery: { "gooftoken": "refreshable" }`。`registerModelCatalogProvider` 的 `liveCatalog` 为模型选择器提供 `text` 行。
- `setup` 会保留用户已配置的 `agents.defaults.model.fallbacks`；如已有非 GoofToken 的 primary 或搜索 provider，`openclaw gooftoken setup` 仍会切换它们，并写入 `~/.gooftoken/openclaw-gooftoken-plugin/openclaw-setup-backup.json`，可用 `openclaw gooftoken teardown` 恢复（只恢复仍由本插件设置的值）。
- 登录返回的 `configPatch` 写入 `models.providers.gooftoken`（`baseUrl: https://<gateway>/v1`、`api: "openai-completions"`、`apiKey: "gooftoken:default"` auth profile 绑定、模型行）、`agents.defaults.model.primary`、`tools.web.search.provider`（默认开启）。
- 配置样例（`~/.openclaw/openclaw.json`，JSON5）：

```json5
{
  agents: { defaults: { model: { primary: "gooftoken/deepseek-v4-pro-standard", fallbacks: [] } } },
  models: {
    mode: "merge",
    providers: {
      gooftoken: {
        baseUrl: "https://code.gooftoken.cloud/v1",
        api: "openai-completions",
        apiKey: "gooftoken:default",
        models: [{ id: "deepseek-v4-pro-standard", name: "DeepSeek V4 Pro Standard" }]
      }
    }
  },
  tools: { web: { search: { provider: "gooftoken" } } },
  plugins: { entries: { gooftoken: { enabled: true, config: {} } } }
}
```

模型可在模型选择器/`agents.defaults.model.primary` 中选择，或运行 `openclaw gooftoken setup --models id1,id2 --default id` 写回配置。

## 额度（`/usage`）

Provider 实现 `resolveUsageAuth` 与 `fetchUsageSnapshot`，并在清单声明 `contracts.usageProviders: ["gooftoken"]`。OpenClaw 会自动纳入 `/usage`、`openclaw status --usage` 与 Control UI。

- 认证优先使用主机 auth-profile 候选（`resolveApiKeyCandidatesFromConfigAndStore`），其次 `GOOFTOKEN_API_KEY`，再次插件状态；`requiredAuthProfileId` 场景不做全局凭据替换。
- 映射 `GET /v1/usage`：`windows` 为每周/每月已用百分比（含 `resetAt`）；`billing` 包含可用余额、Key 额度、今日/累计消费（单位 `CNY`）；`plan` 取档位名；`summary` 为紧凑额度行。
- 读取失败、Key 无效或取消时返回带 `error` 的额度快照，不抛异常、不泄露 Key；尊重 `ctx.signal` 与 `ctx.timeoutMs`。

## 网页搜索

```json5
{ tools: { web: { search: { provider: "gooftoken" } } } }
```

- 外部搜索 provider 必须显式选择（`tools.web.search.provider: "gooftoken"`）。
- 调用网关非流式 `/v1/messages`，模型 `gt-search`，工具 `web_search_20250305`；返回 `title` / `url` / `snippet` / `pageAge` / `siteName`，附带 `externalContent` 不可信内容标记。
- 注册信息：`id: "gooftoken"`、`authProviderId: "gooftoken"`、`envVars: ["GOOFTOKEN_API_KEY"]`、`credentialPath: "plugins.entries.gooftoken.config.webSearch.apiKey"`。
- 搜索 Key 解析顺序：`plugins.entries.gooftoken.config.webSearch.apiKey`（支持 `${ENV}` 占位）→ `GOOFTOKEN_API_KEY` → 登录后的插件状态；缺失时提示先执行设备登录。注意：单独填写的 `webSearch.apiKey` 由 OpenClaw 按配置存盘，建议留空并复用账号凭据。`maxResults` 1–10（默认 5），`timeoutSeconds` 1–120（默认 30），支持工具参数 `count` 与调用方取消/`assertCurrent`。

## CLI

```bash
openclaw gooftoken status [--json]
openclaw gooftoken usage [--json] [--force]
openclaw gooftoken models [--json] [--force] [--selected-only]
openclaw gooftoken search <query...> [--limit 5] [--json]
openclaw gooftoken setup [--models id1,id2] [--default id] [--search true|false] [--json]
```

`setup` 通过 `api.runtime.config.mutateConfigFile({ afterWrite: { mode: "auto" }, mutate })` 深合并配置（对象合并、数组替换），不会把 API Key 写入配置。

## 插件配置项

| 字段 | 说明 |
| --- | --- |
| `issuerUrl` | OIDC issuer 覆盖；仅允许 https，loopback 可用 http |
| `gatewayUrl` | GoofToken 网关覆盖；仅允许 https，loopback 可用 http |
| `statePath` | 覆盖插件状态文件路径 |
| `search` | `setup`/登录时是否选择 GoofToken 为网页搜索 provider（默认 `true`） |
| `webSearch.apiKey` | 搜索专用 Key；不填则复用账号 Key |
| `webSearch.maxResults` | 默认结果数 1–10（默认 5） |
| `webSearch.timeoutSeconds` | 搜索超时 1–120 秒（默认 30） |

环境变量：`GOOFTOKEN_API_KEY`、`GOOFTOKEN_ISSUER`、`GOOFTOKEN_GATEWAY`、`GOOFTOKEN_CLIENT_ID`、`GOOFTOKEN_STATE`。

## 限制与版本说明

- 实验性支持（Experimental）：仅针对 OpenClaw `2026.12.11` 校验过的插件 API，已在真实宿主完成加载、设备登录、auth profile、Gateway、额度、模型目录与搜索的本地 mock 验证；真实生产网关端到端未执行，可能随 OpenClaw 版本变化。`models.providers.gooftoken.apiKey` 绑定 `gooftoken:default` auth profile，请勿改成未注入的 `${GOOFTOKEN_API_KEY}` 占位符。
- `catalog.liveModelDiscovery` 在该版本 SDK 的 `ProviderPluginCatalog` 类型声明中缺失（运行时仅 `provider-entry` 辅助函数识别）；本插件同时在自己的 `catalog.run` 内直接请求 `/v1/models`，并声明清单 `modelCatalog.discovery: "refreshable"`。
- 设备登录只维护一个 `gooftoken:default` profile；多账号切换需使用 OpenClaw 自身 auth profile 机制。
- Provider 未发出 API Key 时服务端 provision 不可用（HTTP 404）会登录失败并提示服务端未启用一键配置。
- 搜索依赖网关 `gt-search` 与 `web_search_20250305` 支持；非流式请求，仅返回网页结果块。
- 本包不注册 `registerTool`、gateway method、HTTP route，也不含任何远控/中继功能。

## 开发与验证

```bash
cd packages/openclaw-gooftoken-plugin
tsc --noEmit --pretty false       # 需可解析 typescript
vitest run                        # 31 个 mock 测试，不依赖 OpenClaw 运行时
eslint .
node scripts/build.mjs            # 生成 dist/index.js（external: openclaw/plugin-sdk/*）
```
