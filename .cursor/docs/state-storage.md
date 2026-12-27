# 状态与持久化

Zustand 状态集中在 `src/stores/`，按业务分别建文件；组件中的组合选择器位于 `src/storeHooks/`。具体导入及性能边界见[状态目录说明](../../docs/engineering/state-stores.md)。

| 入口 | 职责 |
| --- | --- |
| `src/stores/canvasStore.ts` | 节点、边和画布操作；含本地画布持久化入口 |
| `src/stores/uiStore.ts` | 跨业务面板、项目和创作会话协调状态 |
| `src/stores/authStore.ts` | 从 `localStorage.access_token` 初始化运行态 Token；`setToken` 写入、`clear` 删除该键；`me.data` 完整保存在运行态 `user`，刷新页面后重新获取 |
| `src/stores/chatRuntimeStore.ts` | 当前会话输入运行态 |
| `src/stores/liveChatRunStore.ts` | 运行进度、工具和媒体记录 |
| `src/page/canvaspage/chat/chatRunRecovery.ts` | 真实运行指针与待确认提交日志 |
| `src/page/canvaspage/chat/chatSessionKey.ts` | 项目、画布、会话作用域构造与解析 |
| `src/stores/uploadRuntimeStore.ts` | 上传句柄与任务状态 |
| `src/stores/resourceRuntimeStore.ts` | 资源运行态 |
| `src/stores/insertMenuStore.ts` | 画布插入菜单运行态 |
| `src/stores/modalStore.ts` | 通用弹窗状态与命令式操作 |

## 生命周期边界

组件状态、当前会话输入、后台运行、画布快照与资源句柄生命周期不同。离开页面不等于后台运行已结束；清理订阅不能顺带删除恢复指针。异步回调需保留原始项目/画布归属，不能向当前新切换的画布写入旧结果。

Chat 使用 muse.chat.v3 的用户／项目／画布隔离记录，仅运行、取消、命令和媒体读取新格式；目录与草稿不再读写，未发送输入仅在窗口内存；`chatSessionKey.ts` 只校验已有绑定，完整格式见 `docs/features/chat.md`。

运行指针与待确认提交合并到 `recovery` 单条记录，`initial` 一次写入真实身份并移除对应提交；取消事务使用 `cancellation`，通过 `operationId` 隔离迟到响应。不读取旧 `run`／`submission`／`cancel` 分类，不做迁移。普通发送遇到待确认、损坏、未保存记录、遗留运行指针／取消意图或历史查询失败时，在会话提交锁内自动查询服务端空闲并核对记录未变化，随后替换记录、发送当前输入；没有独立手动确认或人工清理入口。失败且本地无连接时释放本地操作锁，原始事务继续保留；下次点击可自动重试保存，未持久化成功仍阻止 POST。媒体日志逐项隔离损坏内容，具体字段以功能说明为准。

同源多窗口使用 `chatWindowSync.ts` 的 Web Locks；未发送输入各窗口独立，提交和控制命令忙碌时拒绝排队。storage 通知及窗口前台恢复负责补读；通知本身不是锁，也不能覆盖服务端事实。无原生锁时不降级为单窗口 Map。完整范围与新 command／answered 分类见[Chat](../../docs/features/chat.md#同浏览器多窗口协调)。

媒体使用 `updateMediaEntry` 短事务合并任务日志；独立 `media-intent` 同步保存删除与恢复意图，不能由网络结果覆盖。撤销／重做只在任务节点存在性变化时写意图。saveAttemptId、任务快照和意图身份共同校验保存回执；字段由 Chat 文档统一定义，不将结果区标记当成整张画布的保存状态。

## 画布持久化

`src/page/canvaspage/utils/persistenceSanitizer.ts` 提供 `sanitizeFlowValueForPersistence`，清理日志、结果预览等内容，二进制 URL 清理由 `stripBinaryUrls` 选项控制，默认并不统一移除。

序列化另见 `src/page/canvaspage/utils/serialization.ts`。服务端版本与卡片包保存见 `src/lib/flows/cardBundleSave.ts`；本地缓存只作为已读版本基线，不得覆盖服务端较新快照。

资源和上传状态通过所属服务与 store 管理，持久化对象不得凭空复制句柄的所有权或生命周期。

## 其他持久化与资源入口

- `src/api/projectChat.ts` 定义并校验后端项目、画布和会话绑定；更改会话规则时与运行指针一起核查。
- `src/components/ui/modals.tsx` 只保留弹窗宿主，状态位于 `src/stores/modalStore.ts`；`src/components/ui/notifications.tsx` 和 `src/components/toast.tsx` 仍包含独立界面状态。排查状态时不要只搜索文件名含 Store 的文件。
- `src/lib/resources/services/resourceManager.ts` 管理对象 URL 与解码资源释放；`resourceUseCases.ts` 根据视口、优先级及资源归属调用管理器，拖拽/平移时会影响工作调度。

实际基线见 `.cursor/docs/project-audit.md`。
Chat v2 窗口内存输入使用 selectedSkills/manualReferences/hiddenAutoReferenceNodeIds，提交记录包含预留 referenceNodes；没有旧字段转换。afterMessageId 和历史分页游标只保留运行态。字段、默认和错误隔离统一见[聊天存储](../../docs/features/chat.md#浏览器存储)。
