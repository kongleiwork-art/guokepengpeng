# 果壳碰碰（NutShell Bump）业务 API 契约文档

本文档与 `server/routes/api.ts` 保持严格一致。

## 通用约定

### 响应格式

所有成功 JSON 响应统一包裹在 `data` 字段内：

```json
{
  "data": {}
}
```

所有错误响应统一格式：

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "可理解的中文错误说明",
    "requestId": "req_xxxxxxxxxxxxxxxx"
  }
}
```

### 身份与权限等级

| 等级 | 机制 | 说明 |
| --- | --- | --- |
| `none` | 无鉴权 | `/api/health`、`/api/session` |
| `session` | 签名 HttpOnly Cookie (`nutshell_sid`) | 自动建立或恢复匿名会话（`isDemo=true`，默认 30 天） |
| `owner` | 校验资源 `owner_session_id === req.session.id` | 访问不属于当前会话的私有资源统一返回 `404 NOT_FOUND` |
| `admin` | `Authorization: Bearer <DEMO_ADMIN_TOKEN>` 或 `X-Admin-Token` | 演示状态检查与受保护重置 |

### 幂等规则

`POST /api/cards`、`POST /api/cards/:id/redraw`、`POST /api/card-versions/:id/cancel`、`POST /api/cards/:id/fallback`、`POST /api/cards/:id/bind`、`POST /api/plot/jobs` 均支持请求头 `Idempotency-Key`：

- 同会话 + 同操作 + 同 Key + 相同参数哈希：返回原状态码与原响应体，不重复扣减次数或创建新资源。
- 同 Key 但参数不同：返回 `409 IDEMPOTENCY_CONFLICT`。

---

## 接口清单

### 1. 会话与健康检查

- `GET /api/health` (`none`) → `200 { data: { status: "ok", timestamp } }`
- `POST /api/session` (`none`) → `200` 建立或恢复 HttpOnly Cookie，返回 `{ sessionId, isDemo, expiresAt }`
- `POST /api/session/claim-code` (`session`) → 生成最长 10 分钟有效的一次性续聊口令，替换本会话已有的未用口令。
- `POST /api/session/claim` Body `{ code }` → 接入该口令对应的会话，并将当前浏览器加入会话。口令使用或过期后返回 `404 CLAIM_CODE_EXPIRED`。

### 2. 人格、配饰与模板配置

- `GET /api/personas` (`session`) → `200` 返回全部 16 种 MBTI 人格公开字段（`id, name, mbti, tagline, materialHint, openingLine, featured`），**不返回内部 `prompt`**。
- `GET /api/accessories` (`session`) → `200` 返回手作配饰选项列表。
  - 材料包条目含 `referenceImageUrl`，指向用于展示与生图的彩色材料图。
  - `amounts` 是制作一只娃娃的备料建议，含数量、单位、领用或裁剪方式及厘米尺寸。照片分析和作品详情会在 `materialPlan` 中返回这些选材与用量。
  - 严格实材模式下仅返回有参考图的可用材料。
- `GET /api/templates` (`session`) → `200` 返回预设兜底模板列表。

### 3. 娃娃档案

- `GET /api/dolls` (`session`) → `200` 返回预置 `demo` 娃娃与当前会话拥有的 `personal` 娃娃列表。
- `GET /api/dolls/:id` (`session`) → `200` 返回娃娃公开资料：`{ id, kind, name, avatarUrl, dollUrl, qrData, qrSvg, isOwner, cardUrl, cardId, persona }`。不包含原始照片地址与其他访客私有数据。
- `GET /api/dolls/:id/companionship` (`owner`) → `200` 返回个人娃娃的累计陪伴天数和今日状态 `{ totalDays, visitedToday }`。
- 仍有效的约定会随陪伴接口返回 `continuation: { memoryId, text }`。读取陪伴或初始化会话时，有效的绑定者会话按现有期限续期，每日最多写入一次。
- `PUT /api/dolls/:id/companionship` (`owner`) → `200` 记录一次今日陪伴并返回相同字段。每只娃娃按北京时间每日最多计 1 天。

### 4. 对话与流式 SSE

- `GET /api/dolls/:id/messages?limit=50&cursor=<iso>` (`session`) → `200` 返回当前会话与该娃娃的消息列表 `{ items, nextCursor }`。
- `POST /api/dolls/:id/chat` (`session`)
  - Body：`{ text: string, clientMessageId: string, rememberText?: string }`
  - 流开始前校验失败（参数无效、娃娃不存在、同 `clientMessageId` 运行中 `409 TASK_ALREADY_RUNNING`、真实模式缺密钥 `503 PROVIDER_NOT_CONFIGURED`）返回标准 HTTP JSON 错误。
  - 若同一 `sessionId + dollId + clientMessageId` 已有 `completed` 回复，则以 SSE 回放已保存结果，不再次调用模型。
  - 若上一次回复为 `failed` / `incomplete`，复用同一 `clientMessageId` 会保留原用户消息并递增 `replyAttempt` 发起新回复尝试。
  - SSE 事件流（每次流仅以 `done` 或 `error` 之一结束）：

```text
event: meta
data: {"requestId":"req_xxx","clientMessageId":"msg_xxx","assistantMessageId":"reply_xxx","provider":"cloud","savedMemoryId":null}

event: delta
data: {"text":"小林，"}

event: done
data: {"assistantMessageId":"reply_xxx","status":"completed","firstTokenMs":842,"totalMs":2130,"savedMemoryId":null}

event: error
data: {"code":"CHAT_TIMEOUT","message":"对话首字响应超过 10000ms 超时上限","requestId":"req_xxx"}
```

### 5. 娃娃记忆（按 `sessionId + dollId` 隔离）

- `GET /api/dolls/:id/memory` (`session`) → `200` 返回当前记忆数组。参数 `history=1` 同时返回已归档和到期的条目。自动记忆包含原话 `evidence: { messageId, excerpt }`，约定可有 `dueOn`。
- `POST /api/dolls/:id/memory` (`session`) → `201` Body `{ type, value }`（`type` 允许 `user_nickname | doll_name | persona | accessories | fact`），返回 `{ memoryId, id, type, value, source, createdAt }`。
- `PATCH /api/dolls/:id/memory/:memoryId` (`session`) → `200` 保存 `{ value, dueOn? }` 并返回更新的记忆。约定的 `dueOn` 接受日期 `YYYY-MM-DD` 或 `null`。
- `DELETE /api/dolls/:id/memory/:memoryId` (`owner`) → `204` 删除指定记忆；不存在或不属于本会话返回 `404`。
- 绑定者的云端聊天完成后，队列按娃娃汇总 30 秒内的用户消息，每批最多 10 条。识别明确说过的称呼、长期偏好和约定。后续聊天按当前话题读取最多 3 条相关记忆和最新称呼。

### 6. 形象卡与版本管理

- `GET /api/cards` (`session`) → `200` 返回当前会话创建的全部作品卡片。
- `POST /api/cards` (`session`, `multipart/form-data`, `Idempotency-Key`)
  - 字段：`photo`（JPEG/PNG/WebP，二进制头校验且 ≤ 2 MB）、`userNickname`、`personaId`、可选 `accessoryIds`。
  - 可选 `photoStyle` 和 `dollDesign`，最多 120 和 180 个字符。文本随任务快照保存，重生成时沿用原方案。
  - 严格实材模式要求选择 1 到 6 种有参考图的可用材料。选材和图片引用随任务保存，缺图时返回 `MATERIAL_REFERENCES_REQUIRED`。
  - 云端任务达到并发或额度上限时返回 `429`，同一幂等请求可以继续查询原任务。旧卡重生成会校验原选材，缺少可用材料图时返回 `409 MATERIAL_SELECTION_REQUIRED`。
  - 返回 `202 { cardId, versionId, status: "queued", provider, cardUrl, processingUrl }`。
- `GET /api/cards/:id` (`owner`) → `200` 返回卡片详情、全部 `versions`、`activeVersionId`、`remainingAttempts`、`boundDollId`、`boundDoll`、`photoAvailable`。
- `GET /api/cards/:id/photo` (`owner`) → 返回原始上传照片流；已过期返回 `410 PHOTO_EXPIRED`；非拥有者返回 `404`。
- `GET /api/card-versions/:id` (`owner`) → `200` 返回单个版本状态、`provider`、`resultKind`、`resultUrl`、`errorCode`、`latencyMs`。
- `POST /api/cards/:id/redraw` (`owner`, `Idempotency-Key`) → `202` 同一事务内检查未绑定、无运行中任务、原始照片未过期、未超生成次数上限后创建新版本。超限返回 `409 GENERATION_LIMIT_REACHED`，已绑定返回 `409 CARD_LOCKED`，运行中返回 `409 TASK_ALREADY_RUNNING`，照片过期返回 `410 PHOTO_EXPIRED`。
  - 材料核验失败后可传入 `retryVersionId`，从当前失败版本重画。页面对每个失败版本复用同一幂等键。作品已切换版本时返回 `409 CARD_VERSION_CHANGED`。新任务沿用原备料清单和配色，并参考上次验收问题重新绘制、核验。
- `POST /api/card-versions/:id/cancel` (`owner`, `Idempotency-Key`) → `200` 仅 `queued` 可取消；`running` 返回 `409 TASK_ALREADY_RUNNING`。
- `POST /api/cards/:id/fallback` (`owner`, `Idempotency-Key`) → `201` Body `{ templateId }`，创建或更新单卡片唯一的 `resultKind=template` 版本，不消耗模型生成次数；存在运行中任务返回 `409 TASK_ALREADY_RUNNING`。
- `POST /api/cards/:id/bind` (`owner`, `Idempotency-Key`)
  - Body：`{ versionId, dollName }`
  - 首次绑定返回 `201`，重复绑定同一 `cardId + versionId` 返回 `200`（原 Doll，不新建）；对已绑定卡片提交其他 `versionId` 返回 `409 CARD_LOCKED`。
  - 绑定时自动将 `user_nickname`、`doll_name`、`persona`、`accessories` 写入该个人娃娃的明确记忆。
  - 返回 `{ dollId, dollUrl, cardUrl, cardVersionId }`。

### 7. 模拟出图任务与资源下载

- `POST /api/plot/jobs` (`owner`, `Idempotency-Key`) → `202` Body `{ cardVersionId, paperSize }`（`A6 | A5 | SQUARE_100`），返回 `{ jobId, cardId, cardVersionId, paperSize, status: "queued", mode: "mock", physicalExecuted: false }`。
- `GET /api/plot/jobs?cardId=` (`owner`) → `200` 返回当前会话的出图任务列表。
- `GET /api/plot/jobs/:id` (`owner`) → `200` 查询单个任务状态与 `mode` / `physicalExecuted`。
- `GET /api/assets/generated/:filename?download=1` → 草稿仅限作品所属会话，绑定娃娃后访客可读取选定版本的头像。附加 `download=1` 时下发附件下载头。

### 8. 演示管理（受 `DEMO_ADMIN_TOKEN` 保护）

- `GET /api/demo/status` (`admin`) → `200` 返回 Provider 配置状态（不暴露密钥值）、预置与个人实体数量、分模式性能指标、活跃演示会话、近期运行与错误日志。
- `POST /api/demo/reset` (`admin`) → `200` Body `{ sessionId }`，仅重置 `isDemo=true` 会话数据并失效该会话；若该会话存在 `running` 任务返回 `409 TASK_ALREADY_RUNNING`。

---

## Provider 扩展契约（供后续 RDK / 机械臂接入）

### Vercel 预览与 NFC

- `GET /api/capabilities` 返回 `imageGenerationEnabled` 与 `photoMbtiEnabled`。
- `GET /nfc/:alias` 返回 `302` 跳转到 `/d/:id/chat?entry=nfc&alias=...`。未绑定返回 `404`。
- `POST /api/demo/nfc-tags/:alias/written` 接收 `{ url, scope }`。工坊核对标签读出的完整 URL 与当前环境的预期地址后登记时间。
- 在 Vercel 配置 `IMAGE_GENERATION_ENABLED=true` 和云端生图密钥后开放生图和重生成。
- `POST /api/mbti/recommend` 可接收一张照片。阶跃星辰识别画面风格，从 16 个虚构角色中给出创作建议。可选表单字段 `personaId` 会保留体验者选定的角色。后端按库存和照片配色返回娃娃角色、`photoStyle`、`dollDesign` 及含数量与尺寸的 `materialPlan`。首次识别超时后会用同一张照片自动重试一次，两次超时返回 `504 PROVIDER_TIMEOUT`。开启照片分析需配置 `STEPFUN_VISION_MODEL`，照片在应用后端内存中处理。关闭时，照片请求返回 `409 PHOTO_MBTI_UNAVAILABLE`。四题快测提交四项完整的 `quizAnswers`，按固定规则返回角色。
- `POST /api/workshop/chat` 接收 `personaId`、本条 `text` 和最近六轮 `history: [{ user, reply }]`，以 SSE 返回 `delta` 以及 `done` 或 `error`。图鉴使用 `mode: "trial"` 试聊，草稿使用 `mode: "draft"` 或省略，并传入当前的 `materialIds`。对话保留在浏览器当前页面中。
- `POST /api/mbti/guide/turn` 接收 `{ answers: [{ questionId, choice }] }`。以空数组取得首题，选项为 `a`、`lean-a`、`both`、`lean-b`、`b`。每题计一次，按四个维度完成 12 道情景题，倾向接近的维度各增加一道。完成后返回维度得分、角色候选和在库搭配。
- Vercel 上使用中国站 Step Plan 时，API 从香港直连；连接或分析超时后可由同一部署的旧金山函数用原请求重试。转接请求使用 Vercel 同环境 OIDC 和 `SESSION_SECRET` 签名。
- 重生成遇到上一次云端结果未确认时返回 `409 GENERATION_REVIEW_REQUIRED`。人工核对结果与费用后可发送 `reviewedUnknown: true`。


### ImageProvider (`server/providers/imageProvider.ts`)

默认云端服务使用 OpenAI 参考图编辑。工坊可手动切换 Nano Banana。生成后保存成品图和服务商请求编号。

- **输入 (`ImageGenerateInput`)**：`cardId`, `versionId`, `versionNumber`, `photoBuffer`, `photoMime`, `userNickname`, `personaId`, `personaName`, `personaMbti`, `personaMaterialHint`, `accessoryIds`, `signal: AbortSignal`
- **输出 (`ImageGenerateResult`)**：`resultUrl`（持久化路径）, `resultKind` (`generated | mock`), `provider`, `providerRequestId`, `latencyMs`, 可选 `suggestedName`, `keywords`

### OutputProvider (`server/providers/outputProvider.ts`)

- **输入 (`OutputJobInput`)**：`jobId`, `cardId`, `cardVersionId`, `resultUrl`, `resultKind`, `paperSize`
- **输出 (`OutputJobResult`)**：`mode` (`mock | arm | printer`), `physicalExecuted` (`boolean`), `artifactNote`

---

## 主要错误码一览

`INVALID_INPUT`、`UNSUPPORTED_IMAGE`、`IMAGE_TOO_LARGE`、`PHOTO_EXPIRED`、`NOT_FOUND`、`UNAUTHORIZED`、`ADMIN_NOT_CONFIGURED`、`PROVIDER_NOT_CONFIGURED`、`PROVIDER_ERROR`、`GENERATION_TIMEOUT`、`GENERATION_LIMIT_REACHED`、`TASK_ALREADY_RUNNING`、`CARD_LOCKED`、`INVALID_CARD_VERSION`、`IDEMPOTENCY_CONFLICT`、`CHAT_TIMEOUT`、`WORKER_RESTARTED`。
