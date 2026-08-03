# 雌小鬼转换器 ♡

一个部署在 Cloudflare 上的 AI 语气改写工具：用户在 Pages 前端输入文字，Worker 校验请求并调用 DeepSeek 官方 API，再把结果返回给网页或其他 API 客户端。

## 架构

```text
浏览器 / API 客户端
        │ POST /v1/translate
        ▼
Cloudflare Worker ── Bearer secret ──▶ DeepSeek Chat Completions
        ▲
        │ fetch + CORS
Cloudflare Pages
```

- Pages：纯静态 `index.html`，由 GitHub `main` 分支自动构建。
- Worker：TypeScript API，固定构造 DeepSeek 请求，不允许客户端透传模型、系统提示词或上游地址。
- 模型：默认使用当前官方模型 `deepseek-v4-flash`，并关闭 thinking 以降低这类短文本改写的延迟。
- Secret：`DEEPSEEK_API_KEY` 只保存在 Worker 的 Variables and Secrets 中，不进入 Git、Pages 或构建环境变量。
- 防护：请求体与字段校验、4,000 字符限制、上游超时、CORS、结构化错误和 Cloudflare 原生 Rate Limiting。

仓库中的旧 `app.py` 是历史 Streamlit 版本，不参与 Cloudflare 构建或部署。

## API

生产接口：

```text
POST https://zako-zako-translator.mcgeelee.workers.dev/v1/translate
```

请求体：

```json
{
  "text": "你这里写错了，重新改一下吧。",
  "address": "杂鱼前辈",
  "style": "甜蜜嘲讽",
  "intensity": 2
}
```

只有 `text` 必填。其他字段默认分别为 `杂鱼前辈`、`甜蜜嘲讽` 和 `2`。

成功响应：

```json
{
  "result": "改写后的文本",
  "model": "deepseek-v4-flash",
  "finishReason": "stop",
  "usage": {
    "promptTokens": 120,
    "completionTokens": 30,
    "totalTokens": 150
  }
}
```

错误响应始终使用稳定的 JSON 结构，并附带可用于日志查询的 `requestId`：

```json
{
  "error": {
    "code": "INVALID_TEXT",
    "message": "text 必须是字符串。",
    "requestId": "..."
  }
}
```

其他端点：

- `GET /`：服务和端点信息。
- `GET /health`：服务状态、当前模型，以及 DeepSeek secret 是否已配置。
- `OPTIONS /v1/translate`：Pages 跨域预检。

调用示例：

```bash
curl --request POST \
  'https://zako-zako-translator.mcgeelee.workers.dev/v1/translate' \
  --header 'Content-Type: application/json' \
  --data '{"text":"这个任务明天之前记得完成。","style":"温柔怜悯","intensity":1}'
```

## 本地开发

需要 Node.js 22 或更新版本。

```bash
npm ci
cp .dev.vars.example .dev.vars
```

把本地 DeepSeek key 写入 `.dev.vars` 后启动 Worker：

```bash
npm run dev:worker
```

前端默认调用生产 Worker。需要联调本地 Worker 时，将 `index.html` 顶部的 `api-url` 临时改为 `http://localhost:8787/v1/translate`，完成后不要提交这个本地地址。

验证全部代码：

```bash
npm run check
```

单独更新 Cloudflare 生成类型：

```bash
npm run types
```

Wrangler 会从本地 `.dev.vars` 推断 `DEEPSEEK_API_KEY` 的绑定类型；生成文件 `worker-configuration.d.ts` 已纳入版本控制。

## GitHub → Cloudflare 自动部署

Pages 和 Worker 都连接同一个 GitHub 仓库 `McGeeLee/zako_zako_translator`，生产分支为 `main`。Cloudflare 直接拉取提交，不使用本地 Direct Upload。

### Pages 构建设置

| 设置 | 值 |
| --- | --- |
| Root directory | `/` |
| Build command | `npm run build:pages` |
| Build output directory | `dist` |
| Production branch | `main` |

### Worker 构建设置

| 设置 | 值 |
| --- | --- |
| Worker name | `zako-zako-translator` |
| Root directory | `/` |
| Build command | `npm run check` |
| Deploy command | `npx wrangler deploy --minify` |
| Production branch | `main` |

首次配置 Git 集成前，需要在 Cloudflare 授权共享的 **Cloudflare Workers & Pages** GitHub App，并允许它访问本仓库。之后推送到 `main` 会分别触发 Pages 和 Worker 构建。

## 配置 DeepSeek secret

首次 Worker 部署后，在 Cloudflare 的 Worker 设置中添加加密 Secret：

```text
Name:  DEEPSEEK_API_KEY
Value: 你的 DeepSeek API key
```

也可以在已登录 Wrangler 的环境中执行：

```bash
npx wrangler secret put DEEPSEEK_API_KEY
```

不要把 key 放进 `wrangler.jsonc` 的 `vars`、Pages 环境变量、Workers Builds 环境变量、`.dev.vars.example` 或任何提交。

## 安全说明

当前 API 明确作为公开接口使用，所以 `ALLOWED_ORIGINS` 默认为 `*`。CORS 只控制浏览器读取响应，不是身份验证，也不能阻止脚本直接请求。Worker 目前按来源地址在每个 Cloudflare location 限制为每分钟 20 次；若公开推广或产生明显费用，应继续加入 Turnstile、程序化客户端 Bearer token 和账户级配额。

这是朋友之间的玩梗工具。请尊重对方感受和边界，不要把轻度可爱嘲讽变成骚扰或伤害。
