# 画布卡片包与子流程

## 显式保存与自动保存

### 单窗口任务回写与连接保存

[自动保存](../../src/page/canvaspage/useCanvasAutoSave.ts)对普通编辑保留 600 ms 合并，显式保存继续等待队列。每批[任务结果](runner.md#任务结果保存提示)直接进入同一串行队列，取消本批节点更新触发的旧定时器。失败只保留当前页面编辑、未保存标记和错误提示，不提供重试按钮，也不启动定时补查或冷却等待。

- 取画布快照前已到达的结果合并保存。取快照后新到达的结果会标记为待保存，前一批结束后用最新画布合并处理一次。即使前一批失败，尚未进入快照的新结果仍会入队。没有新结果时不会因失败再发起保存。
- 生成前冻结快照与任务结果共用串行队列，冻结快照只负责自身保存和生成提交。快照失败不提交生成，也不会取消在它之前或等待期间到达的任务保存。切换画布时旧队列不能读取新画布提交。
- 删除关联节点后，幸存节点的连接需要另行保存。[卡片包事务](../../src/lib/flows/cardBundleSave.ts)在每批回执校验和回读均成功后清除该批卡片及组成员的连接标记。若回读中断，[回读异常](../../src/lib/flows/canvasSaveError.ts)保留原始原因，下一次编辑、任务结果或显式保存先完成挂起的确认。同一批确认成功后不再因旧标记重复提交，后续真实编辑仍按新版本提交。
- 原有网络请求策略、写入操作身份、版本冲突和业务拒绝处理保持不变。未确认的编辑只保留在当前页面，刷新或离开前应先保留重要内容。

控制台的“画布任务保存异常”只记录诊断字段。下面是回读失败时的浏览器示例，不进入接口请求、画布节点或持久化卡片包。

```json
{"flowId":"flow-a","stage":"回读","status":503,"requestId":"read-1","operationId":"op-1","nodeIds":["a"]}
```

| 字段 | 类型与出现条件 | 含义 |
| --- | --- | --- |
| `flowId`、`stage` | 必填 string | 当前画布 ID，阶段为“保存”或“回读” |
| `code`、`status` | 可选，分别为 string 或 number、number | 异常自带的错误码、HTTP 状态，缺失不推断 |
| `requestId` | 可选 string | 错误响应能读取到的 `x-request-id`，没有时不补造 |
| `operationId`、`nodeIds` | 仅回读异常，分别为 string、string[] | 已写入操作 ID 与该批卡片包的 `nodeId` 列表，组卡使用组根 ID |

本次测试站 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401。以已有真实样例 `artifacts/muse-phase1/live-1797997932212/templates-resumed.json`、[模板说明](canvas-config.md#画布节点结构核对依据)和[接口类型](../../src/api/canvasConfig.ts)核对 text、image、video、audio、entity 的 task 身份、来源、空 group_id、位置、大小、状态、双向连接、输入及各类结果，group 仍用独立 group_data。未改变节点结构、适配或保存协议，未核对最新在线响应。回归覆盖 `useCanvasAutoSave.test.ts`、`cardBundleSave.test.ts`和任务回写，使用模拟接口，未复现截图中的线上请求。

单窗口组合验证使用真实保存队列和卡片包事务，隔离网络。删除 A 后清理 B 的连接，首次回读中断，模拟等待 90 秒无新增请求。下一次显式保存只补查，B 总共写入一次。若其间有新结果，下一批只写入新增节点，冻结快照失败后模拟服务端仍保留 B 和新结果。15 个文件的回归共 434 项，433 项通过。已有 `src/api/flows.test.ts` 的删除用例期望接受不匹配的 `operationId`，与[回执身份校验](../../src/api/flows.ts)冲突，在修改前的 Git 版本也失败，保留原校验。

### 并发删除与资源不可用

保存和清单确认共用 [projectPersistedCanvas](../../src/lib/flows/flowGraphAdapter.ts) 的持久化投影，先去除临时上传占位，按当前节点、边和已读图构图，再清理二进制临时地址。[项目保存](../../src/lib/projects/projectService.ts)仍按原卡片包差量提交。清单确认在存在隔离草稿且全局仍有未保存提醒时，用[差量比较](../../src/lib/flows/cardBundleSave.ts)逐项核对所选任务及直接依赖的持久化内容，版本另行比较。运行态的 `saveUnavailable` 和 `rejectedDeletedId` 不进入持久化数据。未改变画布协议或全局离开保护。

2026-12-22 对照[模板说明](canvas-config.md#画布节点结构核对依据)、[节点类型](../../src/api/canvasConfig.ts)和登录后获取的 `live-1797934151325/templates-resumed.json`。本轮实际验证普通图片任务，模板为 task、image、generate，版本 0，group_id 为空，坐标和尺寸可空，核对状态、双向连接、模型、参数、素材、Skill、选中结果与结果数组。其余类型未做在线生成。

同一画布的 `nodes/save` 收到数字业务码 `310140` 时，[保存队列](../../src/lib/flows/cardBundleSave.ts)停止重放该请求。独立回读确认原先已保存的普通任务在远端缺失后，[隔离逻辑](../../src/lib/flows/rejectedCanvasNodes.ts)保留原页面的编辑，排除这些节点并最多重新计算一次差量。其余有变化的独立节点使用新的 `operationId`。核对读取失败时，下一次保存先补查。资源仍可见、身份无法确定、涉及分组或存在失效依赖时显示错误，不推断资源已删除或擅自分拆事务。权限异常没有自动恢复协议，核对权限前须先复制未保存的内容。

成功保存后的 GET 也会与已确认的基线比较，防止旧页面把已消失的任务再次当成新增卡。已确认缺失的卡不阻塞其他独立节点的 [Job 结果写入](runner.md)。当前页存在不可用的本地卡时，[自动保存](../../src/page/canvaspage/useCanvasAutoSave.ts)保留未保存提示，单凭该标记不会循环调度。仅保留当前页草稿，不承诺刷新后恢复。超时、409、回执身份及版本校验沿用原有规则。

本次 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401。依据上轮登录取得的 `live-1797928525559/templates-resumed.json`、[模板说明](canvas-config.md#画布节点结构核对依据)和 [CanvasTemplateNode](../../src/api/canvasConfig.ts)核对普通任务与组边界。样例中的 text、image、video、audio、entity 为 task，普通卡的 group_id 为空，group 使用 group_data。检查了身份、版本、来源、位置、尺寸、状态、连接、输入及结果的结构。自动化回归重点覆盖图片结果与视频清单，本次未改模板、保存包或服务端协议。

[useCanvasAutoSave](../../src/page/canvaspage/useCanvasAutoSave.ts) 将同一画布的连续编辑合并到 600 ms 定时器。显式调用 `silentSaveProject` 时取消此前尚未触发的定时器，并等待现有队列排空。这样[清单确认](chat.md)补回节点后立即保存，即使失败，旧定时器也不会再提交同一批变更。失败保留未保存状态，后续新编辑仍可调度保存。超时、5xx、409 和写入成功后回读失败保留原有操作身份与核对规则。

节点保存明确返回数字业务码 `310135` 时，[保存队列](../../src/lib/flows/cardBundleSave.ts)停止重放这一操作。仅重试独立回读，核对的范围限于本次提交。[拒绝处理](../../src/lib/flows/rejectedCanvasNodes.ts)只隔离能确认缺失的非分组任务，不能把同一请求的其他改动判为已保存。多个缺项身份不明时不猜测，保留本地编辑。用户明确移除所有未入基线的新候选节点后，下一次核对可解除该批次的等待。后续差量排除已拒 ID，引用它的节点须先解除依赖。仅当前项目和画布中有补位记录、无后续编辑、执行和结果的原样卡片可移除。已有编辑保留在当前页，须在刷新或离开前复制到新节点。

本轮定向验证覆盖保存事务、画布队列、清单展示与提交、生成请求、Job 回写、批量查询和重试，共 8 个测试文件、370 项通过。回执异常用例核对身份及版本保护、错误提示、单次回读与禁止重放。使用 Vitest 接口夹具和真实前端状态管理，未重新运行测试站端到端流程。

## 删除连接字段检查，保留保存保护（2026-12-07）

`graphDocument.ts` 不再调用连接 Schema 或替代字段检查，不检查 role/order 的基础类型、整数或范围。节点／对端身份、重复节点、关系一致性与环检查仍属于图业务保护；结果和扩展字段原样保存。`cardBundleSave.ts` 的版本、回执、冲突与保存轮询逻辑未修改。

当前模板 GET 返回 HTTP 000，本轮核对依据为已有真实样例及 `canvasConfig.ts`，未完成在线协议核对。实现、实际验证及此前保存测试的既有失败边界见[开发说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。

## 模型切换后保存可选输入（2026-12-03）

模型切换时 `buildCanvasModelSelectionPatch` 会完整替换参数；无模式时删除 `inputs.capability`，无参数时删除 `inputs.parameters`。`fromReactFlowGraph` 此前把原始节点 `graphNode.inputs` 合入运行态输入，导致这两个已删除字段重新进入保存报文。现在这两个字段以当前 `data.inputs` 的存在性和值为准；其他服务端扩展字段仍按原规则合并，提示词、Skill、模型版本、内容与卡片包外层均保持原有处理。

无模式与无参数通过省略对应字段表示，不写空模式字符串、`null` 或占位参数。回归通过真实模型选择补丁、图序列化及 JSON 回读覆盖 text/image/video/audio，确认旧字段不恢复且原节点不被改写。生产浏览器检查和当前模板接口 401 的限制见[三入口模型切换验证](../engineering/development.md#三入口模型切换验证2026-12-03)。

## 下划线协议迁移（2026-12-03）

卡片包 data.nodes 内直接保存下划线节点；组壳改为 data.group_data，成员 group_id 与壳分开。卡片外层 flowId、nodeList、nodeId、operationId、isDeleted 仍属资产保存协议，本次不改名。原有版本校验、差量保存、重试和确认逻辑保留；不新增旧节点字段回退。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 分组测试使用真实入口（2026-12-03）

删除 `graphDocument.ts` 中没有业务调用的 `groupGraphNodes`。实际建组继续使用 `canvasStore.ts` 的 `addGroupForSelection`／`createGroupForNodeIds`，从组模板创建 UUID 组，保留原有成员资格校验、布局、历史及保存流程；图层解组、删除、校验和序列化函数保持原样。

此前依赖该辅助函数的分组断言迁入 `canvasStore.grouping.test.ts`：通过真实 `createGroupForNodeIds` 建组，再调用 `fromReactFlowGraph` 核对组根不含 `groupId`、成员相对坐标、跨组连接及完整图校验；再次分组已入组成员返回 `null`，不新增历史。随后分别核对图层解组和 Store 解组的坐标、连接恢复，以及删除节点后的连接清理。`graphDocument.test.ts` 继续覆盖重复有向连接拒绝等图协议校验，未复制另一套建组算法作为测试对象。

本次模板 GET 因本机代理不可达返回 HTTP 000，依据 `src/api/canvasConfig.ts` 和[现有节点模板样例](canvas-config.md#画布节点结构核对依据)检查组根与成员的运行态／持久化边界，没有修改节点字段或类型，未核对当前接口响应。实际验证及四项既有保存测试失败见[本轮清理说明](../engineering/development.md#全局五项冗余清理2026-12-03)。

## 快照与加载测试对齐（2026-12-03）

`src/api/acCanvas.test.ts` 保留项目／画布身份、版本、空图投影和 AC 路径断言；查询即使额外返回 `viewport`，运行态 `data` 也不携带它，内部图外壳使用既有 `{x:0,y:0,zoom:1}` 占位，页面仍按节点自适应。测试不再要求恢复服务端视角。

`canvasConfigTransitions.test.ts` 向 `load` 传入一致的节点和边，验证加载保留连接、排序及指定保留的历史；粘贴继续检查副本数量及新 ID 引用。清空连接改走真实 `deleteEdge`，检查两端引用清空与撤销恢复，而不是把加载时的空边数组当作断线命令。生产加载、保存及断线逻辑不变。执行结果见 [测试修复验证](../engineering/requests.md#过时测试修复验证2026-12-03)。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

组节点名称前固定展示文件夹图标，展示、重命名与只读状态共用同一名称区域；图标属于前端展示，不加入 `groupData` 或保存请求。映射与验证范围见[节点类型图标](canvas.md#节点类型图标)。

## 未使用声明清理（2026-11-27）

`api/flows.ts` 删除未使用的 `CanvasGraph` 类型导入，卡片包仍使用原有 `GraphNode`。`SubflowEditor` 只移除未使用的 `setOpen` 解构绑定，保留 `open` 的状态初始化与挂载判断、子流程图编辑和保存关闭时序。没有调整卡片包字段或子流程 JSX 职责。本轮验证及模板接口限制见[安全清理验证](../engineering/development.md#安全清理未使用声明2026-11-27)。

## 子流程编辑器

[SubflowEditor](../../src/page/canvaspage/flows/SubflowEditor.tsx) 通过 React Flow 的 `connectionLineStyle` 使用[共用预览样式](../../src/page/canvaspage/edges/edgeStyle.ts)中的紫色圆头实线（`#7B5BFF`，2px）。拖线沿用 `SmoothStep` 路径，样式只作用于拖动中的预览，不写入已建立的边或子流程保存数据。

子流程编辑器外壳使用弹窗层 50，内部 React Flow 的节点层级仍由其自身堆叠上下文管理。统一规则与验证入口见[浮层层级](../less-styles.md#浮层层级与堆叠边界)。

## 组背景

[GroupNode](../../src/page/canvaspage/nodes/GroupNode.tsx) 通过 `data-selected` 标识选中状态。[组壳样式](../../src/styles/base.less)默认使用 `#eef0ff`、50% 不透明度的背景，悬停时使用浅紫色，均保留 1px 虚线。打组后选中或再次单击选中时，组壳与[框选](../less-styles.md#画布交互样式)共用浅紫色背景和描边颜色。选中组壳使用 1px 实线且无外光晕，框选矩形及待建组预览使用虚线。单选组时解除原生多选遮罩，让首次点击和拖动直接命中成员。未改成员图片、组名位置、拖动热区或保存数据。

节点模板 GET 返回 HTTP 401，未取得最新响应。对照[模板核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查组壳及成员的布局边界。隔离浏览器回归入口为 `scripts/canvas-selection-handles.browser.test.ts`，覆盖框选打组、取消选中、悬停、重新选中及快捷键打组。

结构边界对照 `src/api/canvasConfig.ts` 与[模板说明](canvas-config.md#画布节点结构核对依据)：组壳的身份、版本、nodeType/kind/source、position/size 均不变，不添加 groupId/status/connections/inputs/content 或结果字段。2026-11-26 请求当前节点模板失败（HTTP 000），未取得最新响应；本次沿用已有结构依据，不声明已核对当前接口。

## 新增工作流与本地模板的摆放

`pasteFromClipboardAt` 和 `importWorkflow` 保留内部相对布局，只平移根节点。指定落点精确放置并允许重叠；工作流无指定位置时整批以可见中心开始自动避让。旧节点不移动，源布局内部重叠不重排；一次粘贴／导入记录一次撤销，自动拉近不进入历史；重做恢复同一坐标并保留当前视口。上传成功替换也不新增撤销步骤，相关快照中的占位身份同步替换为真实节点。完整规则见[新增节点放置](canvas-node-placement.md)。

`flows/templates.ts` 将保存的 React Flow 模板转换为当前图格式后复用 `importWorkflow`，统一新 UUID、父组映射、落点和撤销；删除独立的 `n<number>` 身份及成员重复平移路径。模板必须具备当前完整节点数据，不恢复旧协议兜底。规则及验证边界见[统一摆放](canvas.md#新增节点统一摆放)。


节点粘贴、完整工作流导入以及 `flows/templates.ts` 的本地模板应用在本批节点创建后统一请求视口聚焦；不改原有相对布局、节点身份生成或撤销记录。初始载入与撤销重做不走该请求，运行态事件不写入卡片包，见[新增节点视口聚焦](canvas.md#新增节点视口聚焦)。


## Job 结果与连接保存

节点 Skill 的唯一保存路径是 `nodeList[].data.nodes[].inputs.skills`，数组内保留所选完整目录对象。`graphNodeToRuntimeData` 与缓存入口清理旧字段，`fromReactFlowGraph` 在合并原始基线和编辑值后再次清理，避免旧快照把退役字段带回保存请求；`inputs.skills` 不镜像到运行态顶层。清除保存 `[]`，刷新从同一字段恢复标签和封面；不从单数 skill 或 requiredSkills 迁移。字段表及完整局部示例见 [节点 Skill 协议](skills.md#节点输入与持久化协议)。本次不改变卡片包分批、版本回执、组结构或请求时序。

本轮完整对象保存、刷新恢复与清除已通过隔离生产浏览器检查；定向测试及已有 Entity 顺序失败的基线复核见[完整数组验证](skills.md#完整-skill-数组验证2026-11-25)。当前模板接口不可达，未进行真实后端保存联调。

Job 查询返回的完整节点先更新 React Flow 图，再由 `CanvasApp.tsx` 的静默保存交给 `saveCanvasCardBundles`。加载卡带 `__canvasJobPlaceholder`，不进入卡片包；有真实节点后保存实际节点、组成员和两端 `connections`。新增节点的 incoming 会补上现存上游的 outgoing；删除节点后，前端从幸存节点清除两端引用，`nodes/delete` 成功后再通过 `nodes/save` 提交受影响的幸存卡片，随后回读一次。保存失败保留待提交的连接变化，后续保存重试；Job 查询循环不等待保存。此处保存的是持久化卡片包，不直接提交查询响应中的空布局。

下文先前阶段写的“删除不补发 save”只适用于没有幸存连接变化的删除；若删除影响连接，以上述当前行为为准。当前真实服务的节点版本与连接保存时序尚未联调，定向单测只核对了前端请求与回读边界。

刷新恢复 Job 时，查询回执可能仍引用不在当前画布中的上传节点。`runner/canvasJobs.ts` 先合并本批结果与现有节点，再过滤无对端的 incoming/outgoing；占位卡不作为持久化对端。有效关系以下游 incoming 为准：只有 incoming 时同步上游 outgoing，只有 outgoing 时不恢复过期边。查询上游时也读取已存在下游的 incoming，其他节点的展示边保留原有句柄和附加属性。运行态与 `data.graphNode.connections` 同步清理，有效引用和连接容器的服务端扩展字段保留。不补造上传节点，不恢复已删除节点；不同 Job 分批返回时不保留当前合并画布中仍缺失的对端，后续以实际回执和当时画布建立关系。

### 缺失对端与单边连接容错

首次加载、保存后的 GET 回读和本地图导入共用 `utils/serialization.ts`：字段校验后仅投影两端存在的 incoming，再用 `collectCanvasConnections` 同步运行态与原图引用。`flowGraphAdapter.ts` 缓存相同的清理结果，避免旧引用进入下一轮差量比较。仅加载不主动发送修复保存，后续正常编辑才按既有卡片包机制保存；服务端回读仍带旧关系也不会造成重复保存。

保存出口跳过端点缺失的 React Flow 边，不再补回找不到对端的历史引用。因此缺失节点或单边记录不触发加载错误、Job 同步错误或保存失败提示，其他节点的编辑和删除可以继续。现有节点的身份、版本、结果、布局和输入不因整图读取清理而改变；用户断线及删除的素材槽位清理仍沿用原逻辑。

只放宽连接完整性：字段结构、重复节点 ID、父组、重复连接、自连和基于有效 incoming 的有向环仍检查；两端记录都存在时仍检查 role/order 一致。请求错误、回执身份与版本保护保持不变。接口字段未新增或改类型，connections 的数组及 id/role/order 约束见[两端连接字段](canvas-config.md#两端-connections-同步)。

本轮模板 GET 被本机代理 `127.0.0.1` 拒绝（HTTP 000）；按 `src/api/canvasConfig.ts` 和[已有模板依据](canvas-config.md#画布节点结构核对依据)检查 text/image/video/audio/Entity 共用连接结构，group 仍使用内部组根适配，未核对最新接口响应。新增 `connectionTolerance.test.ts` 通过真实加载、保存、回读、缓存及删除函数，只模拟网络边界；覆盖缺失上下游、两种单边记录、回读旧引用、不重复保存及按已读版本删除。

本轮验证：运行 `node node_modules/vitest/vitest.mjs run`，指定 `graphDocument.test.ts`（48 项）、`canvasConnections.test.ts`（19 项）、`runner/canvasJobs.test.ts`（99 项）、`lib/flows/flowGraphAdapter.test.ts`（1 项）、`lib/flows/flowService.test.ts`（1 项）、`lib/flows/connectionTolerance.test.ts`（4 项），6 文件共 172 项全部通过。测试覆盖加载与保存往返、有效引用扩展字段、单边入线成环保护、Job 合并与历史快照、迟到回执删除抑制，以及真实保存链路的隔离接口请求。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 和本次修改范围 `git diff --check` 通过。

追加强校验复查：核查 `CanvasApp → getServerFlow → readCanvasGraph → Store.load`、`queryCanvasJobs → projectCard`、`saveProjectFlow → buildGraphForFlowSave → saveCanvasCardBundles → GET 回读`，以及 Store 完整节点替换、删除与历史恢复，未发现仍因缺失对端或单边记录而抛错的入口。本轮不再修改业务代码；在 `canvasJobs.test.ts` 新增 text/image/video/audio 的 4 项在途时序回归：发出 query 后通过 `deleteNode` 或 `removeSelected` 删除上游，真实保存函数完成删除和幸存节点保存，随后 query 返回旧 incoming；自动保存及 GET 故意继续返回旧引用，断言无错误提示、结果成功、保存正文无悬空引用、撤销恢复有效边、重做删除及刷新加载成功。网络边界使用模拟响应，不触发真实生成或保存。相同 6 文件复验 176 项通过（Job 文件增至 103 项），类型检查通过。当前模板接口再次因本机代理连接失败返回 HTTP 000，未取得最新响应。角色／顺序类型及双端值冲突、自连、成环、节点身份与版本等保留校验不属于“对端缺失”；不能据此承诺任意损坏数据都可加载。

扩大运行 `cardBundleSave.test.ts` 时 42 项中 29 项通过、13 项失败，仍为此前已记录的回执身份／版本及错误文案预期，不修改这些协议校验。初次 Vitest 被沙箱 esbuild `spawn EPERM` 阻断，获准运行后取得以上结果。新增 `connectionTolerance.test.ts` 和修改的 `canvasConnections.test.ts`、`canvasJobs.test.ts` 受现有 `.gitignore` 忽略，留在本地，未强制加入版本控制；`graphDocument.test.ts` 已跟踪。未运行生产构建、浏览器端到端或真实后端联调，不以隔离测试宣称线上接口通过。

本文说明当前画布读取、自动保存、打组解组和删除的接口边界。保存回执以本次用户提供的最新 `data.operationId/flowId/items` 样例为依据，其余字段以 [资产服务 Swagger](http://asset.docworld.top/docs#/) 的 `CardBundle*` 定义和 `src/api/flows.ts` 为依据；组、成员的完整业务字段仍须对照[画布节点模板](canvas-config.md#画布节点结构核对依据)。

## 四个接口与数据边界

| 接口 | 用途 | 请求关键字段 | 成功后处理 |
| --- | --- | --- | --- |
| `GET /asset/v1/flows/{flow_id}` | 首次加载、每批节点保存成功后及独立改名需补齐画布版本时取得权威快照 | 路径中的画布 ID | 校验归属、项目与画布版本，展开 `nodeList[].data`，投影为 React Flow；不取响应的视口恢复页面视角 |
| `PUT /asset/v1/flows/{flow_id}/metadata` | 保存画布名称 | `operationId`、按产品约定由已读画布版本加一的 `version`、`name` | 用回执 `version` 和已提交名称更新本地缓存，不在成功后 GET |
| `POST /asset/v1/flows/{flow_id}/nodes/save` | 原子保存普通卡或组合卡、打组、跨组、解组 | `operationId`、`nodeList`（1–100 项）、可选 `removeGroups` | 先按 `items[].nodeId/version` 回写版本，再恰好 GET 一次；不覆盖期间的新编辑 |
| `POST /asset/v1/flows/{flow_id}/nodes/delete` | 真删除节点或整组 | `operationId`、`nodes`（1–100 项）、可选 `affectedGroups`、`groupPolicy` | 根据回执更新本地版本并清理删除影响；不 GET，也不为删除连带变化补发 save |

`operationId` 为每次写入生成的 UUIDv7。接口协议仍允许 metadata 携带 `viewport`，当前前端只在画布名称真正变化时发送 `name`，不发送视口。接口对节点数据校验身份、版本和组归属；前端仅检查图操作所需的节点字段与关系，不用空白模板比较保存节点的字段全集。画布元数据按产品约定发送**已读画布版本加一**；Swagger 将该字段描述为“上次所读画布唯一提交版本”，与此约定冲突，须在真实服务联调时确认。项目 `projectData.version` 只用于项目改名，不能代替画布版本。

### 读取快照

以下为接口响应 `data` 的局部示例，不是 React Flow 运行态。普通卡包根即唯一成员；组合卡包根是 `groupData.id`。

```json
{
  "flowId": "flow-a", "projectData": { "id": "project-a", "name": "项目", "version": 4 },
  "name": "画布", "version": 5,
  "flowList": [], "sessionList": [], "createdAt": "2026-01-01T00:00:00Z", "updatedAt": "2026-01-01T00:00:00Z",
  "nodeList": [
    { "nodeId": "node-a", "flowId": "flow-a", "name": "图片", "data": { "nodes": [{ "id": "node-a", "version": 2, "groupId": null, "nodeType": "task", "kind": "image", "name": "图片", "position": { "x": 0, "y": 0 }, "size": { "width": 300, "height": 200 }, "status": {}, "connections": { "incoming": [], "outgoing": [] }, "inputs": {}, "content": { "selectedResultId": null, "results": [] } }] } }
  ]
}
```

| 字段 | 类型、条件和约束 | 用途 |
| --- | --- | --- |
| `flowId`、`projectData.id/name`、`name` | 必填字符串；ID 非空 | 核对当前路由与项目归属 |
| `projectData.version`、顶层 `version` | 必填非负整数，0 有效，无前端默认值 | 分别为项目、画布版本 |
| `viewport` | 前端读取快照时不要求；接口若额外返回亦忽略 | 图外壳内部填 `{x:0,y:0,zoom:1}` 以满足结构，页面按节点自适应显示；平移和缩放仅保留在 React Flow 运行态 |
| `nodeList` | 数组，最多 2000 项；每项 `nodeId/flowId/name/data` | 服务端可见卡片包，不是单节点数组；外层无 `version` |
| `data.groupData` | 可选原始组节点对象或 `null` | 组卡的组根；普通卡省略 |
| `data.nodes` | 必填有序原始节点数组，1–2000 项 | 普通卡恰一项；组卡至少一项，成员的 `groupId` 指向组根 |
| `groupData.version`、`nodes[].version` | 原始节点中的非负整数 | 每个逻辑节点独立版本；不从外层卡片补造 |

浏览器先通过 `canvasGroupData.groupDataToGraphNode` 把协议组根转换为无父组的内部节点，再与成员一起校验、投影；保存时通过 `graphNodeToGroupData` 还原组根协议并组包。`FlowResponseDto.data` 的 `CanvasGraph` 只是浏览器适配壳，不能整包传给新接口。`sceneCreationProgress`、`creationOptions`、`canvasActions` 也不属于四个接口的保存字段。

节点序列化只以当前 `data.graphNode` 的完整节点为基线，叠加明确的编辑字段；缺少原 node 时直接报错，不读取 `previous.nodes` 重建。原 node 缺少名称、类型、分组字段、`inputs/content/status/connections/position/size` 容器或必要结果／连接数组时拒绝投影及保存。运行态缺少名称、输入、内容、连接或 `persistedSize` 时也报错，不以 ID 补名称、不生成空结果、不用展示或测量尺寸补协议尺寸。未知的编辑后状态不会转成 idle。`status:{}`、明确的 null/false/0 和接口已有的附加字段保持原值。组根 `groupData` 的附加字段在内部投影及写回时保留，内部空业务容器不写进组壳。保存回执版本仍按下文流程更新。

连线投影只用 `id/role/order` 建立 React Flow 边，但 `connections` 容器和两端引用中的其他服务端字段仍留在节点数据中。未编辑连线直接往返；修改已有连线的角色或顺序时，以节点 ID 匹配原引用，仅覆盖明确编辑的字段；新建连线的角色取来源节点 `kind`，受影响目标入线按顺序从 0 编号并同步两端。删除连线时移除对应引用并重排目标入线；删除对端节点时清理引用，连接容器的其他字段仍保留。新建连线没有原引用可继承。连接结构只检查当前基本字段和图关系，不新增旧边格式识别、转换或兼容逻辑。

本轮 `graphDocument.test.ts` 与 `groupPersistence.test.ts` 覆盖缺原 node／必需字段时拒绝保存，以及节点、连接容器、双端引用和组壳附加字段的投影与写回；连同模板创建、资源导入、卡片包和 Chat 目录共 27 文件／259 项通过。生产预览的 11 个隔离浏览器场景通过。此结果仅验证前端序列化与隔离数据，真实 `nodes/save` 回读仍需登录态联调。

### 元数据与完整卡片包

```json
{"operationId":"019a6b7c-4d2e-7a91-8b35-c4d8e9a2f017","version":6,"name":"新画布名称"}
```

上述是当前前端的 `PUT metadata` 完整请求示例；没有修改名称时不调用该接口。`nodes/save` 如下，`nodeList` **不是**旧的 `nodes`；每项无外层 `version`。此例只展示协议关键字段，实际 `groupData` 与 `nodes[]` 必须是完整节点 JSON，不能只发送组根 `id/version` 和成员 `id/version/groupId`。

```json
{
  "operationId": "019a6b7c-4d2e-7a91-8b35-c4d8e9a2f018",
  "nodeList": [{ "nodeId": "group-a", "data": { "groupData": { "id": "group-a", "version": 3 }, "nodes": [{ "id": "node-a", "version": 2, "groupId": "group-a" }] } }],
  "removeGroups": [{ "id": "old-group", "version": 1 }]
}
```

| 写入字段 | 类型、必填与约束 | 规则 |
| --- | --- | --- |
| `operationId` | UUIDv7 字符串，必填 | 相同写入的不确定结果重试在当前页面内复用同一正文与 ID；浏览器重载后不保留待确认操作 |
| `nodeList` | 必填数组，1–100 项 | 每项 `nodeId` 必须等于组根或普通卡唯一成员的 `id`，`data` 为完整卡片包 |
| `removeGroups` | 可选数组，最多 100 项，每项 `{id,version}` | 解组或把旧组成员全部迁出时，所有成员与删除旧空组必须同批提交 |
| `nodes/delete.nodes` | 必填数组，1–100 项，每项 `{nodeId,version}` | `version` 为已读节点版本，非前端待写版本 |
| `affectedGroups` | 可选数组，每项 `{id,version}` | 删除成员但组仍存在时，精确列出受影响组的已读版本 |
| `groupPolicy` | 可选固定值 `delete-members` | 真删除整组时必须同时列出组与全部成员；解组不能用删除接口 |

节点写入传**当前已确认的 `version`，前端不加一**，适用于普通节点、组根及成员。已存在节点优先使用已确认缓存中的版本，防止撤销快照携带旧版本；手动新建节点沿用模板版本，上传节点沿用 `upload_result.resultData.nodes[].version`，不自造初值。只把持久化内容变化的普通卡加入 `nodeList`；组卡仍提交完整组根与成员，未变普通卡不提交。上传进度占位不参与差量比较。metadata 的画布版本规则不在本次节点协议变更范围内。

保存成功回执采用以下结构；不读取此前讨论的顶层数组或 `currentVersion`：

```json
{
  "code": 200,
  "message": "请求成功",
  "data": {
    "operationId": "01a1f7f6-8a9d-7a5b-a6fc-5a7a5d324bd0",
    "flowId": "ce899efb-e291-5cee-ba8d-46bab77ddd6e",
    "items": [
      { "nodeId": "0310dce5-ca6f-47b2-8caf-68ed0bbeee0d", "version": 2, "isDeleted": false }
    ]
  }
}
```

| 回执字段 | 类型、必填与前端校验 | 处理 |
| --- | --- | --- |
| `data.operationId` | 必填字符串，等于该次冻结请求的 ID，无默认值 | 核对事务身份 |
| `data.flowId` | 必填字符串，等于请求画布 ID，无默认值 | 防止错画布回写 |
| `data.items` | 必填数组 | 按 ID 处理，不依赖顺序 |
| `items[].nodeId` | 必填字符串，不重复，属于本次提交节点或 `removeGroups` | 匹配逻辑节点，组根和成员分别匹配 |
| `items[].version` | 必填非负安全整数，不低于已确认版本，无前端默认值 | 直接覆盖对应节点版本，不推算加一；允许非连续值 |
| `items[].isDeleted` | 必填 boolean，无默认值 | `false` 回写存活节点版本；`true` 只接受本次 `removeGroups` 中的组，不把已删除组恢复为节点 |

前端要求新增、内容变化及成员集合变化的组根有对应回执；完整组包中未变成员可以不返回，保留其原版本。回执先更新已发送内容的缓存和当前画布运行态的 `data.version`、`data.graphNode.version`；仅同步版本，不回填业务字段或新增撤销记录。已有撤销／重做快照也同步版本，撤销业务内容不能退回旧版本。版本字段不参与持久化差量比较，也不触发下一次保存。

每批成功后立即 GET 一次。查询更新已确认缓存及节点版本，不重新装载 React Flow、不恢复视口、不覆盖期间的新编辑。回读节点版本若低于有效回执或缺失本次确认的存活节点，在写缓存前拒绝该快照。后续保存沿用最后确认的版本。已切换画布、已从运行态删除的节点不会被迟到回执恢复。

### 打组、解组、删除时序

[画布 Store](../../src/stores/canvasStore.ts) 的 `ungroupGroupNode` 只接收单个组 ID。工具栏和 Ctrl／Cmd+Shift+G 仅在单独选中一个组时生效。框选同一组全部成员在松手时转为组选中，快捷键不再反查成员归属。手动解组将成员还原为绝对坐标，同步清空节点和边的选中态，一次撤销恢复原图。无有效组或只读时不改选区和历史。删除或拖出成员触发的自动解组只复用结构转换。选区不写入卡片包。

手动解组与保存共用[卡片包差量](../../src/lib/flows/cardBundleChanges.ts)。预计解组后节点超过 100 个且有已缓存组时，先按持久化投影比较完整卡片包，计入待补写连接。需要迁出已保存组的成员且变更超过 100 个卡片包时，提示并保留原图、选区和历史。未保存的新组不单独产生 `removeGroups`。保存时仍按最新基线复核。隔离回执用例覆盖 100 包提交、101 包拦截，模板核对范围见[画布说明](canvas.md#建组和批量复制)。

1. 打组：深拷贝 `templates.group.groupData`，用一次 `createUuid()` 生成的 UUID 设置组根 `id`、外层 `nodeId` 和成员 `groupId`；所选成员保留自身 ID，组内位置为相对坐标。组根不含 `groupId`，模板 `group.nodes` 不作为真实成员。原普通卡被组合卡吸收；一次 `nodes/save` 提交完整组。
2. 增删组成员、跨组移动或组位置/大小变化：重建受影响的全部目标卡包。组根和成员均携带当前版本，前端不自增；成功后按回执 ID 分别更新版本。
3. 解组：把成员改回普通卡并换算为绝对坐标，所有目标普通卡与旧组的 `removeGroups` 必须放入**同一个** `nodes/save` 请求。跨组迁移同理提交目标组与空源组。
4. 真删除普通节点：用 `nodes/delete` 的已读版本；组内成员删除同时带 `affectedGroups`。删除整组须带组、所有成员及 `groupPolicy: "delete-members"`。删除成功后本地移除节点、清理连接引用，并同步受影响组和幸存成员的回执版本；不回读或补存删除连带变化。
5. 单次请求上限：保存最多 100 份卡包，删除最多 100 个逻辑节点。解组跨越 100 份目标卡包时当前实现直接报错，不拆开破坏原子性。

选中已持久化的节点后按 Delete／Backspace，由 `KeyboardShortcuts.tsx` 调用 `canvasStore.removeSelected()`；它移除选中节点、所属连线，以及被选中组的全部成员。`CanvasApp.tsx` 将图变化放进 600ms 防抖队列，`cardBundleSave.deleteMissing()` 对照已读节点 ID 调用 `nodes/delete`，正文含 `operationId` 和每个节点的 `{nodeId, version}`，删除成功后更新本地缓存，不 GET 回读。若被删的是从未写入服务端的新节点，已读基线没有该 ID，因此不发送删除请求；只删除连线不调用节点删除接口，相关节点的连接记录通过 `nodes/save` 更新。组删除与组内成员删除的字段见上表。

四个画布接口均不轮询。自动保存由 `CanvasApp.tsx` 订阅节点、边与画布名，普通图编辑连续发生时合并 600ms 后提交；空任务节点下方操作区的提示词输入、`@` 引用选择、`/` Skill 选择及模型／模式／参数选择仅更新画布草稿和 dirty，不单独启动自动保存。发送文本任务时仍先显式保存画布；其他显式保存或后续普通图编辑也会提交当前草稿。操作区的上游连线、参考节点上传及移除属于图结构编辑，仍进入自动保存。打开／关闭新建节点面板、选中态、DOM 测量以及平移／缩放视角不触发保存。卡片包和名称与已读基线无差异时不发请求；比较持久化节点内容时忽略节点 `version` 与对象键顺序，保留数组顺序的业务意义。原始尺寸投影为展示尺寸但未经用户调整时保留原始 `size`，避免拖动一个节点导致未变节点一同保存。

本次保存时机验证：生产构建通过（保留既有大分包提示），节点定向 Vitest 3 文件／17 项通过；隔离生产预览的 `project-card-studio-smoke.mjs` 11 个场景通过，其中图片节点提示词输入后等待 800ms 不发 `nodes/save`，随后拖动恰保存一次且正文包含草稿。该脚本使用隔离接口，不代表真实服务联调。`npm run typecheck` 被本地未跟踪的 `useChatReferences.test.tsx` 引用已不存在的 `PendingUploadsBar` 阻断，本次修改文件未出现在报错中。当前节点模板直连请求因本机代理无法连接而未取得响应；本次未修改节点字段或投影，仍以仓库现有模板样例核对保存边界。

普通任务节点的尺寸差量以明确的手动调整为依据：`graphNodeToRuntimeData` 将原始尺寸复制到浏览器 `data.persistedSize`；Store 只有收到手动缩放事件才更新它，序列化映射为协议 `size`。图片／视频 DOM 高度即使测得 359，而原始尺寸为 320 或 360，也不构成成员尺寸的持久化变更；普通节点拖动只提交其位置变化，组内移动或成员离组／跨组还会提交受影响组的尺寸变化。测量事件不触发已有组自动包围；点击打组属于显式创建操作，会使用当时测得的可见外框计算并保存**新组**尺寸。该运行态字段、创建适配与撤销规则见[节点尺寸](canvas.md#节点尺寸与文本拖拽)；它不出现在请求的节点字段或 inputs 中。既有 `save → 单次 GET` 与 `delete → 本地确认` 时序不变。

同一画布的自动保存串行：普通节点编辑走 `nodes/save → GET /flows/{id}`，超过 100 个普通卡包时每批均为 `save → GET`。失败会停止后续批次，已成功批次不会重发。回读期间的新编辑留在运行态，下一轮重新比较并仅保存剩余差量。单纯删除走 `nodes/delete`；清理已删除节点的两端引用、将不足两人的受影响组解散并保持幸存成员的绝对坐标，都在本地缓存完成，不触发补充 save。如果同一防抖窗口还改了其他节点，独立编辑继续走自己的 `save → GET`，不会因删除而被误标为已保存。

删除的服务端持久化前提：删除接口负责连线和组结构的清理，前端仅同步同一删除造成的展示及缓存变化，不通过 save 补写。当前 Swagger 确认“维护组成员结构”，但未明确连线清理、单成员组自动解散的全部细节；本次隔离验证覆盖前端请求边界，真实服务这两项行为仍需联调。删除回执 `items[]` 中的 `version` 用于推进实际变化节点，`isDeleted` 同步移除业务节点或结构组，不自行推算节点版本。回执没有顶层画布版本：仅删除时不查询；以后另行修改画布名称时才按需先查询版本，再 PUT metadata。同轮改名、改节点仍先 metadata，再 `save → GET`。

首次进入、用户切换画布或首次加载失败后的显式重试各按事件读取。`silentSaveProject` 仍供聊天媒体确认和执行器显式等待落盘；画布上传结果只通过图订阅进入自动保存队列，不额外显式请求保存。没有手动保存和刷新画布按钮。

失败处理区分写入与回读：写入结果不明确时不查询，保留冻结的完整正文和 UUIDv7；下一次编辑或业务显式等待保存时，先用原正文和 `operationId` 确认该事务，再计算新差量。明确拒绝的 4xx（如参数 422；不含 408、409、429）释放无效请求，允许用户修正内容后提交新操作。成功回执格式、身份或条目不合法时，不猜版本、不重放成功写入；执行本轮应有的单次 GET 后提示回执协议错误。save 成功、GET 失败时提示“节点已保存，但画布同步失败”，保留已回写的有效回执版本和待确认阶段；下一次事件只补查，不重复 save 或增加版本。失败不安排定时重试，任务结果与连接标记的处理见[单窗口任务回写与连接保存](#单窗口任务回写与连接保存)。409 冲突冻结当前基线，直到用户重新进入画布获得新快照后再编辑；不自动查询或覆盖冲突。浏览器重载不保留待确认事务。


## 源码与验证

2026-11-24 连线保存专项：`cardBundleSave.test.ts` 的“连线、改接、断线的两端字段经保存请求和回读保持一致”通过真实 Store、图序列化和保存协调函数，模拟写入及 GET，逐步断言两端 ID、来源 kind 角色和从 0 开始的入线序号；包含断开第一条入线后的剩余序号、换来源与换目标、重连和两种断线入口。每次编辑恰好一次 save 和一次 GET，回读重新加载后字段一致。该专项通过；同文件完整运行另有 13 项回执／版本／错误文案预期失败，本轮未调整这些协议测试或生产逻辑，不能据专项结果宣称完整保存回归通过。测试文件仍受仓库忽略规则管理；没有真实后端写入。

- [卡片包接口](../../src/api/flows.ts)、[差量保存](../../src/lib/flows/cardBundleSave.ts)、[图投影](../../src/lib/flows/flowGraphAdapter.ts)、[画布协调](../../src/page/canvaspage/CanvasApp.tsx)。
- [内联子流程](../../src/page/canvaspage/flows/SubflowEditor.tsx) 只回写所属节点，随后由画布自动保存。旧流程库、手动版本、回滚和整图 `/flows` 写入口已移除；四接口没有替代的历史版本能力。
- 定向测试：`src/lib/flows/cardBundleSave.test.ts`、`src/api/flows.test.ts`、`src/api/acCanvas.test.ts`、`src/api/projectVersion.test.ts`；项目浏览器脚本 `scripts/project-card-studio-smoke.mjs` 验证拖动后自动保存及重新加载。线上节点模板接口本次因网络连接失败未取得当前响应；节点字段沿用已有模板说明核对，真实节点写入还需登录态联调。
- 本次无效保存与删除回归：`CanvasApp.tsx` 只比较实际进入卡片包的运行态字段，节点组件挂载时补充的 `systemPrompt`、React Flow 的 DOM 测量、面板开关和平移缩放均不触发保存；画布查询夹具可省略视口，`saveCanvasCardBundles` 的视口差异不进入 metadata，改名时只提交 `name/version/operationId`。定向 Vitest 7 个文件／76 项通过，生产预览 `scripts/project-card-studio-smoke.mjs` 的 8 个场景通过；其中已有节点初次加载、打开关闭新建节点面板、缩放后均断言零画布写请求，真实拖动仍产生节点保存；选中该节点按 Delete 后断言一次 `nodes/delete`、已读版本、无空卡包写入和当时的删除回读（本次已改为删除后零 GET）。真实接口未联调。
- 接口迁移验证：排除需独立服务的 `scripts/`、`tmp/` 及用户已有 `.worktrees/` 后，Vitest 80 个文件、679 项通过。移除定时重试后重跑 `npm run typecheck`、`npm run build`、`git diff --check` 与生产预览项目浏览器脚本，8 个场景均通过；本轮未重复执行全量 Vitest。构建仍提示部分分包超过 500 kB；这些结果不代表真实资产服务写入验收。
- 历史节点移动验证（以下“零 GET”为当时策略，已由本次规则替代）：`src/lib/flows/cardBundleSave.test.ts` 覆盖连续两次节点移动的版本递增和零 GET、两个普通节点只改一个时仅提交该卡片包，以及同轮改名、改节点时先写 metadata 且 `nodes/save` 后零 GET；`graphDocument.test.ts` 覆盖旧尺寸投影后未编辑节点保留原始 `size`，真正调整尺寸仍保存新值。生产预览 `scripts/project-card-studio-smoke.mjs` 的 8 个场景通过，双节点页面拖动断言 `nodeList` 仅含被拖动节点、恰一次 `nodes/save`、零 metadata 写入、画布 GET 次数不增加。`npm run typecheck`、定向 Vitest 两文件 47 项和 `npm run build` 通过；构建有既有大分包提示。以上使用隔离回执与登录夹具，未核对真实资产服务写入，也未取得当前登录态节点模板响应。
- 本次保存／删除时序：`cardBundleSave.test.ts` 扩展覆盖每次保存后的单次回读、GET 失败只补查、回读期间新编辑、分批顺序、删除连接清理／自动解组／回执版本与混合编辑；`project-card-studio-smoke.mjs` 改为断言双节点画布只提交被拖动卡包且成功后 GET 增加一次，删除后 GET 不增加。通过 Chrome 核对当前资产服务 `/openapi` 的删除请求与回执字段；节点模板同路径匿名访问返回 HTTP 401，沿用用户提供的模板样例、`canvas-config.md` 与 `src/api/canvasConfig.ts` 核对，未改变节点字段格式，不宣称已核对当前登录态模板。
- 本次实际验证：`npm run typecheck` 通过；`node node_modules/vitest/vitest.mjs run src/lib/flows/cardBundleSave.test.ts src/page/canvaspage/graphDocument.test.ts --exclude '**/.worktrees/**'` 两文件共 57 项通过，含明确参数拒绝后修正正文重试；最终 `npm run build` 通过（仍有既有大分包提示），生产预览 `node scripts/project-card-studio-smoke.mjs` 的 8 个隔离场景通过；修改范围的 `git diff --check` 通过。没有执行真实服务写入；`cardBundleSave.test.ts` 按仓库现有规则作为被 Git 忽略的本地测试保留，浏览器回归脚本为已有跟踪文件。

- 2026-11-20 节点版本协议更新：请求保留当前版本；响应使用用户最新提供的 `data.operationId/flowId/items[].{nodeId,version,isDeleted}`。新增确认阶段与运行态版本同步，源码入口包括 `cardBundleSave.ts`、`flowService.ts`、`canvasStore.ts`、`CanvasApp.tsx`。当前节点模板匿名请求返回 401，结构依据已有真实样例与 `src/api/canvasConfig.ts`，未取得当前登录态模板；没有对真实服务执行写入。
- 本轮最终验证：`npm run typecheck`、生产构建及修改范围 `git diff --check` 通过；定向 Vitest 5 文件共 90 项通过，覆盖原版本请求、乱序／非连续回执、身份和条目校验、GET 失败只补查、旧快照拒绝、撤销重做及图片／视频尺寸差量。生产预览 `project-card-studio-smoke.mjs` 的 10 个隔离场景通过，包含文本、图片、视频单节点移动和删除；回执版本采用非连续值验证前端不推算版本。构建仍有既有大分包提示；测试使用模拟接口，不等于真实服务联调。新增／修改的本地 `*.test.ts` 文件仍按仓库规则被 Git 忽略，未强制纳入版本控制。

## UUID 组根协议与内部父组边界

依据用户 2026-11-21 提供的当前组模板截图，两个建组入口（框选与按 ID 批量建组）统一深拷贝组模板。组名序号仍用于显示“组 1”等名称，不能作为组 ID；成员 ID、业务内容及当前版本保持不变。组根和成员均不预加版本。保存后的回执确认仍将组壳转换回内部图，以剥离仅供图算法使用的空业务容器。

| 字段 | 类型、必填与来源 | 约束 |
| --- | --- | --- |
| `groupData.id` | 必填 string，创建时生成 UUID | 只生成一次；保存、重试及后续组修改复用 |
| 卡片 `nodeId`、成员 `groupId` | 必填 string | 均等于组 UUID；成员自己的 `id` 不变 |
| `groupData.nodeType/kind` | 必填 string | 都是 `group`，来自组模板 |
| `groupData.source` | 必填 string | 原样保留模板值，当前样例为空字符串 |
| `groupData.version` | 必填非负安全整数 | 创建沿用模板 0，更新用已确认版本，回执按 ID 覆盖 |
| `groupData.name` | 必填 string | 实际组名；未指定名称使用现有“组 N”命名 |
| `groupData.position` | 必填 `{x:number,y:number}` | 有限数值，组在画布上的绝对坐标 |
| `groupData.size` | 必填 `{width:number,height:number}` | 有限数值，由实际组包围布局或用户手动尺寸产生；模板 null 必须实例化 |

协议组根只包含上述模板字段，不含 `groupId`；`status/connections/inputs/content` 也不属于组根请求。`CanvasGroupTemplate` 定义模板可空占位，`CanvasGroupData` 定义实际接口组根，`GraphNode` 继续表示浏览器内部图。内部组根也不含 `groupId`，React Flow 组根无 `parentId`；普通成员内部 `groupId` 与运行态 `parentId` 指向组 UUID。内部图为组根建立空业务容器，仅服务图算法，保存时剥离，不补造接口数据。

查询核对 `groupData.id === nodeList[].nodeId`、组根不含 `groupId`，并检查所有成员的 `groupId` 均指向组根；带已退役字段的旧组根会被拒绝。内部父组校验继续禁止组嵌套。解组仍同次提交普通卡和 `removeGroups`，删除仍只调用 delete；每批 save 成功回写 `items[].version` 后查询一次。

源码入口：`src/page/canvaspage/canvasGroupData.ts`、`canvasConfigRuntime.buildGroupNodeData`、`canvasStore.addGroupForSelection/createGroupForNodeIds`、`src/api/flows.ts`、`cardBundleSave.ts`。本次组根字段调整依据用户 2026-11-21 提供的当前模板截图；直连节点模板 GET 被本机代理拒绝，未取得当前登录态完整响应，也未执行真实服务写入。

本轮验证：6 个定向测试文件共 93 项通过，包含两个建组入口的真实 Store → 请求 → 回执 → 查询 → 解组往返，以及组内图片编辑和显式组框尺寸变化；`npm run typecheck`、生产构建通过。`project-card-studio-smoke.mjs` 的 11 个隔离场景通过，新增图片／视频打组、浏览器重载及解组场景，断言 UUID 共用、成员 ID 不变、版本不自增及无重复保存。修改范围 diff 空白检查通过。构建仍提示既有大分包；这些结果不代表真实后端写入验收。新增 `groupPersistence.test.ts` 依照仓库规则被 Git 忽略，未强制添加。

组根 `groupId` 删除回归：`npm run typecheck` 通过；定向 Vitest 5 文件共 104 项通过，覆盖组根字段缺席、旧字段拒绝、建组、保存、回载、组内编辑及解组；`npm run build` 通过，生产预览 `project-card-studio-smoke.mjs` 的 11 个隔离场景通过，其中组场景断言保存正文的组壳没有 `groupId`、成员仍指向组 UUID。构建仍提示既有大分包；隔离脚本不代表真实后端验收。

## 多组编辑的布局与保存范围

`canvasStore.onNodesChange` 按事件收集布局受影响组，不再在任意拖动结束时遍历调整所有组。纯整组拖动只改变组根位置，保留成员相对坐标、组根手动尺寸及其他组。成员拖动结束收集旧父组与新父组；无论仍在原组、实际离组还是跨组，受影响组都按当前成员的可见外框重新包围，重算后的组根 `style.width/height` 进入该次保存。成员手动缩放仅收集所属组。跨组后源组不足两个成员时仍按既有规则解散，目标组正常调整，其他组保持原布局。

已有组的归属命中和非拖动组包围计算使用 `getNodeSizeForGroupLayout`：普通成员先读取 `data.persistedSize`，其次原始 `graphNode.size`，本地尚无原始数据时使用显式布局尺寸；图片／视频还要与当前结果的渲染尺寸逐维取较大值。组根优先显式组框 `style.width/height`。纯 DOM 测量事件不触发组布局或保存。**成员拖动结束是例外**：组内移动、离组和跨组的受影响组改用 `getNodeSize` 读取已渲染成员的 `measured` 外框，Entity 的动态高度与结果尺寸缺失的竖图都能被组框包住。两个打组入口也使用与框选相同的 `getNodeSize`，按成员可见边界加现有组边距确定组根 `position/size`；这两类显式操作产生的组根尺寸随 `nodes/save` 写入 `groupData.size`，成员协议 `size` 不变。用户手动调整组根尺寸时，同时更新持久化尺寸及显式组框，不再立即被自动包围覆盖。

组框几何计算集中在 [groupFrame.ts](../../src/page/canvaspage/utils/groupFrame.ts) 的 `calculateGroupFrame`。[框选预览](canvas.md#建组和批量复制)、批量加号与画布 Store 共用这套计算。输入为同一坐标系的成员矩形 `{x,y,w,h}`，返回成员外接框加左右各 53、上下各 20 个画布单位的边距，组框最小为 160×90。空集合或非有限边界返回 `null`。左右边距包含 `HANDLE_HORIZONTAL_OFFSET` 的 20 单位外移量、`TaskNodeHandles` 的 26 单位加号热区半宽，以及热区外的 20 单位留白，隐藏端口时也保留相同边距。仅选普通成员时沿用上述边距。选中一个或多个组壳时合并已有组框，只有额外选中的组外节点需要计算留白。多选预览、框选打组和按 ID 建组传画布绝对坐标，已有组自动适配及单组整理传成员相对坐标，再由调用处换算组根位置。成员尺寸来源、已有组 `fit/contain` 策略和保存时机仍由各调用处决定。此函数不处理协议字段或触发保存。

加号包围修复只调整浏览器组框几何，沿用组根 `position/size` 保存和成员相对坐标补偿。按 `src/api/canvasConfig.ts` 与[模板核对依据](canvas-config.md#画布节点结构核对依据)检查已有 group、text、image、video、Entity 样例：组壳仍是 `groupData`，任务的类型、来源、归属、状态、连接、输入与内容结构保持原样，不向节点写入端口数据。2026-11-24 请求当前 `node-templates` 时被本机代理拒绝（HTTP 000），未核对当前登录态响应；验证范围为已有样例的布局与保存回读。

本次加号修复验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 通过；运行 `canvasStore.grouping.test.ts`、`groupPersistence.test.ts` 共 35 项，34 项通过，剩余存量用例“组根投影不验证或清理接口字段”向组壳传 `groupId`，与未修改的 `canvasGroupData.ts` 校验冲突。同步调整两文件中的左右边距和保存宽度断言；后者是受现有忽略规则排除的本地测试。基于 `project-card-studio-smoke.mjs` 的组场景做临时定向浏览器检查，使用独立 Edge、开发服务和隔离接口：实际打组、保存、刷新通过，50%／100%／150% 缩放下四个可见加号的完整热区均在组内，最小留白换算为画布坐标是 20px，无页面异常。未运行生产构建或全量测试，不代表真实后端联调。

本次抽取验证：`canvasStore.grouping.test.ts` 与 `groupPersistence.test.ts` 共 30 项通过，新增单组整理用例检查最小组框及成员绝对位置；`npm run typecheck`、`npm run build`、`git diff --check` 通过。生产预览的 `project-card-studio-smoke.mjs` 11 个隔离场景通过，包含打组、保存和刷新。构建仍提示既有大分包；匿名 `node-templates` GET 返回 401，未核对登录态最新响应或真实后端写入。

成员拖动结束先用 `getNodeAbsRect` 取得**整个可见卡片外框**，与重算前的原组 `style` 组框比较：两框仍有正面积重叠就保留原 `parentId`，即使卡片中心已越界或落入另一个组；边缘恰好接触、四边不再相交时才视为完全离开。完全离组后才按原有协议尺寸中心规则选择**其他**目标组，原组不再参与候选，避免旧协议中心把节点吸回；无目标组则成为独立节点。归属确定后再重算旧／新组外框，保持卡片画布绝对位置；源组不足两名成员时按既有规则解组。此规则只改变 React Flow 归属判定和相应卡片包保存范围，不新增接口字段。

竖向媒体节点修正：已有组的图片／视频包围计算由当前选中结果的 `width/height` 经 `getNodeRenderMetrics` 推导，再与原始／手动尺寸逐维取较大值；成员协议 `size` 仍保持原值。新建组直接采用框选时已渲染的节点外框，因此结果宽高为 `null` 时也能以实际可见高度生成并保存组框；尚未测量的节点沿用 `getNodeSize` 的布局回退值。加载已有短组框、切换结果及完整结果回写时仍只向外扩张不足的边界，不收紧手动留白；移动组框左／上边界时同步抵消成员相对坐标，保持画布绝对位置。组框显式 `style.width/height` 进入后续保存，不把 DOM 尺寸回填到素材结果或成员协议 `size`。没有新增节点字段。当前模板 GET 被本机代理拒绝，字段依据用户提供的当前组模板截图、已有媒体结果样例及 `src/api/canvasConfig.ts`、`src/page/canvaspage/canvasContent.ts` 核对，尚未用登录态接口验收。

本次组框验证：类型检查和生产构建通过；定向 Vitest 3 文件共 62 项通过，覆盖竖图建组、旧短组加载、选中结果切换、完整结果回写及原有手动尺寸；生产预览 `project-card-studio-smoke.mjs` 的 11 个隔离场景通过，组场景使用已解码的 400×800 竖图，直接比较真实 DOM 中图片和组线框的下边界，建组与刷新后均被包住。首次浏览器复跑在无关的首页等待处超时，第二次完整复跑通过；隔离接口不代表真实登录态服务验收。

框选实测尺寸打组复验：`canvasStore.grouping.test.ts` 和 `groupPersistence.test.ts` 共 22 项通过，覆盖两种打组入口及组包保存／回读；`npm run typecheck`、`npm run build` 通过，构建仍有既有大分包提示。生产预览 `project-card-studio-smoke.mjs` 的 11 个隔离场景通过：组场景把结果 `width/height` 设为 `null`、图片本身解码为 400×800，确认竖图在组框内、首次 `nodes/save` 的 `groupData.size` 等于渲染组尺寸，刷新后没有重复保存。`git diff --check` 通过。当前匿名 `node-templates` GET 返回 401，未验证登录态最新模板或真实服务写入。

成员拖出组框回归：三成员组中拖出一名成员时，旧实现把剩余竖图的 600 高可见外框按 360 高协议回退计算，组框得到 400 高；改为在这次成员归属变化后按实测外框重算，组框为 640 高（含上下各 20 的组边距），保存前图投影中的组根 `size` 同为 740×640，成员协议 `size` 保持 320×208。`canvasStore.grouping.test.ts` 与 `groupPersistence.test.ts` 共 23 项通过，覆盖离组后保留两名成员、两人组自动解散、跨组与纯测量不保存；`npm run typecheck`、`npm run build` 和 `git diff --check` 通过，构建仍有既有大分包提示。当前匿名模板 GET 返回 401，未进行登录态接口验收，也未执行真实浏览器拖出操作。

组内 Entity 移动回归：两个实测高 520、协议高 240 的 Entity 仍留在原组时，旧算法把组框算成 990×320；拖动结束后按可见外框计算为 990×600，保存前图投影的组根 `size` 同步为 990×600，成员原始 `size` 仍为 420×240。定向 Vitest 2 文件共 24 项通过，包含纯测量零保存、组内移动只保存所属组、离组及跨组；`npm run typecheck`、`npm run build`、`git diff --check` 通过，构建仍提示既有大分包。生产预览 `project-card-studio-smoke.mjs` 的 11 个隔离浏览器场景通过，组场景真实拖动组内成员后确认已解码竖图仍在 DOM 组框内，`nodes/save` 的 `groupData.size` 等于渲染组尺寸，回读无重复保存。`groupPersistence.test.ts` 在本地受 `.gitignore` 忽略，另有已跟踪的 `canvasStore.grouping.test.ts` 覆盖本次 Entity 回归；未做登录态 Entity 浏览器拖动和真实后端写入验收。

完整离组判定复验：`canvasStore.grouping.test.ts` 与 `groupPersistence.test.ts` 共 29 项通过，覆盖卡片仍有 20px 重叠、恰好接触、从左侧完全离组但旧协议中心仍在原组、重叠期间进入另一组中心、完全离组后转入目标组、两人组解组及绝对位置保持。`npm run typecheck`、`npm run build` 通过，构建仍有既有大分包提示。生产预览 `project-card-studio-smoke.mjs` 的 11 个隔离场景通过，真实鼠标将成员中心拖出原组但保留 20px 可见重叠，组仍存在且 `nodes/save` 中该成员 `groupId` 保持原组。匿名模板 GET 返回 401，尚未用登录态 Entity 和真实后端写入验收。

| 操作 | 自动调整布局范围 | 保存范围 |
| --- | --- | --- |
| 拖动整组 | 不重算包围框，只改该组位置 | 该完整组包 |
| 组内成员移动或手动缩放 | 拖动结束按可见尺寸重算该组；手动缩放沿用协议尺寸 | 内容确有变化的所属组包 |
| 成员离组或跨组 | 源组和目标组按实际可见成员尺寸重新包围 | 两个实际变化组包；源组解散时包含迁出普通卡和 `removeGroups` |
| 普通节点移动且未入组 | 无 | 该普通节点 |
| DOM 测量 | 无 | 不保存 |

读取服务端组保持其手动尺寸；只有独立的显式全图布局操作可以要求调整全部组。卡片差量、版本请求与回执、每批 save 后单次查询、删除不查询和事件触发重试均未改变。`groupPersistence.test.ts` 使用三个手动留白组，覆盖整组拖动、图片／视频成员缩放、巨大伪测量、成员移动、跨组及源组解散，并通过真实序列化／接口封装断言仅预期卡包被保存、请求版本不自增、回执更新正确、再次保存没有请求。

本轮多组修复验证：6 文件／100 项定向测试通过，最终受影响组收集写法另复验 2 文件／17 项通过；类型检查和生产构建通过。生产预览 `project-card-studio-smoke.mjs` 的 11 个隔离场景全部通过，其中组场景新增两个手动留白组，真实拖动 A 后断言只提交 A、A 尺寸不收紧、B 的完整卡包不变、save 后仅一次 GET、无重复保存。测试使用模拟后端版本回执，不等同真实服务验收；构建仍有既有大分包提示。修改范围空白检查通过，测试文件继续遵循现有 Git 忽略规则。

## Entity 的空状态保存

`GraphNode.status.state` 接受 Entity 转换响应明确返回的 null，`graphNodeToStatus` 不将它替换为 idle 或 success。未修改状态时，`fromReactFlowGraph` 使用原始节点状态；完整 content.results、selectedResultId:"" 和可空 size 保留。React Flow 的实际布局位置按既有规则进入保存节点，不能用外框改写媒体像素元数据。来源及三份样例往返验证见[完整转换节点](canvas-resource-flow.md#2026-11-21-entity-空状态与完整转换节点)。

## 当前节点复制、编辑与整节点响应

序列化保留 position 的附加字段；组手动调整尺寸保留原尺寸容器附加字段。连线 role/order 必须由当前协议或用户新建连线操作明确提供，保存时不补空字符串／null。现有连接容器缺失时报错；显式上传占位不参与同步。

复制先为全部节点分配 ID，再映射父组和所复制的节点引用，避免子节点先出现时丢失父组。双端引用附加字段保留；用户复制产生新身份，但不补造版本。当前格式文件导入同样保留完整状态，不再清空 status 后导致保存状态回退。整节点接口响应共用 `replaceNodeFromServer`，不经过输入、生产阶段或审批状态归一化；具体完整响应要求见[执行说明](runner.md#完整任务节点写回与接口缺口)。

本轮节点流转回归、构建及真实接口核对范围见[严格节点复核验证](canvas-resource-flow.md#本次严格节点复核验证)。

## 文本节点正文与非协议字段清理

文本节点编辑仅保存 `inputs.prompt`（可选 string，无统一默认值；用户清空保存空字符串），字段来源见[画布配置接口](canvas-config.md#画布节点结构核对依据)及 `src/api/canvasConfig.ts`。富文本编辑器的 JSON 仅为组件临时状态，没有持久化字段。

`flowGraphAdapter.projectCanvasGraph` 将清理后的文本节点放入原图缓存，`normalizeGraphFlowDto` 返回同一清理后的原图；`graphNodeToRuntimeData` 清理运行态投影，`fromReactFlowGraph` 在保存出口再次删除节点顶层和 inputs 内旧的 textDocument，防止旧快照与原图合并重新发送该字段。不解析旧文档、不回填 prompt，也不删除其他服务端扩展字段。局部数据示例为 `{"kind":"text","inputs":{"prompt":"编辑后的正文"}}`，完整身份、状态、位置、尺寸与结果沿用接口节点。

图文档定向测试覆盖旧字段加载、缓存、模拟旧快照保存及重载；本次适配器、画布服务和卡片保存现有测试 44 项通过，其他文本相关定向测试 92 项通过。类型检查仍有既有测试导入 PendingUploadsBar 缺失的错误。本次模板接口返回 401，未核对当前响应；真实后端 save 未联调。

## 分组撤销测试的快照一致性

分组编辑的测试夹具须与实际提交后的图一致：`edges` 与两端节点 `connections` 先通过现有同步函数对齐，再写入 Store。撤销和重做恢复快照，不负责从不一致测试输入补造引用。本次修正分组夹具，核对删除成员导致自动解组后的绝对位置、幸存连线，以及撤销→重做→再次撤销的完整节点和边恢复。验证边界见[画布回归说明](canvas.md#端口可见性与分组撤销回归)。

封装后的生产浏览器回归通过页面按钮执行新增撤销重做，以及分组成员删除→撤销→重做→再次撤销，逐次比较节点身份、父组、绝对坐标、连接引用与展示边，确认历史操作不触发新增聚焦。采用真实 Store 与生产编译模块，正文和鉴权使用隔离夹具，详见[生产浏览器验证](canvas.md#封装后的生产构建与浏览器验证)。


## 新增入口复核补充（2026-11-25）

只选组框复制也包含全部直接成员和内部边；跨组单独复制成员先转为世界坐标，避免把不同父组的局部坐标混用。复制建立新版本 0 并清除原 Job／执行身份，生成中副本不跟随原任务回写。上传与 Job 结果同步各历史快照，保留快照布局和可撤销输入；重做在途 Job 时续接查询，恢复本身不追加历史。字段和范围见[入口全面复核](canvas-node-placement.md#新增入口全面复核与修复2026-11-25)。
