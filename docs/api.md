# GameVault 前端接口契约

本仓库在 [api.js](../src/services/api.js) 实现 HTTP 客户端，供后续服务端和数据库接入。当前没有随仓库运行的账号服务或数据库。下列示例以同一域名下的 `/api` 为前缀。

## 切换数据源

开发时在项目根目录创建未纳入版本控制的 `.env.local`，然后启动或重启 `npm run dev`。

```dotenv
VITE_API_BASE_URL=/api
API_PROXY_TARGET=http://127.0.0.1:8080
```

这时浏览器请求 `/api/games`，Vite 开发服务器将其转发到 `http://127.0.0.1:8080/api/games`。代理保留 `/api` 前缀。生产构建读取构建时的 `VITE_API_BASE_URL`，可使用根路径或完整 URL。部署时由 Web 服务器负责转发。

留空 `VITE_API_BASE_URL` 使用内置数据。离线构建始终使用内置数据。两种模式独立保存个人记录，接口模式不会向服务器发送浏览器中的旧收藏。

## 路由

| 方法 | 路径 | 成功结果 |
| --- | --- | --- |
| GET | `/games` | 200，按收录顺序返回游戏数组，无分页 |
| GET | `/games/:id/review` | 200，返回一篇评测 |
| GET | `/me` | 200，返回当前会话的收藏和最近浏览。访客返回 401 |
| PUT | `/me/favorites/:id` | 加入收藏，重复操作仍成功 |
| DELETE | `/me/favorites/:id` | 取消收藏，已经移除也成功 |
| POST | `/me/recent/:id` | 将一款游戏移动到最近浏览首位 |

GET 成功返回 `application/json`，直接返回下文的数据结构，无须包裹 `data`。写请求无请求体，携带 `X-Requested-With: GameVault`，成功可返回 `204 No Content`。客户端会忽略成功写请求的响应体。每个请求的超时为 12 秒。

## 游戏目录

```json
[
  {
    "id": "cs2",
    "title": "反恐精英2",
    "en": "Counter-Strike 2",
    "desc": "战术竞技射击游戏",
    "cover": "./image/CS2.jpg",
    "platforms": ["PC"],
    "genres": ["射击", "电竞", "硬核"],
    "rating": 9.4,
    "hours": 1027
  }
]
```

- `id` 和非空 `title` 必填。推荐使用稳定、唯一、区分大小写的字符串 ID，匹配 `^[A-Za-z0-9_-]+$`。数据库数值 ID 会被转为字符串，应避免使用超出 JavaScript 精确整数范围的 JSON 数值。
- 封面支持站内 `./image/文件名`、以单个斜杠开头的站点路径及 HTTP(S) URL。无有效地址时使用站标。
- `platforms` 和 `genres` 为字符串数组。评分采用 0 到 10 分，时长为非负小时数。看板、筛选和推荐直接从目录计算。若希望每位用户看到自己的评分与时长，请在服务端查询时合并当前用户的记录。
- 允许返回空数组。内置数据的 `isFavorite` 仅用于本地初始化，接口模式收藏以 `GET /me` 为准。

## 评测正文

```json
{
  "id": "cs2",
  "title": "反恐精英2",
  "en": "Counter-Strike 2",
  "tagline": "一款战术竞技射击游戏。",
  "tags": ["硬核竞技", "5v5 战术射击"],
  "blocks": [
    { "type": "h2", "id": "overview", "text": "基础信息" },
    { "type": "table", "headers": ["项目", "内容"], "rows": [["平台", "PC"]] },
    { "type": "p", "text": "支持 **加粗** 和 *斜体*。" }
  ]
}
```

`id` 必须与 URL 中的游戏相符。按阅读顺序返回非空 `blocks` 数组，客户端将文本渲染为 Vue 文本节点。更多示例见 [内置评测](../src/data/reviews/cs2.js)。

| 类型 | 内容字段 |
| --- | --- |
| `h2`、`h3` | `text`，可选章节锚点 `id` |
| `p`、`quote` | `text` |
| `ul`、`ol` | `items` 字符串数组 |
| `table` | `headers` 字符串数组和 `rows` 二维数组 |
| `callout` | `title`、`text`，可用 `tone: "accent"` 高亮 |
| `image` | `src`、`alt`、`caption`，推荐 HTTP(S) URL 或相对详情页的 `../image/文件名` |
| `links` | `title`、`note`、`items`。每项含 `name`、`url`，可附 `desc` 和 `tag`。只允许 HTTP(S) 链接 |
| `hr` | 无其他字段 |

## 用户会话与数据隔离

`GET /me` 返回当前用户的记录。新用户返回两个空数组。最近浏览按时间由新到旧排列，前端去重后最多展示五条，收藏和浏览记录都只显示本次目录中的 ID。

```json
{
  "favorites": ["cs2", "titanfall2"],
  "recent": ["titanfall2", "cs2"]
}
```

- 前端使用 `credentials: 'include'` 随请求携带会话 Cookie。身份由后端从会话解析，个人记录路径不接受用户 ID。服务端需在每次读写时校验身份、记录归属和游戏访问权限。
- 建议将游戏、评测、用户、收藏和最近浏览分表保存。收藏和最近浏览使用 `(user_id, game_id)` 联合唯一约束。最近浏览重复写入时更新访问时间。查询使用参数绑定并按当前会话限制用户范围。
- 生产环境建议同源 HTTPS，使用合适的 `HttpOnly`、`Secure`、`SameSite` Cookie 属性。对写请求校验来源和自定义请求头，并按后端方案启用 CSRF 防护。如果服务端要求额外的 CSRF 令牌，可在 `api.js` 的 `send` 中统一附加。
- 如需跨域，后端应明确允许前端的实际来源和凭据，并处理包含 `X-Requested-With` 的预检请求。用户响应请设置私有、禁止缓存的策略。
- 不要在前端代码、构建变量或 Git 仓库中存放数据库连接串和站点密钥。

## 异常与一致性

仅 `GET /me` 的 401 进入访客模式。此时可以查看公开内容，点击收藏会提示登录，浏览评测不会写入个人记录。其他初始化错误会显示重新载入按钮。服务端请直接返回 HTTP 错误状态，避免将 API 请求重定向到登录页。

收藏按钮先更新界面，再按游戏 ID 排队写入。失败会恢复最后一次确认的状态并提示用户。访问记录在评测加载成功后提交。接口模式下，同源标签页通过 `BroadcastChannel` 通知更新，只发送变化信号。页面恢复可见时也会重读个人记录。

## 原有 AI 接口

[completions.js](../src/services/completions.js) 独立调用用户在设置中选择的模型服务。请求为 `POST {模型接口地址}/chat/completions`，携带 `Authorization: Bearer <用户填写的 Key>`。支持模型、消息列表、可选推理与工具参数，读取 `choices[0].message.content`。该 Key 不会附加到游戏库接口。未配置时直接使用站内资料检索。
