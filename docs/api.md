# GameVault HTTP 接口与 MySQL 后端

仓库内的 Express 5 服务位于 `server/`，使用 `mysql2` 连接本机 MySQL 8。在线站点由 [`server/app.js`](../server/app.js) 提供同源 `/api`，并托管 `npm run build` 生成的 `dist/`。31 款游戏、2077 小时记录、31 篇评测、示例评分和默认收藏都归入同一个「示例账户」，未登录访客在游戏库、数据看板与详情页默认读取它；首页第三部分未登录时显示示例数据说明、01–03 三项提示与登录 / 注册表单，不显示「示例账户」大标题 / DEMO 标签和示例游玩足迹。完成 Steam 验证并同步后，登录用户使用自己的库存与时长。所有登录用户都可评分，页面显示所有用户评分的平均分；登录用户还可进入「全部游戏」目录浏览 31 款示例游戏，并在任意示例游戏或自己库存独有游戏的详情页评论、回复和点赞；页脚的「意见反馈」弹窗向所有访客和登录用户开放。所有内容都保存在 MySQL 的 `gamevault` 数据库中；`src/data/` 仅作为导入种子与离线构建的数据源。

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
npm run db:setup     # 建表 / 迁移、建立示例账户，并写入 src/data 的 31 款游戏与评测数据（可重复执行）
npm start            # 先 npm run build，再启动 http://127.0.0.1:3000
```

开发时分别在两个终端运行 `npm run dev:server` 和 `npm run dev`。Vite 把 `/api` 代理到 `.env` 的 `API_PROXY_TARGET`（默认 `http://127.0.0.1:3000`）。生产环境可反向代理 Express，或直接由 Express 托管 `dist/`。`npm run build:offline` 仍会生成不依赖服务器的单用户离线浏览包，但离线包不包含账号服务或 Steam 同步，仍显示内置示例目录。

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
- 表文件：由 MySQL 的 `datadir` 管理，本机已迁至 `E:\MySQLDate\gamevault\`（可在 SQL 中执行 `SELECT @@datadir;` 查看）。`my.ini` 的 `datadir` 已改为 `E:/MySQLDate`，服务的 `NT AUTHORITY\NETWORK SERVICE` 账号拥有该目录的完整权限。Windows 上这个目录默认只允许管理员/MySQL 服务读取，请通过 SQL 或 Workbench 访问，不要直接改 `.ibd` 文件。迁移时的旧数据目录备份为 `C:\ProgramData\MySQL\MySQL Server 8.0\Data.before-E-MySQLDate-20261220-132117\`，原 `my.ini` 备份为同目录下的 `my.ini.before-E-MySQLDate-20261220-132117.bak`；确认数据无误后可删除。
- 连接密码：只在仓库根目录被 Git 忽略的 `.env` 中，未进入 Git、前端代码或 `dist/`。
- 已入库数据：示例账户的 31 款游戏、31 篇评测、默认收藏、5 个平台、37 个类型，按用户隔离的会话、收藏和最近浏览，`user_ratings` 中的用户评分，`game_comments` / `game_comment_likes` 中的玩家评论与点赞，以及 `feedback` 中的意见反馈。用户账号和绑定邮箱 / SteamID 在完成注册后产生；登录且已验证 Steam 后，每次打开在线页面或手动重新同步时，Steam 库存按用户缓存在 `user_steam_games` 与 `user_steam_sync` 两张表，不会改动示例目录。
- 备份：用 `mysqldump -u gamevault_app -p --single-transaction gamevault > gamevault.sql`，或使用 MySQL Workbench 的导出功能。

## 数据表

[`server/db/schema.sql`](../server/db/schema.sql) 定义以下表：

| 表 | 内容 |
| --- | --- |
| `games` | 示例账户的 31 款游戏：标题、简介、封面、初始示例评分、时长、**近两周分钟数 `two_weeks_minutes`**、收录顺序、默认收藏标记；`steam_appid` 唯一（用于匹配 Steam 库存），`owner_user_id` 指向 `is_demo=1` 的示例账户。对外显示的评分由 `user_ratings` 聚合，不再直接读取 `games.rating` |
| `platforms`、`game_platforms` | 平台字典及游戏和平台的关联（含标签顺序） |
| `genres`、`game_genres` | 类型字典及游戏和类型的关联（含标签顺序） |
| `reviews` | 每款游戏的 `tagline`、`tags` 与结构化正文 `blocks`（JSON） |
| `users` | 登录名、邮箱、显示名称、密码哈希和唯一 Steam 绑定。新账号未验证时使用随机占位值，API 不暴露该值 |
| `account_profiles` | 个人签名、头像、场景、已确认邮箱与 Steam 身份，按用户隔离 |
| `account_challenges` | 邮箱、密码重置和 Steam 授权的临时令牌摘要、归属、用途与过期时间 |
| `sessions` | 会话令牌的 SHA-256 摘要、所属用户与过期时间 |
| `user_favorites` | `(user_id, game_id)` 联合主键的收藏记录；`game_id` 可以是示例游戏 id，或该用户 Steam 库存独有的 `steam-<AppID>` |
| `user_recent` | 每个用户最近浏览的游戏与时间，读取时按时间倒序取 5 条；同样支持 `steam-<AppID>` |
| `user_ratings` | 每个登录用户对每款 Steam AppID 的一票：`user_id`、`app_id`、`score`（0–10 分，0.5 步进）、时间戳；`(user_id, app_id)` 联合主键 |
| `game_comments` | 玩家评论：`app_id`（Steam AppID）、`user_id`、`parent_id`（自引用父评论）、`depth`（根为 0）、最长 500 字的 `content` 与 UTC `created_at`；`parent_id` 与 `user_id` 均 `ON DELETE CASCADE` |
| `game_comment_likes` | 评论 / 回复点赞：`(comment_id, user_id)` 联合主键；评论或用户删除时级联清理 |
| `feedback` | 意见反馈：`user_id`（可空，账号删除时置空）、`category`（`suggestion` / `bug` / `other`）、最长 1000 字的 `content`、可空 `contact_email`、`page_url`（≤500 字）、`mail_status`（`pending` / `sent` / `failed` / `skipped`）与 UTC `created_at` |
| `user_steam_games` | 每个用户最近一次成功同步的 Steam 游戏：`app_id`、名称、总时长分钟、近两周分钟、图标 URL |
| `user_steam_daily` | 按用户与同步日累计可观测的时长增量，单位分钟，服务启动时补建 |
| `user_steam_sync` | 每个用户的 Steam 同步摘要：绑定的 SteamID、游戏数、总分钟数与最近同步时间 |

`npm run db:setup` 会执行建表语句并按 `games.id` 幂等更新示例目录、关联表与评测，不会清空用户、收藏、最近浏览、评分、评论和反馈。迁移包括：为旧版 `users` 补上 `email` / `steam_id` 及唯一索引，新增 `users.is_demo`、`games.steam_appid`、`games.owner_user_id`、`games.two_weeks_minutes`、`user_ratings`、`game_comments`、`game_comment_likes`、`feedback`；确保唯一示例账户存在，并把 31 条 `games` 归到它名下；将种子中的 `isFavorite` 同步为示例账户的 `user_favorites`；把种子里的 31 个评分写为示例账户在 `user_ratings` 的 31 票（重跑只重置示例账户自己的票，不删除真实用户评分）；移除 `user_favorites` / `user_recent` 指向示例 `games` 的外键以允许记录 `steam-<AppID>`。`users`、`user_ratings`、`game_comments`、`game_comment_likes` 与 Steam 缓存表保留 `ON DELETE CASCADE`；`feedback.user_id` 使用 `ON DELETE SET NULL`。

## 路由

所有路径以 `/api` 为前缀，成功响应为 `application/json`；写请求成功返回 `204 No Content` 时没有响应体。

| 方法 | 路径 | 成功结果 |
| --- | --- | --- |
| GET | `/health` | 200，`{ "ok": true, "database": "connected" }` |
| GET | `/games` | 200，按当前会话返回游戏数组：访客是示例账户 31 款；登录用户是自己的 Steam 库存映射结果（按时长倒序）；未同步时为空数组。每项含 `rating`（所有用户平均）、`ratingCount`、`myRating` |
| GET | `/games/steam-catalog` | 200，公开 Steam 游戏目录，支持 `q`、`page`、`order`、`outside`、`minPlayers`、`topSellerMax`、`refresh`；每项带 `currentPlayers`、`topSellerRank` |
| GET | `/games?scope=all` | 200，返回站内 31 款示例游戏。登录用户每项带 `inLibrary: true/false`（是否在自己的 Steam 库存），自己库中的游戏使用自己的 Steam 时长，未拥有游戏使用示例资料与示例时长；访客返回 `inLibrary: false` |
| GET | `/games/:id/review` | 200，返回一篇评测；登录用户的 `steam-<AppID>` 没有示例简介时返回 `pending: true` 的占位正文 |
| GET | `/games/:id/comments` | 200，返回该 Steam AppID 的平铺评论树数据、点赞数与当前用户是否已赞；访客可读，登录用户可以评论任意示例游戏或自己库存独有的游戏 |
| POST | `/games/:id/comments` | 登录后发表评论或回复（`{ "content": "…", "parentId": null }`），201 返回新评论 `{ id, parentId, depth }` |
| DELETE | `/comments/:id` | 删除自己的评论并连带删除其下所有回复与点赞；200 返回 `{ deletedIds }`；不是作者时 403 |
| PUT | `/comments/:id/like` | 当前登录用户给评论 / 回复点赞，幂等；200 返回 `{ commentId, liked: true, likeCount }` |
| DELETE | `/comments/:id/like` | 取消当前用户的点赞；200 返回 `{ commentId, liked: false, likeCount }` |
| POST | `/feedback` | 访客或登录用户提交意见反馈（`{ category, content, contactEmail?, pageUrl? }`）；201 返回 `{ id, mailStatus }` |
| POST | `/auth/register` | 201，创建账号并登录，返回当前用户资料 |
| POST | `/auth/login` | 200，用注册邮箱 + 密码登录并返回当前用户资料；不接受用户名登录 |
| POST | `/auth/logout` | 204，删除当前会话并清除 Cookie（未登录也可调用） |
| GET | `/me` | 200，返回当前查看者资料、收藏、最近浏览与 Steam 同步状态；访客返回 `user: null, demo: true` 的示例账户档案 |
| PUT | `/me/favorites/:id` | 加入收藏，重复操作仍成功 |
| DELETE | `/me/favorites/:id` | 取消收藏，已经移除也成功 |
| POST | `/me/recent/:id` | 将一款游戏移动到最近浏览首位 |
| PUT | `/me/ratings/:id` | 当前用户给游戏打 0–10 分（0.5 步进），新增或修改自己的一票；200 返回最新平均分与人数 |
| DELETE | `/me/ratings/:id` | 清除当前用户对这款游戏的评分；200 返回最新平均分与人数 |
| GET | `/me/steam` | 200，当前用户的 Steam 同步摘要与已缓存游戏列表（未同步时 `synced: false`） |
| GET | `/me/steam/history` | 已验证用户最近 30 个自然日的时长增量，只返回发生过成功同步的日期 |
| POST | `/me/steam/sync` | 仅限已验证 Steam 的账号，更新并返回库存缓存 |
| PUT | `/me/profile` | 保存 `{ displayName, signature, scene, avatar }` 后返回新资料。名称最多 32 个字符，签名最多 96 个字符，头像接受空串、预设名或不超过 48,000 字符的 JPEG 数据地址 |
| GET | `/me/activity?kind=comments&offset=0` | 返回评分数、评论数、活动会话数、邮件服务状态与当前用户的 8 条记录。使用 `kind=ratings` 切到评分 |
| POST | `/me/steam/verify` | 返回 Steam 官方授权地址。必须在当前登录会话中发起 |
| GET | `/auth/steam/return` | Steam 回调，验证会话、一次性 state、响应签名字段与身份，向 Steam 回验。303 返回个人主页 |
| GET | `/me/steam/achievements/:id` | 按已验证用户和当前库存的数字 AppID 读取 Steam 成就 |
| POST | `/me/email` | 请求验证当前邮箱，发送成功返回 204 |
| POST | `/auth/forgot` | 提交 `{ email }`，已配置发信服务且格式有效时统一返回 204，仅对已验证的邮箱投递 |
| POST | `/auth/confirm` | `{ purpose, token, password? }`。验证邮箱使用 `email` 并要求登录对应账号，重置使用 `reset` 并提供新密码。成功返回 204 |
| PUT | `/me/password` | 提交 `{ currentPassword, password }`，改密成功返回 204。改密和重置会撤销全部会话及未使用的链接 |
| DELETE | `/me/sessions` | 退出其他设备，返回 `{ removed }`，保留当前会话 |

Steam 绑定使用 [Steam OpenID](https://partner.steamgames.com/doc/features/auth)。`SITE_URL` 必须与浏览器使用的站点源一致。服务端只向固定 Steam 端点提交 [OpenID 验证请求](https://openid.net/specs/openid-authentication-2_0.html#verification)。Steam 回调为授权协议指定的 GET，依赖一次性 state 和当前会话。

邮件需要配置 [SMTP](https://nodemailer.com/smtp) 与 `MAIL_FROM`，详见 [环境变量示例](../.env.example)。未配置时发送邮件返回 503。邮件链接把令牌放在 URL 片段中，前端读取后清除，用户确认时才提交。[密码找回](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)和验证链接各自保留最新一枚，15 分钟失效。登录和注册共享每 IP 每 10 分钟 20 次的限额，邮件每 IP 每 15 分钟 6 次，同账号同用途发信间隔 60 秒。IP 限额基于单进程内存。意见反馈通知使用同一 SMTP，收件邮箱为 `FEEDBACK_TO`（未设置时回退到 `MAIL_FROM`）；未配置时反馈仍会保存，`mail_status` 记为 `skipped`。

所有写请求（`POST` / `PUT` / `DELETE`）都要带 `X-Requested-With: GameVault`。`/auth/login` 和 `/auth/register` 请求体为 JSON，响应会设置 `gv_session` HttpOnly Cookie；浏览器端的 `fetch` 需要 `credentials: 'include'`。客户端普通请求超时 12 秒，Steam 同步请求超时 45 秒（覆盖服务端 15 秒超时 + 一次重试）。

错误统一返回 `{ "error": "可读的中文说明" }`，例如：

- 400：请求体缺失或格式错误，评分不是 0–10 之间、0.5 步进的数值，评论为空 / 超过 500 字 / 回复目标无效 / 回复层级超过 8 层。
- 401：未登录时调用个人写接口或 `/me/steam*`，或邮箱 / 密码不正确。
- 403：写请求缺少 `X-Requested-With`，或尝试删除别人的评论。
- 404：游戏、评测或评论不存在；收藏 / 浏览的 id 不在当前用户的库存中也会返回「找不到这款游戏」；评论目标不在当前用户可访问的游戏范围内也会返回 404。
- 429：登录 / 注册 / 邮件 / 意见反馈超过每 IP 限额，返回「操作过于频繁，请稍后再试」或「提交过于频繁，请稍后再试」。
- 409 表示用户名、邮箱已占用或资料已变化。Steam 验证冲突会重定向至个人主页并提示。
- 422：Steam 游戏详情未公开 / 无游戏可读取（`code: "STEAM_PRIVATE"`）。
- 502 / 503：Steam API Key 被拒绝、Steam 网络失败或未配置 `STEAM_API_KEY`；具体原因见 `error`。

## 登入 API

```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "alice",
  "email": "alice@example.com",
  "password": "at-least-8-chars",
  "displayName": "爱丽丝"
}
```

- 用户名会转为小写，只允许 2–24 位字母、数字、下划线或中文；`displayName` 可省略，最多 32 个字符。
- `email` 必填，统一转小写并校验格式。注册接口不接受客户端指定 Steam 身份。
- 用户名、邮箱及绑定后的 SteamID 分别唯一。新账号需前往个人主页单独验证 Steam 和邮箱。
- 密码 8–128 位，使用带随机盐的 `scrypt` 哈希保存，数据库里没有明文密码。
- 注册成功直接建立会话并返回个人资料，因此不需要再调用一次登录。
- 登录统一使用注册邮箱；用户名仅用于注册、@用户名与展示，不能作为登录标识。

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "alice@example.com", "password": "at-least-8-chars" }
```

登录只接受 `email` + `password`：邮箱会去首尾空白并转为小写后按 `users.email` 精确匹配，不接受 `username` 作为登录标识（只传用户名会返回 400「请输入有效的邮箱地址」，错误凭据返回 401「邮箱或密码不正确」）。登录成功返回 `200`、设置新的会话 Cookie 并销毁请求带来的旧会话。新账号的收藏与最近浏览为空，`steam.synced` 初始为 `false`（验证 Steam 后启用后台同步）；旧账号恢复数据库中的记录与已有 Steam 缓存。`demo` 为 `false`，表示下面返回的是真实账号资料。

```json
{
  "user": {
    "id": 1,
    "username": "alice",
    "displayName": "爱丽丝",
    "email": "alice@example.com",
    "steamId": "76561198012345678",
    "steamVerified": true,
    "emailVerified": true,
    "joinedAt": "2026-04-04T00:00:00.000Z",
    "avatar": "",
    "signature": "",
    "scene": "frontier"
  },
  "demo": false,
  "favorites": ["cs2", "titanfall2"],
  "recent": ["titanfall2", "cs2"],
  "steam": {
    "synced": true,
    "syncedAt": "2026-12-20T03:18:50.613Z",
    "gameCount": 2,
    "totalMinutes": 750
  }
}
```

`GET /api/me` 使用相同结构：登录用户只返回自己的邮箱、SteamID、收藏、最近浏览与 Steam 同步摘要。**访客不再收到 401**，而是得到 `200`：

```json
{
  "user": null,
  "demo": true,
  "favorites": ["cs2", "cities-skylines2", "…"],
  "recent": [],
  "steam": null
}
```

访客的收藏、最近浏览和游戏目录都来自示例账户，因此游戏库、数据看板、详情简介与评分面板默认展示示例数据并带「示例账户」标记；收藏、浏览、评分等写操作仍由 `requireUser` 拦截并返回 401，前端提示登录或打开登录框。**首页第三部分例外**：未登录时渲染 `HomeLoginPrompt`（标题「登录后查看游玩足迹」+ 示例数据说明 + 01–03 三项提示 + 登录 / 注册表单），不渲染 `JourneyMap`，也不显示「示例账户」大标题 / DEMO 标签；`GET /api/me` 与 `GET /api/games` 的访客返回不受影响。

## 示例账户与 Steam 数据

### 示例账户

- `users.is_demo = 1` 的记录是保留的「示例账户」（`username='__demo__'`，`display_name='示例账户'`，密码哈希不可验证，登录接口也排除 `is_demo=1`）。`__demo__` 用户名不允许注册。
- 原 `games` 的 31 条记录 `owner_user_id` 全部指向它；其 `games.steam_appid` 是 Steam 官方 AppID，例如严阵以待 `ready-or-not` 对应 `1144200`，反恐精英2 `cs2` 对应 `730`。`reviews` 通过 `game_id` 关联这些示例游戏。种子里的 `isFavorite` 同步为示例账户的 `user_favorites`（当前 10 条）。
- 访客调用 `GET /api/games` 时返回这 31 款示例游戏（按收录顺序）；调用 `GET /api/games/:id/review` 返回对应完整评测。即使原示例游戏的 `rating` / `hours` 被保留为示例账户自己的记录，访客也看到这组示例数据。
- `GET /api/me/steam` 仍要求登录；访客只能读示例数据，不能访问公开 Steam 同步接口。

### 登录用户的游戏库

登录用户调用 `GET /api/games` 读取 `user_steam_games` 缓存，按 `playtime_forever_minutes` 倒序返回；**不回退到示例目录**。服务端 `server/library.js` 把每一行与示例目录按 `steam_appid` 匹配：

| 情况 | `id` | 标题 / 简介 / 封面 / 类型 | 时长 |
| --- | --- | --- | --- |
| Steam AppID 命中示例 | 示例游戏 `id`（如 `ready-or-not`） | 沿用示例账户的中文名、英文名、简介、封面、平台与类型；`hasIntro: true` | `hours` = Steam 分钟 / 60 并保留 1 位小数；`twoWeeksMinutes` 来自 Steam 的 `playtime_2weeks` |
| 未命中示例（如 ELDEN RING） | `steam-<AppID>`（如 `steam-1245620`） | Steam 名称；`desc` 为「该游戏简介仍在更新，请稍后再来」；`cover` 使用 Steam 官方库封面 URL；`platforms: ["PC"]`、`genres: []`、`hasIntro: false`；尚无用户评分时 `rating: null` | 同上 |

无论是否命中示例，`rating`、`ratingCount`、`myRating` 都由 `user_ratings` 按同一个 `steam_appid` 聚合，规则见 [用户评分](#用户评分)；示例简介只提供标题、文字、封面与类型等资料。

登录用户看到的游戏字段示例（命中示例的严阵以待）：

```json
{
  "id": "ready-or-not",
  "steamAppId": 1144200,
  "title": "严阵以待",
  "en": "Ready or Not",
  "desc": "硬核拟真的SWAT特警战术射击游戏……",
  "cover": "./image/ready-or-not.jpg",
  "platforms": ["PC"],
  "genres": ["射击", "战术", "硬核"],
  "rating": 8.7,
  "ratingCount": 2,
  "myRating": 8.5,
  "hours": 10.2,
  "hasIntro": true,
  "twoWeeksMinutes": 40
}
```

未命中示例的 Steam 游戏会以 `steam-<AppID>` 出现在同一个游戏库数组里，`hours` 与 `twoWeeksMinutes` 全来自 Steam；尚无评分时前端卡片显示「—」、Steam 封面与占位简介。游戏库摘要、登录后的首页足迹、数据看板和时长排序都使用当前查看者的这份数组，因此登录后不会混入示例账户的 2077 小时或 31 款数量。登录用户收藏 / 浏览 `steam-<AppID>` 时，`PUT/DELETE /me/favorites/:id` 与 `POST /me/recent/:id` 会用 `user_steam_games` 校验归属；`user_favorites` / `user_recent` 不再外键到示例 `games`。

这里的 `rating` 已是所有用户评分平均分（保留一位小数，见下一节），不是示例目录的静态评分；`ratingCount` 是参与平均的评分份数（示例账户初始占 1 份），`myRating` 仅当前登录用户有值时返回其自己的 0–10 分，访客为 `null`。如果 Steam 独有游戏还没有任何评分，`rating` 为 `null`、`ratingCount: 0`。

### 简介缺失时的响应

`GET /api/games/steam-1245620/review`（已登录且拥有该 AppID，但示例账户没有对应简介）返回 200：

```json
{
  "id": "steam-1245620",
  "title": "ELDEN RING",
  "en": "ELDEN RING",
  "tagline": "该游戏简介仍在更新，请稍后再来",
  "tags": ["Steam 游戏"],
  "blocks": [
    { "type": "callout", "tone": "accent", "title": "游戏简介仍在更新", "text": "该游戏简介仍在更新，请稍后再来。" }
  ],
  "pending": true
}
```

未登录、或该 Steam AppID 不属于当前用户库存时，此路径仍返回 404。命中示例的 `ready-or-not` 等则返回原来的完整评测正文。

### Steam 官方拉取与同步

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
- **自动同步流程**　已登录且已验证 Steam 的用户每次加载在线页面时都会并行请求同步与 `GET /api/games`，其中 `playtimeMinutes` 保留每款游戏的准确分钟数。同一进程合并同账号、同一 Steam 绑定进行中的同步。按 AppID 比较后，在事务中重新核对绑定、更新变动项并移除已不在库存中的游戏。站内库存先显示，后台检测到变化后重新读取并更新页面。失败时保留上次库存。
- **同步摘要**　可选请求体 `{"summary":true}` 返回精简结果，例如 `{"changed":true,"gameCount":2,"totalMinutes":135,"changes":[{"appId":730,"added":false,"minutes":15},{"appId":570,"added":true,"minutes":0}]}`。`changed` 表示存在写入或移除的游戏，包含仅近两周时长变化的情况。首次导入的 `changes` 为空。之后只返回新入库或时长增长的游戏，新增游戏按当前总分钟数计算，已移除游戏或减少的时长不抵消其他游戏的增量。省略参数仍返回完整库存。
- **时长记录**　`GET /api/me/steam/history` 返回如 `{"today":"2026-12-21","days":[{"date":"2026-12-19","minutes":0},{"date":"2026-12-21","minutes":75}]}`。日期按 UTC+8 计算，包含今天和此前 29 天，缺失表示当日未同步。每次成功同步在同一事务内按日累加原有游戏的正向差值，首次导入和新增游戏不带入历史时长。该记录表示发现增长的时间，无法反推实际游玩日期。
- **手动同步**　账户菜单的「Steam 游戏库」弹窗读取 `GET /api/me/steam` 缓存。自动同步进行期间禁用重复提交，点击「重新同步 Steam」后原地更新库存、弹窗和统计。
- **超时与重试**　网络请求由服务端完成，单次超时 15 秒并重试一次；前端同步请求等待 45 秒。网络错误返回 `STEAM_NETWORK`，未配置 Key 返回 503，无效 Key 返回 `STEAM_KEY_REJECTED`，请求频繁返回 `STEAM_RATE_LIMITED`。Key 不进入任何响应或错误文本；相关实现见 `server/steam.js` 与 `server/library.js`。
- 旧账号保留原库存缓存和历史绑定，重新验证时必须使用原 Steam 账号。不要把 Steam Web API Key 发到浏览器或提交 `.env`。

## 游戏目录

```json
[
  {
    "id": "cs2",
    "steamAppId": 730,
    "title": "反恐精英2",
    "en": "Counter-Strike 2",
    "desc": "战术竞技射击游戏",
    "cover": "./image/CS2.jpg",
    "platforms": ["PC"],
    "genres": ["射击", "电竞", "硬核"],
    "rating": 9.4,
    "ratingCount": 1,
    "myRating": null,
    "hours": 1027,
    "twoWeeksMinutes": 330,
    "hasIntro": true
  }
]
```

- 上例是访客（示例账户）看到的 `GET /api/games` 条目。每个条目 `id` 和非空 `title` 必填，匹配 `^[\w-]+$`；示例账户 31 个 ID 与 `reviews.game_id` 一一对应。登录用户的条目按 Steam 库存映射，字段见上文；未匹配示例的条目 `rating` 为 `null`、`id` 为 `steam-<AppID>`。
- `rating` 为所有用户评分的平均（0–10，保留 1 位小数）或 `null`（还没有任何评分）；`ratingCount` 是评分份数；`myRating` 是当前用户自己的评分、未评为 `null`。`hours` 为非负小时数（登录用户由 Steam 分钟换算）；`twoWeeksMinutes` 是近两周游玩分钟数。`hasIntro` 表示是否匹配到示例简介；`steamAppId` 是 Steam AppID。
- 封面支持站内 `./image/文件名`、以单个斜杠开头的站点路径及 HTTP(S) URL。无有效地址时使用站标。
- `platforms`、`genres` 为字符串数组，示例游戏顺序由 `game_platforms.position` / `game_genres.position` 决定；Steam 独有游戏为 `["PC"]` 和空数组。看板、筛选和推荐直接从当前查看者的目录计算。
- 接口模式收藏以 `GET /me` 为准，不使用内置数据的 `isFavorite`。

### 近两周游玩与游戏库筛选

- 访客的 `twoWeeksMinutes` 来自示例账户的 `games.two_weeks_minutes`。示例种子在 `src/data/games.js` 的 8 款游戏上写入该字段（合计 3465 分钟 / 57.8 小时），其余为 0。登录用户的 `twoWeeksMinutes` 来自 `user_steam_games.playtime_2weeks_minutes`，和总时长一样以 Steam 为准。
- 游戏库的「近两周」筛选完全在前端对 `/api/games` 全量结果计算，不影响接口；对应 URL 参数是 `twoWeeks`，可选值为：`有游玩`、`未游玩`、`不足 1 小时`（1–59 分钟）、`1–5 小时`（60–299 分钟）、`5–20 小时`（300–1199 分钟）、`20 小时以上`（≥1200 分钟）。不传即全部。
- 排序参数 `sort=twoWeeks` 先按 `twoWeeksMinutes` 倒序，相同再按总时长倒序、名称升序。`GET /api/games` 本身不接收筛选参数（`scope=all` 是目录模式，不是筛选），仍返回当前查看者的完整游戏数组。

## 用户评分

所有登录 / 注册用户都可以给自己游戏库里的游戏评分；访客只能看平均分，写评分接口会返回 401。每人每个 Steam AppID 只有一票，重复 `PUT` 会更新同一票，`DELETE` 可以清除自己的评分。分值范围为 0–10 分，以 0.5 为步进（`0`、`0.5`、`1.0` … `10`）；其他数值返回 400。

- 评分存储在 `user_ratings(user_id, app_id, score)`，以 `(user_id, app_id)` 为联合主键。`app_id` 是 Steam AppID，因此同一款游戏的不同用户评分会汇总；`games` 的 31 款示例游戏也通过各自的 `steam_appid` 参与同一套聚合。
- 原有示例评分已迁移为示例账户的一票：初始每个示例游戏 `ratingCount = 1`，`rating` 仍是原来的一位小数分数。之后 `rating` = 所有票的 `ROUND(AVG(score), 1)`，`ratingCount` = 票数；`games.rating` 仅保留为示例种子，不再作为展示来源。
- `GET /api/games` 的每一项都带这三个评分字段：`rating`（无票时为 `null`）、`ratingCount`、`myRating`（当前登录用户自己的分数，未评为 `null`，访客始终为 `null`）。卡片、详情、看板、排序与推荐都使用这里的 `rating`。

### 提交 / 修改评分

```http
PUT /api/me/ratings/ready-or-not
Content-Type: application/json
X-Requested-With: GameVault

{ "score": 6.5 }
```

返回 200：

```json
{
  "id": "ready-or-not",
  "appId": 1144200,
  "score": 6.5,
  "rating": 7.7,
  "ratingCount": 2,
  "myRating": 6.5
}
```

上例中示例账户原有 8.9 分，加上当前用户的 6.5 分后，平均分为 `(8.9 + 6.5) / 2 = 7.7`，共 2 份评分。再次提交 `{ "score": 9.5 }` 会更新同一票，平均分为 9.2；`DELETE /api/me/ratings/ready-or-not` 返回 `{ "id", "appId", "rating": 8.9, "ratingCount": 1, "myRating": null }`，恢复为只有示例账户的一票。

`id` 可以是示例游戏 id（如 `ready-or-not`），也可以是 Steam 库存独有的 `steam-<AppID>`。该游戏必须在当前用户的游戏库中，否则返回 404「找不到这款游戏」；非法的分值返回 400「评分需为 0–10 分，以 0.5 分为步进」。详情页的 `GameRating.vue` 在提交 / 更新 / 清除成功后直接用响应里的 `rating`、`ratingCount`、`myRating` 更新 Hero 与评分面板；重新加载页面后会从 `GET /api/games` 取回同样的数值。

### Steam 商店目录和示例游戏

`GET /api/games/steam-catalog?page=1&q=Portal&order=players&minPlayers=50000&topSellerMax=50&outside=1` 面向访客与登录玩家，供「所有游戏库」使用。

- 服务端使用 `STEAM_API_KEY` 调用 [IStoreService/GetAppList](https://partner.steamgames.com/doc/webapi/IStoreService#GetAppList)，每批最多 50,000 条。仅请求游戏，忽略空名称，按 AppID 去重。单批网络失败会重试一次。首次请求合并加载。每次进入目录带 `refresh=1`，使用 `if_modified_since` 拉取上次请求以来的变更并按 AppID 合并，满 6 小时后改为全量重建。筛选和翻页不带此参数，优先使用已有缓存，过期后异步刷新。失败则沿用旧快照，等待 30 秒再接受刷新。没有快照时，缺少配置或连接失败返回 503，上游响应异常返回 502。
- **热度数据说明**：Steam 没有公开全目录的下载量或购买量。本接口的 `currentPlayers` 来自 Steam 官方实时在线榜（[Most Played](https://store.steampowered.com/charts/mostplayed) 页使用的 `ISteamChartsService/GetGamesByConcurrentPlayers`），`topSellerRank` 来自 Steam 官方全球周热销榜（[Weekly Top Sellers](https://store.steampowered.com/charts/topsellers/global/) 页使用的 `IStoreTopSellersService/GetWeeklyTopSellers`）。两个榜单都只有前 100 名：未上榜的条目不推测数值，`currentPlayers` 与 `topSellerRank` 均为 `null`，界面上显示「未上榜」；热销榜是排名，不是销量数字。
- 热度榜在进程内单独缓存 5 分钟，合并并发刷新，失败时沿用旧快照；单次网络请求失败重试一次。目录接口先取游戏目录再取热度榜，热度榜失败不影响目录返回，此时 `popularity.available` 为 `false`，热度筛选和热度排序会被忽略。
- `q` 可传 Steam 名称、站内中文别名或 AppID。`order` 支持 `asc`（默认，AppID 升序）、`desc`（AppID 降序）、`players`（当前在线人数从高到低，未上榜排最后）和 `topSeller`（周热销榜排名从高到低，未上榜排最后）。`minPlayers` 为当前在线人数下限（界面提供 10,000 / 50,000 / 100,000）；`topSellerMax` 为热销榜最高名次（界面提供前 10 / 前 50 / 前 100）。两者都只匹配有官方榜单数据的游戏，可与其他条件同时使用。页码从 1 开始，每页 24 款。登录时 `outside=1` 按本次会话的 Steam 库存排除已拥有游戏，访客忽略该参数。个人库存不会写入公共快照。
- 返回 `{ items: [{ appId, name, currentPlayers, topSellerRank }], count, total, page, pages, updatedAt, stale, popularity }`。count 是全量条数，total 是筛选后条数，updatedAt 是目录毫秒时间戳，stale 标记目录最近一次后台刷新是否失败。`popularity` 为 `{ available, updatedAt, stale, currentUpdatedAt, topSellerWeek }`：前两项表示热度数据是否可用与缓存时间，`currentUpdatedAt` 是在线榜更新时间，`topSellerWeek` 是周热销榜的周起始时间；全部为毫秒时间戳或 `null`。
- 浏览器按 AppID 匹配个人游戏和站内资料。其余条目链接至 Steam 商店。个人库继续使用 `GET /api/games`，`GET /api/games?scope=all` 保留站内的 31 款示例资料。

- 访客调用时每项 `inLibrary: false`；登录用户每项带 `inLibrary: true/false`，表示该 AppID 是否在自己的 Steam 库存中。
- 已在库存中的游戏使用自己的 Steam `hours` 与 `twoWeeksMinutes`；不在库存中的游戏保留示例资料与示例时长，同时仍带聚合后的 `rating`、`ratingCount`、`myRating`。
- 目录页面支持服务端搜索、「仅看未拥有」、当前在线人数下限和热销榜名次筛选，以及按当前在线 / 热销榜排序；卡片链接带 `from=catalog`，筛选与排序参数随 `catalogQuery` 一起保留，返回目录可以恢复。未拥有的游戏也能进入 `detail.html?id=...&from=catalog` 阅读评测与评论，顶部显示「不在你的 Steam 库存」，隐藏收藏按钮和评分滑块，仅展示评分均分。`GET /api/games/:id/review` 与评论接口对这类示例游戏正常可用；评分 `PUT /api/me/ratings/:id` 仍只接受自己库存里的游戏（未拥有返回 404）。
- 登录用户自己 Steam 库存中独有的 `steam-<AppID>` 可从个人游戏库或商店目录进入，不在 31 款示例目录中，但同样可以评论。

## 玩家评论

所有登录 / 注册用户都可以评论全站任意示例游戏（无需拥有），也可以评论自己 Steam 库存独有的 `steam-<AppID>` 游戏；访客可读，写评论、回复、点赞和删除会返回 401。评论按 Steam AppID 全局汇总：同一款游戏无论从谁的游戏库或全部游戏目录进入，看到的都是同一棵评论树。

- 评论内容：纯文本，自动统一换行、去除首尾空白，最多 **500 个 Unicode 字符**（空内容或超长返回 400）。没有编辑接口，作者可删除自己的评论后重发。
- 评论树：`game_comments.parent_id` 自引用父评论，`depth` 记录层级（根为 0），最多 **8 层**；第 9 层返回 400「回复层级最多 8 层」。接口返回按时间升序的平铺列表，前端整理为树：顶层最新在前，回复按时间从旧到新挂在父评论下。回复显示「回复 @父评论作者」。
- 点赞：所有登录用户可给评论和回复点赞或取消；`(comment_id, user_id)` 联合主键，重复 `PUT` 幂等、重复 `DELETE` 也安全。`GET` 返回的 `liked` 表示当前登录用户是否已赞，访客始终为 `false`。
- 删除：只有作者可以删除自己的评论；删除顶层或任意回复会连带删除其整棵子树（所有后代）及其点赞，不可恢复；非作者返回 403。`GET /api/games/:id/comments` 的 `count` 与 `comments.length` 包含所有层级的评论。
- 时间：`created_at` 以 UTC 写入（`DEFAULT (UTC_TIMESTAMP(3))`），接口以 ISO 8601 `Z` 字符串返回 `createdAt`；前端显示相对时间（刚刚 / N 分钟前 / N 小时前 / N 天前）并在 `title` 中给完整本地时间。

### 读取评论

```http
GET /api/games/pragmata/comments
```

返回 200：

```json
{
  "gameId": "pragmata",
  "appId": 3357650,
  "count": 2,
  "comments": [
    {
      "id": 12,
      "parentId": null,
      "depth": 0,
      "content": "第一条评论",
      "createdAt": "2026-12-20T05:45:12.629Z",
      "author": { "id": 8, "name": "玩家昵称", "username": "player_a" },
      "likeCount": 1,
      "liked": false
    },
    {
      "id": 13,
      "parentId": 12,
      "depth": 1,
      "content": "第一条回复",
      "createdAt": "2026-12-20T05:46:00.000Z",
      "author": { "id": 9, "name": "另一位玩家", "username": "player_b" },
      "likeCount": 0,
      "liked": false
    }
  ]
}
```

`id` 可以是示例游戏 id（如 `pragmata`）或自己库存独有的 `steam-<AppID>`；不存在的游戏返回 404「找不到这款游戏」。评论目标范围与当前用户一致：所有示例游戏对访客 / 登录用户可读；`steam-<AppID>` 仅拥有它的登录用户可读。

### 发表评论与回复

```http
POST /api/games/pragmata/comments
Content-Type: application/json
X-Requested-With: GameVault

{ "content": "写一条评论", "parentId": null }
```

返回 201：`{ "id": 14, "parentId": null, "depth": 0 }`。回复时传 `parentId` 为同 AppID 下已有评论 / 回复的 id；`parentId` 不存在或属于其他游戏返回 400「回复的评论不存在」。前端提交成功后会重新 `GET` 评论列表以刷新整棵树。

### 点赞、取消与删除

- `PUT /api/comments/14/like` → 200 `{ "commentId": 14, "liked": true, "likeCount": 1 }`
- `DELETE /api/comments/14/like` → 200 `{ "commentId": 14, "liked": false, "likeCount": 0 }`
- `DELETE /api/comments/12` → 200 `{ "deletedIds": [12, 13, …] }`（仅作者；删除后前端重新加载评论；被删子树可能包含多层回复）

## 意见反馈

页脚导航的「意见反馈」按钮打开弹窗表单，访客和登录用户都可提交。登录用户提交时请求会自动带上会话 Cookie，服务端记录 `user_id`；前端同时把账号邮箱带入联系邮箱输入框（用户可修改或留空）。访客可自愿填写联系邮箱。勾选「附带当前页面」时，前端将站点和页面路径作为 `pageUrl` 发送，游戏详情页保留游戏 `id`。其他查询参数和 URL 片段会被移除。取消勾选时发送空串。

| 字段 | 规则 |
| --- | --- |
| `category` | 必填，只接受 `suggestion`（功能建议）、`bug`（问题反馈）、`other`（其他） |
| `content` | 必填纯文本，统一换行并去除首尾空白，最多 1000 个 Unicode 字符 |
| `contactEmail` | 可选；填写时必须是有效邮箱，统一转为小写；不填存 `NULL` |
| `pageUrl` | 可选；只保存长度不超过 500 的 `http(s)` 页面地址，否则保存空串 |

```http
POST /api/feedback
Content-Type: application/json
X-Requested-With: GameVault

{
  "category": "bug",
  "content": "登录后打开个人主页时，勋章提示有时不更新。",
  "contactEmail": "player@example.com",
  "pageUrl": "http://127.0.0.1:3000/pages/profile.html"
}
```

返回 201：

```json
{ "id": 7, "mailStatus": "skipped" }
```

- 反馈写入 `feedback` 表：`id`、可空 `user_id`（登录用户）、`category`、`content`、`contact_email`、`page_url`、`mail_status` 与 UTC `created_at`。`mailStatus` 可能是 `sent`（已发邮件）、`failed`（发送失败，但反馈已保存）、`skipped`（未配置 SMTP 或收件邮箱，反馈已保存）。
- 保存成功后，若设置了 `SMTP_*`、`MAIL_FROM` 且 `FEEDBACK_TO`（或默认 `MAIL_FROM`）有收件地址，服务端会发送主题为「GameVault 意见反馈 #编号 · 分类」的通知邮件，邮件包含编号、类型、时间、提交者账号、联系邮箱、页面地址与正文，并把 `replyTo` 设为反馈者留下的联系邮箱。通知失败只记录 `failed`，不影响已保存的反馈，也不会让提交失败。
- 该接口公开、无需登录，按 IP 限制每 15 分钟最多 8 条；超过返回 429「提交过于频繁，请稍后再试」。写请求仍需 `X-Requested-With: GameVault`。
- 反馈不提供公开列表，也没有后台管理页面。管理员直接查库：

```sql
SELECT id, user_id, category, content, contact_email, page_url, mail_status, created_at
  FROM feedback ORDER BY id DESC;
```

- 前端 `FeedbackDialog.vue` 在提交成功后会显示六位补零的反馈编号（如 `#000007`），可复制编号或「再写一条」。展开「提交详情」可查看来源页面与邮件通知状态。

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
- 前端 [`src/services/api.js`](../src/services/api.js) 提供 `listGames`、`steamCatalog`、`listCatalog`、`loadReview`、`readComments`、`addComment`、`removeComment`、`likeComment`、`unlikeComment`、`submitFeedback`、`readProfile`、`setFavorite`、`recordVisit`、`setRating`、`clearRating`、`getSteamLibrary`、`steamHistory`、`syncSteamLibrary`，以及 `login`、`register`、`logout`。`GET /me` 对访客正常返回 `user: null` 的示例档案；`readProfile` 仍兼容 401 并转为 `null`。`initialize()` 为已验证 Steam 的登录账号发起后台同步，失败且无缓存时在依赖库存的页面显示重试入口。登录账号进入个人主页、商店目录或详情页还会读取 `GET /games?scope=all` 填充 `catalogGames`，供全部游戏目录与未拥有游戏详情使用；登录 / 注册 / 退出成功后整页刷新，以切换全站数据源。
- 在线 Web 构建的数据源固定为 `/api`（可用 `VITE_API_BASE_URL` 改前缀）；`npm run build:offline` 的内置数据构建才使用本地数据。正常构建的产物不包含内置游戏目录和评测，只从 MySQL 读取。
- 用户访问详情页时调用 `POST /me/recent/:id`，写入 `user_recent`；`GET /me` 返回该用户最近 5 条（访客得到示例账户的最近记录，但不会写入）。收藏是乐观更新、按游戏 ID 排队写入；失败会回滚已确认的状态并提示原因。同源标签页通过 `BroadcastChannel` 刷新个人记录；检测到登录身份变化时会刷新页面以切换游戏库。登录或退出后也会刷新。
- 登录失败信息来自服务端 `{ error }`，`api.js` 会保留该说明（如“邮箱或密码不正确”）而不是只显示通用状态码。

## 原有 AI 接口

[`src/services/completions.js`](../src/services/completions.js) 独立调用用户在设置中选择的模型服务。请求为 `POST {模型接口地址}/chat/completions`，携带 `Authorization: Bearer <用户填写的 Key>`。支持模型、消息列表、可选推理与工具参数，读取 `choices[0].message.content`。该 Key 不会附加到游戏库接口。未配置时直接使用站内资料检索。
