# Dreamina 账号与项目绑定

## 功能与流程

[项目面板](../../src/page/projectpage/components/ProjectPanel.tsx) 的“项目账号”和“当前操作账号”共用 [useDreaminaAccounts](../../src/page/projectpage/useDreaminaAccounts.ts) 按账号列表生成的选项。保留服务端顺序和账号 ID，存在 `lastError` 时在名称后追加“ · 未就绪”。两个入口继续使用同一个选中账号，保存项目绑定仍需点击“保存绑定”。

项目面板加载 Dreamina 账号列表和当前项目绑定，提供账号创建或修改、健康探测、登录响应导入、删除，以及项目绑定与默认生成参数设置。UI 调用 Web 服务封装；本仓库不实现服务端 CLI 或登录探测本身。

账号标识、项目标识和绑定标识分别管理，不能将一个账号 ID 当作项目 ID。读取项目绑定可返回 `null`，表示该服务没有返回绑定。登录响应是以 `loginResponseJson` 字符串传入，不在文档中保存真实登录内容。

## 数据与字段

创建账号请求示例：

```json
{ "label": "示例账号", "enabled": true }
```

`label` 为必填字符串；`id` 为可选更新标识，`cliPath: string \| null`、`enabled: boolean`、`meta: unknown` 均可选。服务封装没有为可选字段设置统一默认值。

| `DreaminaAccountDto` 字段 | 类型 / 条件 | 含义 |
| --- | --- | --- |
| `id`、`ownerId`、`label` | 必填 `string` | 账号标识、用户归属和显示名称 |
| `cliPath` | 必填 `string \| null` | 服务端 CLI 路径配置 |
| `sessionRoot` | 必填 `string` | 服务端会话目录 |
| `enabled` | 必填 `boolean` | 启用状态 |
| `lastHealthcheckAt`、`lastLoginAt`、`lastError` | 必填 `string \| null` | 最近探测、登录时间及错误 |
| `meta` | 可选 `unknown` | 扩展元数据 |
| `createdAt`、`updatedAt` | 必填 `string` | 服务端时间字符串 |

项目绑定写入请求示例，项目 ID 位于 `/dreamina/projects/:projectId/binding` 路径：

```json
{
  "accountId": "account-demo",
  "enabled": true,
  "defaultRatio": "16:9"
}
```

`accountId` 为必填字符串；`enabled` 可选，`defaultModelVersion`、`defaultRatio`、`defaultResolutionType`、`defaultVideoResolution` 均为可选 `string \| null`，DTO 未规定枚举或固定默认值。响应 `DreaminaProjectBindingDto` 还必填 `id`、`ownerId`、`projectId`、`createdAt`、`updatedAt`，并必填 `enabled`。

探测与登录导入返回 `DreaminaAccountProbeDto`：`accountId: string`、`ok: boolean`、`loggedIn: boolean`、`message: string`、`checkedAt: string` 必填，`version`、`creditText`、`stdout`、`stderr` 为可选可空字符串。`ok` 与 `loggedIn` 是不同字段，不用请求成功替代登录成功。

## 源码与验证重点

- [项目面板](../../src/page/projectpage/components/ProjectPanel.tsx)、[服务封装](../../src/api/dreamina.ts)、[DTO 来源](../../src/api/types.ts)。
- 验证无绑定、账号被删除或禁用、探测失败、导入响应失败、切换项目与绑定保存失败。修改默认生成配置时同时核对 [项目](projects.md)、[模型](models.md) 与 [执行](runner.md)。


## 统一组件实现

[DreaminaSettings](../../src/page/projectpage/components/DreaminaSettings.tsx) 中的 `DreaminaProjectBinding` 展示绑定区，`DreaminaAccountDialog` 展示账号管理表单。两处共用受控选择器和检查操作。`useDreaminaAccounts` 在项目面板隐藏时仍保持挂载，保留未提交的表单输入。重新打开面板时先读账号列表，再读取当前项目绑定并恢复选择。导入与检查完成后均先刷新状态，再按服务端探测结果提示。

共享规则见 [样式说明](../less-styles.md)。类型检查和 Mock 界面检查不代表真实后端或外部服务验收。
