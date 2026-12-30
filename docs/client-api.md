# 客户端连接与身份选择

## 复制专属配置

选中身份，打开「身份与连接 → 查看专属连接 → 复制客户端配置」。把 JSON 粘贴到支持 `/v1` 的客户端。浏览器如果未允许复制，展开「查看客户端配置」手动复制。每个独立身份都要分别连接。

```json
{
  "name": "示例助手",
  "url": "https://memory.example/v1",
  "namespace": "default",
  "headers": { "Authorization": "Bearer YOUR_IDENTITY_TOKEN" }
}
```

这里的地址来自当前网页。跨设备时从服务的 HTTPS 地址打开管理页再复制。浏览器直连还需要将客户端的网页来源加入服务的 `MEMORY_ALLOWED_ORIGINS`，见[部署说明](operations.md)。专属配置包含该身份的口令，请勿发到聊天中或写入日志。

## 接口

服务提供 `/v1` 接口，用于能力发现、身份选择和分类式资料管理。响应包含 `schemaVersion: 1`，服务有稳定的 `sourceId`。

| 接口 | 返回或行为 |
| --- | --- |
| `GET /v1/health` | 连接状态 |
| `GET /v1/describe` | `sourceId`、`connectionIdentityId`、能力表、分类 |
| `GET /v1/identities` | `{identities: [{id, displayName}]}` |
| `POST /v1/identities/validate` | 校验 `{identityId}` 是否仍可访问 |
| `GET /v1/categories` | 当前连接可管理的分类 |
| `POST /v1/search` | `{query, categoryIds?, cursor?, limit?}`；返回 `memories` 和 `nextCursor` |
| `GET /v1/memories/:id` | 完整记忆和原始/编辑时间 |
| `POST /v1/memories` | `{categoryId, title, content, metadata?, requestId?}` |
| `PATCH /v1/memories/:id` | `{content?, title?, metadata?, expectedUpdatedAt?}` |
| `DELETE /v1/memories/:id` | 软删除 |
| `POST /v1/memories/:id/restore` | 恢复 |

口令通过 Bearer 请求头传递。命名空间为 `default`。调用能力以 `describe.capabilities` 为准；未支持的操作返回 501，响应同时带 `code` 和可显示的 `message`。

## 识别身份与试读

先查 `/v1/describe`，再按身份试读。检查连接成功只表示服务可达，分类的读取、编辑和保存还要逐项核实。

- 身份连接的 `connectionIdentityId` 是本人的固定 ID，`/v1/identities` 只列本人。可省略 `actor` 或传入匹配的 `{kind: "resident", id: "固定ID"}`。即便是用户亲手打开资料，使用该口令也不能切换到 `kind: "user"`。
- 管理连接的 `connectionIdentityId` 为 `null`。管理口令只留在可信管理环境。代表选中身份操作时，先用 `/v1/identities/validate` 确认身份，再传入对应的居民 `actor`。GET 请求使用 `actorKind=resident&actorId=...`。仅管理操作使用 `actor: {kind: "user", id: "operator"}`。
- 旧版服务可能缺少此字段。请从身份列表选择并校验，不能根据名字或列表长度推断管理权限。保存绑定时使用 `{sourceId, identityId}`，改名后沿用原绑定。

## 选择分类与保存

私人长期记忆使用 `private:<固定ID>`，个人日常碎片使用 `pulse:<固定ID>`。`world`、`pulse` 和 `ops` 为共享分类。保存私聊时先匹配已绑定身份的私人分类，缺少匹配时请用户确认，勿直接选列表第一项。只有用户明确要求共享时才选共享分类。服务按身份和分类控制权限，不接受自定义 `permissions` 写入。

创建时可带 `requestId`，最多 160 个字符。每次保存生成一个稳定短编号，多条消息的出处放入 `metadata` 对象。网络中断后重试须沿用原编号和相同请求内容，包括原始时间与出处。相同请求返回同一条记忆。编号过长会返回 400，身份或分类不符返回 403，同编号换内容或正文重复可能返回 409。先核实已有记录，勿自动换库或换分类重写。

如需通过 [MCP](connection.md) 自动写回，请先向用户说明保存范围、明确启用并绑定到对应身份。同一段内容选择一个写入渠道。完整的授权设置和上下文召回使用 `/api/v2`，工作助手的额外读取授权由服务端实时校验。
