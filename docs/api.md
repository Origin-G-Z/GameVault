# GameVault HTTP 接口与 MySQL 后端

仓库内的 Express 5 服务位于 `server/`，使用 `mysql2` 连接本机 MySQL 8。在线站点由 [`server/app.js`](../server/app.js) 提供同源 `/api`，并托管 `npm run build` 生成的 `dist/`。游戏目录、31 篇评测、注册用户、会话、收藏和最近浏览都保存在 MySQL 的 `gamevault` 数据库中；`src/data/` 仅作为导入种子与离线构建的数据源。

## 本地启动

复制 `.env.example` 为 `.env`（该文件已被 Git 忽略），填写本机 MySQL 的数据库名、账号和密码。MySQL 服务需要先创建空数据库并授权，例如：

```sql
CREATE DATABASE gamevault CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'gamevault_app'@'localhost' IDENTIFIED BY '换成你的本地密码';
CREATE USER 'gamevault_app'@'127.0.0.1' IDENTIFIED BY '换成你的本地密码';
GRANT ALL PRIVILEGES ON gamevault.* TO 'gamevault_app'@'localhost';
GRANT ALL PRIVILEGES ON gamevault.* TO 'gamevault_app'@'127.0.0.1';
```

```sh
npm ci
npm run db:setup     # 建表，并把 src/data 中的 31 款游戏与评测写入 MySQL（可重复执行）
npm start            # 先 npm run build，再启动 http://127.0.0.1:3000
```

开发时分别在两个终端运行 `npm run dev:server` 和 `npm run dev`。Vite 把 `/api` 代理到 `.env` 的 `API_PROXY_TARGET`（默认 `http://127.0.0.1:3000`）。生产环境可反向代理 Express，或直接由 Express 托管 `dist/`。`npm run build:offline` 仍会生成不依赖服务器的单用户离线浏览包，但离线包不包含账号服务，登录后的「游玩足迹」只存在于在线站点。

主要环境变量见 [`.env.example`](../.env.example)：

```dotenv
PORT=3000
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=gamevault_app
MYSQL_PASSWORD=……
MYSQL_DATABASE=gamevault
SESSION_TTL_DAYS=30
COOKIE_SECURE=false
# MySQL 8 默认启用 TLS；若本机没有开启 TLS 可改成 false。
# MYSQL_SSL=false
# Steam Web API：站点级 Key，只在服务端使用。
STEAM_API_KEY=……
```

## 本机数据位置

- 数据库实例：本机 `MySQL80` 服务，`127.0.0.1:3306`；数据库名 `gamevault`，应用连接账号 `gamevault_app`。
- 表文件：由 MySQL 的 `datadir` 管理，本机为 `C:\ProgramData\MySQL\MySQL Server 8.0\Data\gamevault\`（可在 SQL 中执行 `SELECT @@datadir;` 查看）。Windows 上这个目录默认只允许管理员/MySQL 服务读取，请通过 SQL 或 Workbench 访问，不要直接改 `.ibd` 文件。
- 连接密码：只在仓库根目录被 Git 忽略的 `.env` 中，未进入 Git、前端代码或 `dist/`。
- 已入库数据：31 款游戏、31 篇评测、5 个平台、37 个类型，以及按用户隔离的会话、收藏和最近浏览。用户账号和绑定邮箱 / SteamID 在完成注册后产生。
- Steam 同步结果按用户缓存在 `user_steam_games` 与 `user_steam_sync` 两张表；重新同步不会影响账号、收藏或游戏目录。
- 备份：用 `mysqldump -u gamevault_app -p --single-transaction gamevault > gamevault.sql`，或使用 MySQL Workbench 的导出功能。

## 数据表

[`server/db/schema.sql`](../server/db/schema.sql) 定义以下表：

| 表 | 内容 |
| --- | --- |
| `games` | 游戏基础目录：标题、简介、封面、评分、时长、收录顺序、默认收藏标记 |
| `platforms`、`game_platforms` | 平台字典及游戏和平台的关联（含标签顺序） |
| `genres`、`game_genres` | 类型字典及游戏和类型的关联（含标签顺序） |
| `reviews` | 每款游戏的 `tagline`、`tags` 与结构化正文 `blocks`（JSON） |
| `users` | 用户名、邮箱、SteamID64、显示名称和 `scrypt` 密码哈希；用户名、邮箱、SteamID 均为唯一索引 |
| `sessions` | 会话令牌的 SHA-256 摘要、所属用户与过期时间 |
| `user_favorites` | `(user_id, game_id)` 联合主键的收藏记录 |
| `user_recent` | 每个用户最近浏览的游戏与时间，读取时按时间倒序取 5 条 |
| `user_steam_games` | 每个用户最近一次成功同步的 Steam 游戏：`app_id`、名称、总时长分钟、近两周分钟、图标 URL |
| `user_steam_sync` | 每个用户的 Steam 同步摘要：绑定的 SteamID、游戏数、总分钟数与最近同步时间 |

`npm run db:setup` 会执行建表语句并按 `games.id` 幂等更新目录、关联表与评测，不会清空用户、收藏和最近浏览。它还会为旧版 `users` 表补上 `email`、`steam_id` 两列及唯一索引（对历史账号写入 `legacy-<id>@local.invalid` 与 `legacy-<id>` 占位值，以保证旧账号仍可登录）。外键 `ON DELETE CASCADE` 保证删除用户或游戏时清理相关记录。

## 路由

所有路径以 `/api` 为前缀，成功响应为 `application/json`；写请求成功返回 `204 No Content` 时没有响应体。

| 方法 | 路径 | 成功结果 |
| --- | --- | --- |
| GET | `/health` | 200，`{ "ok": true, "database": "connected" }` |
| GET | `/games` | 200，按收录顺序返回游戏数组，无分页 |
| GET | `/games/:id/review` | 200，返回一篇评测 |
| POST | `/auth/register` | 201，创建账号并登录，返回当前用户资料 |
| POST | `/auth/login` | 200，登录并返回当前用户资料 |
| POST | `/auth/logout` | 204，删除当前会话并清除 Cookie（未登录也可调用） |
| GET | `/me` | 200，返回当前会话的用户、收藏和最近浏览；访客返回 401 |
| PUT | `/me/favorites/:id` | 加入收藏，重复操作仍成功 |
| DELETE | `/me/favorites/:id` | 取消收藏，已经移除也成功 |
| POST | `/me/recent/:id` | 将一款游戏移动到最近浏览首位 |
| GET | `/me/steam` | 200，当前用户的 Steam 同步摘要与已缓存游戏列表（未同步时 `synced: false`） |
| POST | `/me/steam/sync` | 200，用当前账号绑定的 SteamID 请求 Steam Web API，写入缓存并返回最新库 |

所有写请求（`POST` / `PUT` / `DELETE`）都要带 `X-Requested-With: GameVault`。`/auth/login` 和 `/auth/register` 请求体为 JSON，响应会设置 `gv_session` HttpOnly Cookie；浏览器端的 `fetch` 需要 `credentials: 'include'`。客户端每个请求的超时为 12 秒。

错误统一返回 `{ "error": "可读的中文说明" }`，例如：

- 400：请求体缺失或格式错误。
- 401：未登录、用户名或密码不正确。
- 403：写请求缺少 `X-Requested-With`。
- 404：游戏或评测不存在。
- 409：注册时用户名已被占用，或邮箱 / SteamID 已绑定其他账号（`{ "error": "这个邮箱已绑定其他账号" }` 等具体说明）。
- 422：Steam 游戏详情未公开 / 无游戏可读取（`code: "STEAM_PRIVATE"`）。
- 502 / 503：Steam API Key 被拒绝、Steam 网络失败或未配置 `STEAM_API_KEY`；具体原因见 `error`。

## 登入 API

```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "alice",
  "email": "alice@example.com",
  "steamId": "76561198012345678",
  "password": "at-least-8-chars",
  "displayName": "爱丽丝"
}
```

- 用户名会转为小写，只允许 2–24 位字母、数字、下划线或中文；`displayName` 可省略，最多 32 个字符。
- `email` 必填，统一转小写并校验格式；`steamId` 必填，统一转换为 SteamID64 后保存。支持 17 位 SteamID64、`https://steamcommunity.com/profiles/<SteamID64>` 个人资料链接以及 `STEAM_0:0:账号ID` / `[U:1:账号ID]` 写法。
- 用户名、`email`、`steam_id` 在 MySQL 中各自有唯一索引，服务端也会在写入前检查冲突。一个邮箱或 SteamID 只能绑定一个账号；重复注册返回 409 并指出是哪一项已被占用。
- 密码 8–128 位，使用带随机盐的 `scrypt` 哈希保存，数据库里没有明文密码。
- 注册成功直接建立会话并返回个人资料，因此不需要再调用一次登录。

```http
POST /api/auth/login
Content-Type: application/json

{ "username": "alice", "password": "at-least-8-chars" }
```

登录成功返回 `200`、设置新的会话 Cookie 并销毁请求带来的旧会话。新账号的收藏与最近浏览为空；旧账号恢复数据库中的记录。

```json
{
  "user": {
    "id": 1,
    "username": "alice",
    "displayName": "爱丽丝",
    "email": "alice@example.com",
    "steamId": "76561198012345678"
  },
  "favorites": ["cs2", "titanfall2"],
  "recent": ["titanfall2", "cs2"]
}
```

`GET /api/me` 使用相同结构并只返回当前会话自己的邮箱与 SteamID。访客收到 401，前端把它当作未登录状态：可以阅读公开内容，但不会显示首页的「游玩足迹」，收藏、最近浏览也不可用；点击收藏会打开登录界面。

## Steam 游戏库同步

需在 `.env` 配置站点级 `STEAM_API_KEY`（[申请地址](https://steamcommunity.com/dev/apikey)）。所有注册用户共用这一个 Key；它不会下发给浏览器，也不会进入 `VITE_*` 或 `dist/`。服务端会调用 Steam 官方接口：

```text
GET https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/
  ?key=<STEAM_API_KEY>&steamid=<用户绑定的 SteamID64>
  &include_appinfo=1&include_played_free_games=1&format=json
```

`POST /api/me/steam/sync` 成功后返回（`GET /api/me/steam` 同结构，来自本地 MySQL 缓存）：

```json
{
  "steamId": "76561198012345678",
  "synced": true,
  "syncedAt": "2026-12-20T03:18:50.613Z",
  "gameCount": 128,
  "totalMinutes": 45678,
  "games": [
    {
      "appId": 730,
      "name": "Counter-Strike 2",
      "playtimeForeverMinutes": 12345,
      "playtimeTwoWeeksMinutes": 0,
      "iconUrl": "https://media.steampowered.com/steamcommunity/public/images/apps/730/….jpg"
    }
  ]
}
```

- `playtimeForeverMinutes` 来自 Steam 的 `playtime_forever`（分钟）；`playtimeTwoWeeksMinutes` 来自 `playtime_2weeks`，可能为 0 或缺失。游戏按总时长降序返回。
- 只有 Steam 隐私设置里的「游戏详情」公开时才能读到列表；私密资料下 Steam 会返回空的 `{"response":{}}`，本站转为 422 并保留用户上一次成功同步的数据，不会清空缓存。
- 这是**只读、按需缓存**：打开 Steam 游戏库弹窗时读取 MySQL；首次无缓存时自动同步一次，之后由「重新同步 Steam」按钮触发。同步只读公开游戏列表，不改动账号、收藏或全局游戏目录。需要 Steam OpenID 才能验证 SteamID 确实属于登录用户；当前的手动绑定只做唯一性约束。
- 网络请求由服务端完成，设置了超时与一次重试；不要把 API Key 放在 URL 中交给前端、不要提交 `.env`。生产环境可设置 `STEAM_API_BASE` 指向代理，`STEAM_TIMEOUT_MS` 调整超时。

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

- `id` 和非空 `title` 必填，匹配 `^[\w-]+$`。当前 31 个 ID 与 `reviews.game_id` 一一对应。
- 封面支持站内 `./image/文件名`、以单个斜杠开头的站点路径及 HTTP(S) URL。无有效地址时使用站标。
- `platforms`、`genres` 为字符串数组，顺序由 `game_platforms.position` / `game_genres.position` 决定。评分 0–10，时长为非负小时数。看板、筛选和推荐直接从目录计算。
- 接口模式收藏以 `GET /me` 为准，不使用内置数据的 `isFavorite`。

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

`id` 与 URL 中的游戏相符。按阅读顺序返回非空 `blocks` 数组，客户端将文本渲染为 Vue 文本节点。更多示例见 [`src/data/reviews/cs2.js`](../src/data/reviews/cs2.js)。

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

## 会话、安全与前端适配

- 会话令牌是随机的 32 字节 base64url 字符串，只放在名为 `gv_session` 的 `HttpOnly`、`SameSite=Lax` Cookie 中；数据库只保存其 SHA-256 摘要与过期时间（`SESSION_TTL_DAYS`，默认 30 天）。生产 HTTPS 部署请设置 `COOKIE_SECURE=true`。
- 写接口要求自定义请求头 `X-Requested-With: GameVault`，跨站表单无法设置它；这能与 `SameSite` Cookie 一起缓解 CSRF。个人记录路径不接受用户 ID，归属完全由当前会话决定；所有 SQL 使用参数绑定。
- 前端 [`src/services/api.js`](../src/services/api.js) 提供 `listGames`、`loadReview`、`readProfile`、`setFavorite`、`recordVisit`，以及 `login`、`register`、`logout`。`GET /me` 的 401 会转成访客模式 `null`，其他错误会显示原因并允许重新载入。
- 在线 Web 构建的数据源固定为 `/api`（可用 `VITE_API_BASE_URL` 改前缀）；`npm run build:offline` 的内置数据构建才使用本地数据。正常构建的产物不包含内置游戏目录和评测，只从 MySQL 读取。
- 用户访问详情页时调用 `POST /me/recent/:id`，写入 `user_recent`；`GET /me` 返回该用户最近 5 条。收藏是乐观更新、按游戏 ID 排队写入；失败会回滚已确认的状态并提示原因。同源标签页通过 `BroadcastChannel` 刷新个人记录，登录或退出后也会刷新。
- 登录失败信息来自服务端 `{ error }`，`api.js` 会保留该说明（如“用户名或密码不正确”）而不是只显示通用状态码。

## 原有 AI 接口

[`src/services/completions.js`](../src/services/completions.js) 独立调用用户在设置中选择的模型服务。请求为 `POST {模型接口地址}/chat/completions`，携带 `Authorization: Bearer <用户填写的 Key>`。支持模型、消息列表、可选推理与工具参数，读取 `choices[0].message.content`。该 Key 不会附加到游戏库接口。未配置时直接使用站内资料检索。
