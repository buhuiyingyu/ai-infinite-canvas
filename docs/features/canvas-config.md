# 画布配置接口接入

## Skill 模板字段核对（2026-12-14）

本轮已请求当前 `/imagestudio/imgapi/v1/canvas/config/node-templates`，直连返回 HTTP 401，未取得登录态响应。依据用户附件 (6) 的“画布节点生成与模板”，`CanvasTemplateNode.inputs.skill_refs` 声明为 SkillRef 数组，空模板为 []；旧完整 skills 仅在图适配边界迁移。以已有节点样例核对 text/image/video/audio 的 inputs，node_type/kind/source/group_id/position/size/status/connections/content 和结果字段保持原结构。

字段定义、交互、迁移边界及本轮验证统一见 [Skill 内联单选与范围](skills.md#skill-内联单选与范围2026-12-14)。

## 积分预估字段（2026-12-11）

`CanvasConfigData` 新增必填 `estimate_parameter_keys: { config: string[]; calculate: string[]; other: string[] }`，复用目录 store 的配置响应。config 动态筛选当前模型／模式已有参数；calculate 按确认业务组装四项必填统计值，并于 2026-12-16 增加可选 reference：直接累加入线视频所选结果的 duration_seconds，不去重，全部缺失或 null 时省略字段；other 不消费。字段表、请求示例和当前接口 401 的核对限制见[节点预估积分](node-credit-estimate.md)。存量配置测试夹具已补齐该字段；不为线上缺失字段补默认配置。

## 移除字段校验时的节点核对（2026-12-07）

本轮再次请求 `/imagestudio/imgapi/v1/canvas/config/node-templates`，本机代理拒绝连接，HTTP 000，未取得当前在线响应。核对依据为 `src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 与[三接口对照](canvas-image-node-interface-comparison.md)。

普通节点、结果、参数和连接不再逐字段检查；保留已知协议的静态声明、节点与结果身份、图关系及保存保护。text/image/video/audio/entity/group 的字段名、上传／转换与运行态／持久化边界不变，不新增默认值或混用 Entity 与普通结果。类型声明及下文协议表不代表运行时强校验，也不代表已与当前接口完成核对。验证见[依赖移除说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。

## 下划线协议迁移（2026-12-03）

模板节点直接读取 node_type、group_id、status.job_id、inputs.media_inputs、content.selected_result_id 及结果下划线字段；组模板改读 group_data。只保留音频参数映射和人脸审核双命名。新建继续清空模板占位并使用模型目录明确默认值，真实节点不补模板字段。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 配置联动测试对齐（2026-12-03）

`src/stores/canvasConfigTransitions.test.ts` 中的模型夹具声明默认 `aspect_ratio: '1:1'`，空白模板中的 `aspectRatio: null` 只是占位；创建后的断言改为目录默认值，继续验证连线、改接、断线、上游结果变化及撤销重做不擅自改写参数。显式选择 `4:3` 的保留、结果回写不增加历史等断言继续保留。

文本结果夹具改用 `content.selectedResultId/results`，覆盖所选 HTML 正文、清空后不借用其他历史结果或生成提示词、无效所选 ID；不恢复顶层 `text/textDocument/textResults`。真实 Try 组件验证另见 [节点动作测试](node-actions.md#try-组件测试对齐2026-12-03)。本轮仅修改测试，依据现有协议类型与说明；当前节点模板 GET 返回 HTTP 401，未取得最新响应，不能据此声称已完成真实接口核对。执行结果见 [测试修复验证](../engineering/requests.md#过时测试修复验证2026-12-03)。

## 请求路径简化（2026-12-03）

`src/api/canvasConfig.ts` 删除内部 `BASE` 拼接：`getCanvasConfig` 直接声明 `/imagestudio/imgapi/v1/canvas/config`，`getCanvasNodeTemplates` 直接声明 `/imagestudio/imgapi/v1/canvas/config/node-templates`。两者继续使用现有 `request` 与 `baseURL: ''`，返回原始 `{code, message, data}`；沿用鉴权和菜单头，不增加请求层或更改配置及节点模板字段。

测试核对两个完整路径不叠加 `/api` 且保留原信封；当前节点模板请求返回 HTTP 401，未取得最新响应。现有节点类型和说明未调整，实际验证范围及画布联动存量失败见 [API 清理验证](../engineering/requests.md#验证范围)。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

## 组与多选顶部操作条

普通节点按 `node_types[].slots.toolbar` 引用 `scope: "node"` 的动作。单组使用 `selection_slots.single_group`，选中至少两个组壳时使用 `groups`（允许同时选中成员），多组只保留首个有效的 `add_group_to_chat`，缺失时使用默认会话按钮。其他多选框使用 `nodes`。这三个槽位都按 `action` 和 `scope: "group"` 匹配动作，不跨槽位借用按钮。下面是约定的配置节选。

```json
{
  "actions": [
    { "id": "add_group_to_chat", "label": "添加到会话框", "scope": "group", "placement": "action", "type": "action", "icon": "message-circle-plus" },
    { "id": "group_selection", "label": "打组", "scope": "group", "placement": "action", "type": "action", "icon": "layout-grid-add" },
    { "id": "ungroup_node", "label": "解组", "scope": "group", "placement": "action", "type": "action", "icon": "layers-difference" }
  ],
  "selection_slots": {
    "nodes": [{ "action": "add_group_to_chat", "label": "添加到会话框" }, { "action": "group_selection", "label": "打组" }],
    "groups": [{ "action": "add_group_to_chat", "label": "添加到会话框" }],
    "single_group": [{ "action": "add_group_to_chat", "label": "添加到会话框" }, { "action": "ungroup_node", "label": "解组" }]
  }
}
```

| 字段 | 类型与必填条件 | 约束 |
| --- | --- | --- |
| `selection_slots.nodes / groups / single_group` | 必填对象数组，各自可为空 | 顺序决定排列。没有可用按钮时按下表展示前端默认项。打组限可建组的节点多选，解组限单组选中 |
| 槽位项 `action / label` | 必填字符串 | `action` 引用动作 ID，`label` 非空显示文字，空串请求纯图标并以动作名称提供可访问名称。图标不可用时保留该文字 |
| 槽位项 `divider_before` | 可选布尔值 | 仅非首项显式传 `true` 时显示分隔线 |
| `actions[].id / label` | 必填字符串 | 上述三个 ID 分别绑定选区会话、打组、解组。普通节点会话仍为 `add_to_chat` |
| `actions[].scope / placement / type` | 必填字符串 | 上述三个动作分别取 `group`、`action`、`action` |
| `actions[].icon` | 可选字符串，无默认值 | 传递原名，不改大小写、连字符或下划线，不按 ID 补图标，菜单不追加箭头 |

[组工具条](../../src/page/canvaspage/nodes/GroupNodeActionToolbar.tsx)优先读取当前槽位，按动作 ID 和作用域匹配，过滤不适用或未注册的动作。未注册的动作在开发环境按作用域和 ID 仅警告一次。只要有一个可用动作，就保留接口指定的顺序、文案、图标和分隔线，不追加默认项。只读、执行中等临时禁用状态不触发回退。

配置尚未就绪、槽位缺失或为空、过滤后无可用动作时，[resolveGroupToolbarActions](../../src/page/canvaspage/nodes/action/resolve.ts) 按选区使用以下默认按钮。示例响应 `34daddd30bef` 的单组槽位引用节点级 `add_to_chat`，其余两个槽位为空，因此三种选区都使用默认组合。有效配置到达后，当前工具条随之更新。

| 选区 | 默认按钮（从左到右） |
| --- | --- |
| 单独选中一个组 | 添加到会话框、解组 |
| 多选未入组的普通节点，允许打组 | 添加到会话框、打组 |
| 同组、跨组、组内外混选或多组 | 添加到会话框 |

默认项只提供浏览器展示信息，三个动作仍由 `resolveGroupActions` 按 `add_group_to_chat`、`group_selection`、`ungroup_node` 绑定执行模块。普通节点工具条和 Try 不参与回退。

本次配置和节点模板 GET 均返回 HTTP 401。按 `src/api/canvasConfig.ts`、[模板核对依据](#画布节点结构核对依据)和[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对 text、image、video、audio、entity 与组壳的结构。工具条只在浏览器内解析配置与默认组合，不修改节点类型、来源、组归属、定位、尺寸、状态、连接、输入、结果与保存协议。旧样例中的输入字段不参与工具条解析。

## 接口图标统一使用 Tabler 名称

画布配置的节点类型与动作 `icon` 按用户确认的协议使用 Tabler 的连字符名称，例如 `align-left`、`photo`、`writing`、`star-filled`，不是图片 URL、SVG 文本或前端业务别名。`src/components/TablerIcon.tsx` 使用已安装 `@tabler/icons-react` 自带的 `dynamic-imports.mjs`，以接口原名调用对应加载器，只在组件需要时加载单个图标模块；不再导入整库命名空间或转换成 PascalCase。没有手写逐项映射、业务别名或额外白名单，名称范围来自官方加载表并随包版本变化；数字相关图标使用表中的 `number-123`、`auth-2fa` 等正式名称，不自行兼容旧导出别名。

`useTablerIcon` 在组件挂载／名称改变时请求图标，同名实例共用进行中的请求和成功缓存；名称切换立即停止展示旧图标，旧请求完成或组件卸载不会覆盖当前展示。缺省、空串、官方表中不存在的名称、加载中或失败时不显示图标，也不请求任意外部 URL。失败移除应用请求缓存，后续挂载或切回该名称可重新调用加载器，不自动循环重试。节点类型容器在图标就绪后显示；工具栏在加载中或失败时保留按钮文字与可访问名称，成功后只替换内容和尺寸，保留按钮 DOM、键盘焦点及专用弹层状态。

| 字段 | 类型与条件 | 含义、默认值与约束 |
| --- | --- | --- |
| `node_types[].icon` | 必填 `string` | 节点类型的 Tabler 名称；无默认值，不限制为前端枚举 |
| `actions[].icon` | 可选 `string` | 动作的 Tabler 名称；省略时不展示图标，无默认值 |
| `capabilities[].icon` | 可选 `string` | 能力的 Tabler 名称；当前没有展示消费点，不新增能力图标入口 |

`resolveCanvasToolbarItems` 原样传递动作图标，包括空字符串；`GraphNodeAction.icon` 为可选字符串，已删除 `graphNodeActionIconIds`。节点类型、名称、空态、音频标题、Entity 类型标签、引用占位、顶部工具栏和 Try 共用官方图标解析；不再使用 `canvasActionIcons.ts` 或类型图标手写表。工具栏图标无法解析时保留文字及可访问名称，不产生空白纯图标按钮；历史自定义别名 `layout-flow`、`layout-column` 不再转换。图标仅属于浏览器展示，不写入节点或卡片包。

工作区菜单继续按原来的图片地址协议展示，未修改。Reel/Image 会话的同名字段是图片链接，卡片直接使用 `cover_url || icon`，不进入 Tabler 加载器，详见[项目会话图标](projects.md#image--reel-会话图标与封面)。

本轮配置和 `node-templates` GET 均被本机代理拒绝（HTTP 000），未核对在线响应；沿用下文已有真实响应及 `src/api/canvasConfig.ts` 核对字段。本次只更换展示解析，不改变 text/image/video/audio/entity/group 的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content`、结果或保存适配。

前轮同步整库方案验证（不代表本轮按需加载验证）：类型检查、构建、89 项定向测试和两项生产浏览器检查通过；初次测试／构建曾因沙箱 `spawn EPERM` 失败，沙箱外重跑通过。本轮异步实现的实际结果、网络请求及包体对比维护在[图标按需加载工程说明](../engineering/development.md#tabler-接口图标按需加载)。新增测试与临时验证文件受现有 `.gitignore` 忽略，运行结果不表示已纳入版本控制。

前轮整库方案主包为 5,654.58 kB（gzip 1,162.59 kB），现已改为官方单图标动态模块，不是把完整图标库搬到一个异步大包。保持现有依赖版本；Vite 仅修正当前官方加载表误用的 `.ts` 后缀，开发、构建和 Vitest 共用该修正，不修改 `node_modules`。组件拆分复核：工具栏新增同文件私有 `GraphToolbarItem`，单独管理每项图标订阅，保留原动作绑定、顺序、分隔线和交互；其他位置沿用现有组件职责。

## Try 动作图标来源

用户提供的 `/imagestudio/imgapi/v1/canvas/config` 响应（`version: "3b9d47aefa9e"`、`generated_at: "2026-11-27T18:48:31+08:00"`）中，`placement: "try"` 的动作通过可选 `actions[].icon` 字符串指定图标，无默认值：

| 动作 ID | `icon` | Tabler 官方组件 |
| --- | --- | --- |
| `text_generate` | `writing` | `IconWriting` |
| `write_content` | `notes` | `IconNotes` |
| `first_last_frame_to_video` | `copy` | `IconCopy` |

该响应其余 Try 动作未提供 `icon`。Try 通过共用 `TablerIcon` 按接口值读取官方图标，缺省、空字符串或当前库不存在的名称不显示图标，不按动作 ID 补默认值。此字段只用于展示，不写入节点或保存包。样例来自用户附件；采集当时模板 GET 返回 HTTP 401，未核对在线节点模板响应。渲染验证范围见[Try 按钮图标与样式](node-actions.md#try-按钮图标与样式)。

## 节点类型图标来源

用户提供的 `/imagestudio/imgapi/v1/canvas/config` 响应（`version: "63372e581c5b"`、`generated_at: "2026-11-27T16:53:39+08:00"`）中，`node_types[].icon` 为字符串，按 `id` 匹配：

| `id` | `icon` | Tabler 官方组件 |
| --- | --- | --- |
| `text` | `align-left` | `IconAlignLeft` |
| `image` | `photo` | `IconPhoto` |
| `video` | `movie` | `IconMovie` |
| `entity` | `category` | `IconCategory` |

此响应没有 `audio` 条目，不推断或补造其当前图标；以后有音频条目时同样读取其 `icon`。名称、空态、Entity 类型标签与新建节点入口均复用 `src/components/TablerIcon.tsx` 的官方图标解析，不再登记 `category`、`microphone` 等逐项映射；缺省、空值或库中不存在的名称不显示图标。图标只属于展示配置，不写入节点模板、运行态节点或持久化卡片包。组保留固定名称图标，Try 按钮仍读取动作的 `actions[].icon`，不能混用这两个字段来源。

这是用户提供的当前配置样例，本轮未通过登录态重新获取在线配置；节点模板 GET 仍为 401。具体界面尺寸与边界见[节点类型图标](canvas.md#节点类型图标)。

首页、AI 对话和节点参考区的无缩略图素材占位也复用此配置：`CanvasNodeTypeIcon.tsx` 的 `CanvasNodeKindIcon` 按素材类型订阅 `node_types[].icon`，通过同一个解析函数渲染。覆盖 `ChatReferenceChip`、`UpstreamReferenceCard`、正文 `ReferenceToken` 和 `ChatMaterialMenu`；配置更新后同步显示，不再为视频写死摄像机图标或为其他类型另建映射。有缩略图时仍优先显示原图，未知或缺失配置与节点空态一致，不显示类型图标。此次仅修改展示，未改接口字段或节点数据，也未重新请求在线配置。

## 节点模型输入边界

节点下方模型栏按当前模型实际层级展示，`capabilities` 与根层 `params` 不互相补层。切换模型清空旧模式和参数；切换模式采用该层接口原始默认值。发送时仅投影当前层声明的参数键，不检查选项值、不补默认值；素材数量按当前 `materials` 限制发送按钮。字段映射和模板边界见[节点模型层级](models.md#节点模型层级与提交原值)；下文带日期的旧记录只记录当时行为。

## action 与 Try 的下划线 ID

依据用户提供的 `/canvas/config` 响应（`version: 9a5d3dafcef3`，`generated_at: 2026-11-23T17:46:51+08:00`），`actions[].id`、`node_types[].slots.toolbar[].action`、`node_types[].slots.try[].actions[]` 和 `selection_slots.*[].action` 均直接使用下划线动作 ID。它们仍为字符串／字符串数组，前端按原值关联定义和执行模块，不建立连字符别名或运行时替换。

动作 ID 属于配置及浏览器执行绑定，不写入节点 `ui` 或卡片包。已有 task／entity／group 样例、`src/api/canvasConfig.ts` 与本页模板说明用于核对节点字段边界；本次不调整 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 的结构或结果适配。当前本机 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未核对最新模板响应。

本文记录三个配置接口的当前实现及其与现有执行、保存链路的边界。接口字段按后端说明及实际响应维护；配置模板不是可以直接提交的生成请求。

## 请求与状态

登录用户进入画布后，公共目录状态并行请求以下接口，均通过 request<T> 使用 baseURL: ''，不传业务请求体或筛选参数：

| 路径 | 用途 |
| --- | --- |
| GET /imagestudio/imgapi/v1/canvas/config | 节点、能力、动作、槽位、连线规则 |
| GET /imagestudio/imgapi/v1/canvas/config/models | 完整模型；图片模型在根层提供参数与素材限制，文本和视频模型按能力提供 |
| GET /imagestudio/imgapi/v1/canvas/config/node-templates | 六类空白节点模板 |

三个响应业务 code 均为 200 后统一进入 ready，直接采用接口数据；不做结构、引用、枚举、默认值和数量合法性校验。请求失败保留错误，不发布部分响应，不提供自动或手动配置重试；同用户重复初始化复用在途、成功或失败状态，切换用户清空并忽略旧请求结果。


所有接口 version 只原样保留，不生成、不比较、不用于加载或选择判断。config 与 models 的版本不同不会阻止加载。generated_at 不参与逻辑。

## 配置字段与显示

| 字段 | 类型与实际用途 |
| --- | --- |
| node_types | 数组；当前 text/image/video/audio/entity，菜单顺序取接口顺序 |
| node_types[].canvas_available | 必填 boolean；只有 true 进入创建菜单，不表示可生成 |
| id/name/description/icon | 类型 ID、名称、说明及图标；菜单使用名称、说明、图标 |
| node_types[].default_capability/default_model | string 或 null、完整模型或 null；新建节点采用明确的默认选择。Chat 初次选择用 `default_model.id`，初选与换模型时仅将 `default_capability` 作为当前模型可见模式的优先候选 |
| node_types[].model_list | 有序模型 ID 数组；可为空；节点模型菜单不按此字段过滤或排序，而按模型响应的 `node_type` 筛选 |
| elements | Entity 素材结构；实际 key 以响应为准，不互相转换 triple_view/four_view |
| slots.try | {upstream,actions:string[]}[]；按接口顺序合并全部匹配上游的动作并按 ID 去重 |
| slots.toolbar | {action,label,divider_before?}[]；空 label 为图标模式，动作名仅用于提示和无障碍名称 |
| selection_slots | 普通多选 nodes、多组 groups、单组 single_group，见[组与多选顶部操作条](#组与多选顶部操作条) |
| connection_rules | `{ source, target, allowed }[]`。按方向匹配类型，只有 `allowed === true` 才允许手动连接并列入对应的抽线新建菜单。自动创建图片时有[视频上游例外](canvas.md#视频抽帧的自动连线)，仍检查端口、自连、重复及成环 |
| capabilities | 能力定义；id/name/node_type/selector/default_model/model_list/materials，以及可选 icon/placeholder/require_any_material/disabled_tips/output |
| actions | id/label/scope/placement/type，以及可选 activeLabel/icon；执行由前端按 ID 绑定 |

[抽线新建节点](canvas.md#抽线新建节点)先用 `listVisibleCanvasNodeTypes` 保留 `canvas_available === true` 的候选项，再用 `isCanvasConnectionAllowed` 检查方向。右侧拉线匹配「当前节点的 `kind` → 候选项的 `id`」，左侧拉线匹配「候选项的 `id` → 当前节点的 `kind`」。缺少对应规则或明确禁止时隐藏该项。用户提供的配置 `e3367bf0cf92` 允许图片连视频、禁止视频连图片，因此图片右侧列出文本、图片、视频，视频右侧只列出文本、视频。

底部添加面板与画布插入菜单都将 `node_types[].icon` 原样传给 `CanvasNodeTypeIcon`，按 Tabler 官方名称渲染；接口未提供值、返回空值或当前库不存在该名称时不显示图标，前端不按节点类型补默认图标。用户提供的配置响应（`version: 1788893e4db7`）中，音频图标名称是 `microphone`，对应 `IconMicrophone`；不影响类型名称和创建入口。此处是画布配置的节点创建入口，工作区菜单的图片图标协议仍保持不变。

旧 shou_btn 定义及 Entity 缺省隐藏逻辑已删除。此前含音频条目的配置允许创建音频；本次所附配置没有音频条目，因此不显示音频创建入口。此前用户提供的模型响应未包含 `node_type: "audio"` 的候选；空音频操作区展示无模型状态，发送按钮禁用，等待执行协议。Entity 的 canvas_available=false，因此不进入创建菜单。

模型菜单直接展示 `/canvas/config/models` 的 `icon`、`name`、非空 `tag` 与 `highlights`，悬停、键盘高亮或选中时显示 `description`，详见[模型列表图标、亮点与悬停描述](models.md#模型列表图标亮点与悬停描述)。会话区和节点下方的模式仅来自所选模型自身的 `capabilities`；没有能力列表的模型直接使用根层 `params/materials`，不与 `/canvas/config` 的能力列表拼接。Chat 切换模型时在新模型可见模式中优先选配置默认模式，否则取首个可见模式；节点切换模型清空上一模式。两处都替换旧参数，无模式模型直接采用自身根层默认参数；参数变更只写当前层实际提供的键和值。

Try 动作 ID 使用当前响应的下划线。text_generate 点击时只打开文本节点已有的下方操作区；随后点击下方发送才以同一 action ID 提交单任务生成，详见[文本单任务生成](runner.md#文本单任务生成)。write_content 明确绑定文本编辑。其他没有执行模块的入口禁用并提示待接入。工具条槽位控制显示模式和 activeLabel。

### Entity 在画布上的配置绑定

从转换接口添加、会话落图或整图重载得到的 `task/entity` 都使用同一张主体卡。卡片直接订阅当前用户的配置快照。`canvas_available` 只决定手动创建菜单是否列出该类型。

| 配置或节点字段 | 页面行为 |
| --- | --- |
| `node_types[id=entity].name / description / icon` | 类型名称、悬停说明和已注册的类型图标；主体自己的名称、主图和多视图来自 `content.results`。 |
| `connection_rules[].source / target / allowed` | 类型字符串按方向匹配。普通任务与 Entity 共用端口组件：作为来源且有允许项时显示右侧输出加号，作为目标且有允许项时显示左侧输入加号；配置缺失、方向不允许或只读时隐藏对应加号。隐藏保留端口尺寸、位置和 ID，历史连线仍可定位。提交时再按实际两端类型校验，包括整块视图松手、快捷连接与改接。无规则或明确禁止时不能手动创建该方向的连线。 |
| `node_types[id=entity].slots.toolbar[]` 与 `actions[]` | 单选时按槽位顺序和节点作用域绑定动作。Entity 不提供 preview 按钮，前端排除此动作；主图与衍生图仅展示，不绑定点击打开媒体弹窗。查看提示词使用 `按 main → triple → audio 读取的 description`，空描述不回退到 prompt；左右布局与描述弹层见[画布主体展示](entity.md#画布主体-action-展示)。加入会话传当前画布节点 ID。未注册动作跳过，已注册但没有执行逻辑或专用组件的按钮禁用。 |
| `node_types[id=entity].slots.try[]` | 空主体按上游类型匹配已配置 Try。具有可用图片结果的主体视为有内容；只读时隐藏 Try。 |
| `connections.incoming / outgoing` | 已建立的关系。配置收紧后保留历史边的端点位置与两端引用，允许断开。规则、图标、按钮和展示状态均留在浏览器。 |

例如，若配置允许 `entity → image` 且禁止 `image → entity`，从主体右侧加号可连到图片。反向拖线和程序式改接均会被拒绝。这里的方向仅用于说明；实际允许的组合以登录用户的接口响应为准。

本次依据提供的 `node-templates` 响应核对了主体的 `task/entity` 类型、空 `inputs` 以及 results 中各类型图片的字段。隔离浏览器使用测试配置验证已挂载卡片切换动作与方向、视图预览、拖线后两端引用和旧边显示。对配置与模板网关的匿名 GET 均返回 401，线上账号的实际动作列表和方向仍以登录后的响应为准。

历史生产预览的 `scripts/canvas-toolbar-smoke.mjs` 曾验证仅有出线规则时的加号和配置的预览按钮；Entity 预览按钮现已移除，此历史断言不再代表当前能力。同一脚本后续的窄屏创作档案检查在“加载更多不被悬浮操作条遮挡”处失败。

## 模型与参数

| 字段 | 类型、约束 |
| --- | --- |
| models[].id/name/description/node_type/tag/icon/highlights | 模型归属与菜单信息。图标使用图片 URL，亮点为展示字符串。完整类型、空值约定与示例见[模型目录字段表](models.md#画布模型目录接口) |
| require_face_audit | 必填 boolean；是否需要人脸审核，不表示已通过；前端不根据模型名称或供应商推断 |
| capabilities.<id>.name/params/materials | 能力名称、可选参数数组及该模型下的生效素材数量；params 缺省、null 或 [] 均无参数入口 |
| params | 无模式模型的可选根层参数数组；缺省、null 或 [] 均无参数入口 |
| params[].key/name/options/default/fixed | 参数键与名称均为字符串；options 为 `{ name, value }[]`；default 和可选 fixed 仍为 JSON 原始值，固定值优先，包括 null/false/0。完整必填条件和类型见[模型目录字段表](models.md#画布模型目录接口) |
| materials.<type>.min/max | min 为非负整数；max 为整数、null 或缺省；null/缺省按未设置上限处理，0 表示不接受 |

首页、AI 对话与节点参数弹层在有效时长为 -1 时隐藏整个时长区域和摘要时长，状态及请求仍保留原值；比例 adaptive 在首页、聊天和节点均展示。具体 fixed 优先级与验证见[自动时长统一展示](models.md#自动时长统一展示2026-11-27)。两处都不因缺少选择而自动选首项。

2026-12-02 目录按用户提供的 `38f6563c1542` 响应改为选项名称与值分离：展示读取 `name`，选择及提交读取 `value`，不兼容旧选项数组。目录对象不写入节点 `inputs.parameters`；后续动态参数修复将原有字段映射改为别名表，允许当前目录扩展键完整读写，默认值与发送时不补值的时机保持不变。当前模板 GET 因本机代理失败返回 HTTP 000，核对依据和实际验证范围见[参数选项结构](models.md#参数选项-namevalue-结构2026-12-02)及[动态参数读写](models.md#画布动态参数完整读写2026-12-02)。

选项名称取 `options[].name`；时长摘要、滑块旁文字与时长选项由前端补 `s`，布尔音频摘要恢复与文字同色的开关图标，提示与弹层仍使用目录名称。adaptive 原样展示匹配选项的 `name`，不翻译、不替换，在首页、聊天和节点均展示；仅自动时长继续隐藏；见[adaptive 名称直接展示](models.md#adaptive-名称直接展示2026-12-05)。未匹配名称不从 value 合成文案，原值仍保留。详见[名称展示规则](models.md#选项名称音频图标与时长单位2026-12-03)。

参数直接按目录原 key 读写：aspect_ratio、duration_seconds、enable_audio、resolution 等均不再映射。模型切换保留已有输入或模板中的 model.version，不自行构造空版本或填入配置哈希。

Chat 素材校验使用模型限制，文本不计入媒体数量；未声明的媒体种类不接受，未声明 total 不额外限制。null 上限不会在数值比较中被当成零。

## 空白模板

data 仅有 templates；固定 text/image/video/audio/entity/group 六个 key。任务模板使用 nodes 数组，普通组另有 groupData 组壳，不再声明图壳 format/version/graphId/revision/name/maxGroupDepth。

| 节点字段 | 接口形态 |
| --- | --- |
| id/version/name | 空 ID、服务端节点版本、空名称；同名版本字段不递归删除 |
| nodeType/kind/source | 普通任务 source 为 generate，Entity 为 task/entity 且 source 为 entity；groupData 包含 source |
| groupId | 仅普通任务与 Entity 节点：string 或 null；`group.groupData` 不含此字段 |
| position.x/y、size.width/height | number 或 null；模板为空布局 |
| status | state/jobId/error；模板类型删除 status.runId |
| connections | incoming/outgoing；元素 id/role/order，order 可为 null |
| inputs.skill_refs | 普通任务的 SkillRef 数组；空模板为 []，选择／保存／生成使用同一字段，字段与范围见 [Skill 协议](skills.md#skill-内联单选与范围2026-12-14) |
| inputs.model | id/version；模型版本无目录来源，不推断 |
| inputs.parameters | JSON 参数对象，视频 durationSeconds 可为 null |
| `inputs.media_inputs` | 可选 `CanvasMediaInput[]`，空白模板可含 `range: null` 的占位项，创建时清空。实际绑定按来源记录二维 `range`，无定位时省略。字段及示例见[节点提示词](canvas.md#节点提示词改用名称引用) |
| content | selectedResultId/results；Entity 按 results[].type 读取 main、triple、audio，各图片结果独立保留审核标记 |

创建任务深拷贝并保留完整模板 node，再清空连接和结果的模板占位；容器的附加字段保留。先检查模板必需容器，缺少容器或数组时直接失败，不通过初始化补齐。新节点的 `data.graphNode` 保留完整模板基线，`status` 按模板原值投影，不固定补 idle。前端通过安全 UUID 填写本次创建的节点 `id`，模板 `version: 0` 用于首次卡片包保存；无安全随机字节时拒绝创建。用户名称与实际落点在创建时设置；`persistedSize` 保存模板原始外框，展示尺寸与后续手动调整分别处理，不能补造媒体尺寸。Entity 的主图与衍生图从 results 按 type 读取。手动拖入节点同样经过模板构造入口；上传进度占位及上传结果属于另一条[数据链路](canvas-resource-flow.md#手动空白节点与上传结果的数据边界)。

### 画布节点结构核对依据

2026-11-25 节点 Skill 数组调整依据用户明确确认的 `inputs.skills: 完整Skill对象[]` 及已有模板的空数组结构。模板 DTO 引用 API `SkillItem[]`，节点选择、保存与生成共用该字段；不改 nodeType/kind/source/groupId/position/size/status/connections/content。当前 GET 网关被本机代理拒绝（HTTP 000），未取得最新响应；四类任务保存回读样例和三类生成请求的验证范围见[完整 Skill 数组验证](skills.md#完整-skill-数组验证2026-11-25)。

编写画布代码时，以 GET /imagestudio/imgapi/v1/canvas/config/node-templates 的实际返回核对键名、嵌套位置、类型与可空性。text、image、video、audio 的模板来源为 generate，Entity 为 entity。普通组的 groupData 是组壳，nodes 是成员模板。模板中的空 ID、版本 0、空坐标和可空外框描述创建时的结构。[画布开发约定](../../AGENTS.md#画布节点结构与类型核对)

任务节点包含 status、connections、inputs、content。Entity 的 inputs 为空对象，主图、衍生图和音频位于 results；模板空占位与真实转换结果分开，具体字段见[Entity 新结果协议](canvas-entity-results.md)。

此接口只定义空白节点模板；`/asset/v1/nodes/convert` 与 `isCanva: true` 的上传结果分别核对各自响应，再映射到画布运行态。比较时检查共享节点字段的层级、类型、可空性与类型专属结果，不要求运行态的 ID、坐标、结果值等于模板占位值。当前画布与会话上传已读取 `resultData.nodes`，转换入口已读取 `data.nodes`；两者按来源检查并落图，见[素材与 Entity 入画布](canvas-resource-flow.md)。

已确认的展示类型名取 `node_types[].name`。后台未配置名称的连接类型只显示方向，端口 ID 由浏览器用于定位，节点记录对端引用。模型目录中的参数全部支持读写：既有比例／时长／音频键转换为节点别名，其他键原样保存，无需模板逐项占位；`false`、`0`、`null`、数组及对象保持原类型。参数结构、默认值、特殊项及当前模板不可达的核对限制见[画布动态参数完整读写](models.md#画布动态参数完整读写2026-12-02)。节点当前结果读取和显示字段见[素材流转](canvas-resource-flow.md#候选预览与审核)。

## 当前执行与保存边界

三个配置接口不提供生成提交或项目保存协议。当前执行器仍提交 /public/tasks，画布仍按既有图协议保存；不能将模板 nodes-only 外层当作项目保存格式。

模型与生成参数只保存到 inputs.model / inputs.parameters；视频手动能力存 inputs.capability。已删除 canvasModelSelection、imageModel/videoModel、modelParameters 的节点写入及生成器读取。任务接口 extras.modelParameters 是请求适配字段，由规范 inputs 临时转换，不能当成节点状态。

`CanvasNodeGenerationControls` 负责读取当前节点、展示模型选择并提交输入补丁。三类节点均不按素材数量或 `/canvas/config` 推导模型模式；只有模型自身返回 `capabilities` 时显示对应模式，参数按当前模型层级展示。图更新事务不再根据素材变化改写模式或参数。`/canvas/config` 的能力定义仍供提示词配置使用，不作为模型模式或参数来源。

Try 的素材展示仍按节点 ID 去重；发送数量则按请求中的显式槽位和未覆盖入边计算，同节点多个显式槽位分别计数。Chat、首页及节点共用当前模型层的 `materials` 数量门禁，并按[素材驱动的自动选择](models.md#素材驱动的自动选择)从接口实际声明的模式中补选；不生成接口未提供的能力。文本不计入媒体数量；每个 Entity 按一张图片计入图片数量和总数，再统一按模型限制匹配，主体多个视图不展开计数。不改变 Entity 节点结构或主体载荷。参数类型与选项不在前端校验。已有任务恢复查询不要求当前模型或素材仍可生成。仅[节点生成](runner.md#节点生成前人脸审核)按当前图片／视频模型的 `require_face_audit === true` 执行审核。首页及画布会话保留[人脸审核图标](chat.md#人脸审核图标)。

保存以当前 inputs 为准，不再用旧快照输入覆盖编辑值，明确排除旧模型镜像及 model/parameters/capability 的顶层投影；提示词和其他仍被编辑器消费的业务字段继续按现有图协议写回。既有图持久化协议仍保持自己的格式检查；本次配置接入不增加迁移或兜底。图壳 version 不创建、不判断；已收到的图／节点／模型版本原样保留。状态序列化使用 jobId，视频查询用的 videoTaskId 属于浏览器任务适配状态。整图外层由图文档定义，节点内的连线按下表保存。后端已确认删除节点 `ports/ui`；前端节点类型、转换校验与保存适配均不再输出这两个字段。句柄由前端节点类型和 `connection_rules` 决定，操作按钮由配置的 action 列表与 `slots.toolbar` 决定。

视频提交读取 inputs.parameters 的时长、比例和分辨率，不再用旧规格键或历史时长字段兜底。-1 原样发给后端；没有时长参数则不提交 durationSeconds。adaptive 原样提交且不附加旧方向/尺寸/规格覆盖。结果回写不把 -1 转成五秒，也不将其作为真实媒体时长。

本次范围之外的协议边界：Entity 结果按明确的 type=main/triple/audio 读取，不按数组下标认定图片角色。人脸审核提交和查询接口未在三份配置协议中定义。旧执行器的素材编辑／参考板、首尾帧与视频编辑提交仍有独立路径，尚未全部切到规范 mediaInputs；本次连线素材校验不等同这些路径已完整收敛。本次按用户最终确认仅落实三个配置接口，不切换生成／查询协议，也不将独立审核及 Entity 实际素材映射列为本次待办。

## 验证

定向测试包括 canvasModelCatalogStore.test.ts、canvasConfigRuntime.test.ts、CanvasNodeModelControls.test.tsx、CanvasTryActions.test.tsx、ChatComposerParameters.test.tsx、nodeCapabilities.test.ts 及模型/会话相关测试。覆盖业务错误、必填字段缺失、版本不比较、模型版本原样保留、隐藏值的弹层/摘要/无障碍表现及请求原值传递。实际视频执行测试隔离任务网络，在请求构造边界检查 -1/adaptive，不触发付费任务；不能等同于后端已支持这些参数。

本次另用用户提供的三份完整响应执行配置校验，12 个模型、6 类模板通过。

此前验证：11 个定向测试文件共 76 项通过，三份用户样例配置校验通过；当时 TypeScript 因内存失败中断。继续实施后新增自动能力／素材测试与图回读回归，最新结果见下文，历史结果不替代当前检查。

继续实施后的实际验证：完整 TypeScript 检查通过；12 个定向测试文件 106 项通过。最终保存过滤调整后另跑 graphDocument、canvasGenerationState、nodeCapabilities 三个文件 59 项通过。生产构建通过（仍有大 chunk 提示）；独立生产预览的 canvas-toolbar-smoke.mjs 通过，无页面异常，覆盖操作条、上传失败、响应式及创作档案交互。13 段相关文档 JSON 示例解析通过，git diff --check 通过。

这些验证不访问真实生成服务，不证明新生成协议、Entity 元素映射或人脸审核已经接通。新增本地 *.test.ts 文件受仓库现有 .gitignore 规则影响，未强制加入 Git；已跟踪测试的修改正常保留。

## 三个配置接口的收尾范围

用户最终确认本次仅落实 config、config/models、config/node-templates。完成条件为配置与模板读取、对应前端交互和字段处理；生成／查询接口、审核接口及 Entity 实际资产映射不在本次范围内。此前列出的这些执行协议问题不再作为本次未完成项。

任务模板按 `{nodes:[node]}` 读取，普通组壳取 `group.groupData`；不实现旧 graph/status.runId 字段兼容，也不前置检查响应结构。模型参数直接采用目录数据，不验证重复 key 或补缺失值。所有 version 原样透传，不用于判断。

配置中的能力 placeholder 仍用于节点提示词框；模型模式菜单只按所选模型响应生成。失效模型重新选择时以新模型自身的能力或根层参数初始化，不从 `/canvas/config` 补出模式。

`media_inputs` 通过节点 `id` 定位素材。每个 `range` 区间由编辑器和生成请求按最终正文核对。Try 和自动能力共用选中结果判定，不读取旧 httpUrl 或另一项结果；单资源节点读取自身正文／地址。

节点下方不再显示素材角色下拉框。首尾帧模式按图片参考的提交顺序解释：第一张为首帧，第二张为尾帧；新连接按入线顺序展示，已有 `upstreamReferenceOrder` 继续回读并用于请求顺序，参考卡片不再提供拖拽排序。该约定依据已有能力配置中 `image.roles = ["first_frame", "last_frame"]` 的顺序；不改写持久化连线角色，也不新增节点字段。当前生成接口仍需真实服务验收。

最终配置范围验证：8 个定向测试文件 62 项通过，完整 TypeScript 检查通过；用户提供的 12 个模型和 6 类模板通过当时的严格校验。角色控件测试使用真实 shadcn/Base UI 指针事件，验证目标边更新、无关边不变及撤销记录；jsdom 补齐 PointerEvent 构造器，未模拟控件业务回调。旧模板包装与 runId 拒绝、失效结果不借用旧地址、混入 ref/nodeId 拒绝、首尾帧缺失／重复角色均有回归。

最终 production 构建及独立端口生产预览 canvas-toolbar-smoke.mjs 均通过，页面无异常；浏览器检查仅使用模拟业务接口。构建仍有大 chunk 提示，不影响构建退出结果。git diff --check 通过，本轮预览服务已关闭。

## 当前前端职责边界

本节按用户最新要求调整，之前的校验回归结果只记录历史实现，不能作为当前前端拦截规则。

| 链路 | 当前行为 |
| --- | --- |
| 创建节点 | 创建菜单使用 `canvas_available`；复制对应模板，清空结果和引用占位；按 `default_model` ID 选择目录模型；仅配置明确给出时采用 `default_capability`，不回退到能力列表首项，参数取模型或能力的 `fixed/default`，不自行选择首个模型或参数。 |
| 连线 | 手动连线始终遵循 `connection_rules.allowed`。系统给新图片接入视频时可跳过这一项类型判断，已有画布按有效入线恢复。句柄由前端定义，自连、重复和环路仍受限制。 |
| Try | 空节点按已有结果的上游类型匹配全部槽位，按接口顺序合并动作 ID 并去重；无结果上游匹配 none。当前结果失效时不读取旧预览。 |
| 模型与能力 | 节点模型菜单按 `models[].node_type` 筛选并沿用响应顺序；模式只显示当前模型的 `capabilities`。无能力列表时仅显示模型与根层参数。切换时采用该模型或能力的接口默认值；普通编辑不补默认值。 |
| 参数与限制 | 控件直接保存目录 JSON 原值；目录键到画布参数字段仍按生成协议映射。固定值只读，当前层 `materials` 限制 Chat、首页及节点发送数量；不额外检查参数选项、类型或审核资格。 |
| 请求失败 | 显示请求错误；不做结构修复、备用字段、默认数据或配置重试。保留请求去重和用户切换时的过期响应隔离。 |
| 版本与哨兵值 | version 只保留；`durationSeconds=-1` 在首页、AI 对话与节点隐藏整个时长区域及摘要；`aspect_ratio=adaptive` 在首页、Chat 和节点参数控件均展示；状态、保存及请求保留原值和类型。 |

`CanvasNodeGenerationControls` 负责当前模型选择展示和规范输入写入；`CanvasNodeModelControls` 只按模型响应渲染模式和参数，不验证目录选项合法性。`canvasGenerationState` 负责结果和素材计数，图更新事务不自动写入模型参数；配置 Store 不提供独立配置验证器与 retry/force 接口。

动作展示信息来自接口，本地必须保留实际执行代码：预览、下载、文本编辑、加入会话，以及画布固有的重命名、复制粘贴、删除、打组、解组和排序。`text_generate` 在 action 注册表中绑定打开文本操作区的本地处理器，`write_content` 绑定独立的 `writeContentAction`，Try 不再临时替换 ID。没有执行模块的其他服务端动作仍显示禁用和待接入提示，不编造生成接口。详细入口见[节点按钮](node-actions.md)。

本轮大组件仅删除配置重试属性、读取调用和校验入口，未增加独立 JSX 区域；模型、参数和角色展示仍在已有独立组件内。生成／查询协议、上传限制、聊天发送校验、持久化图校验和任务恢复不属于三个配置接口的重试或业务校验，不在本轮整体删除。

本轮验证：9 个定向文件 65 项通过，另补模型适配与配置运行态 2 个文件 12 项通过；完整 TypeScript 检查、production 构建及 diff 空白检查通过。独立生产预览 `canvas-toolbar-smoke.mjs` 通过，无页面异常。模型隐藏值由 DOM 控件与请求构造回归验证；浏览器夹具不提供真实模型目录，不将冒烟视为真实生成联调。部分本地测试仍受现有 `.gitignore` 忽略，未强制加入 Git。构建仍有大 chunk 提示。

## 创建与连线变化复核

2026-11-24 连线字段更新：`canvasStore.ts` 的拖线、程序式新增／改接、Entity 导入连线及上传完成替换共用来源类型和目标入线编号逻辑；编号跳过上传进度预览边。新增与改接初始化 `role`，已有边的显式角色编辑仍保留。回读、复制与历史恢复不批量改写旧角色或可空顺序。本次字段结构依据已有模板样例、`src/api/canvasConfig.ts` 和用户提供的保存请求截图；本机 `localhost:5173` 模板接口连接被拒绝，未核对当前服务响应。

验证续验：获准启动 esbuild 后，图序列化、节点连接同步与节点控件三个文件共 50 项通过，修正了断线回读断言仍期待旧空角色的问题。`cardBundleSave.test.ts` 新增完整流程用例通过：新建 text／Entity 入线、改来源为 audio、断开首条后重新编号、重新连线、改目标、两个删除入口，每一步核对运行态、实际保存函数发出的卡片正文、模拟服务端图、GET 回读及重新加载后的两端 `id/role/order`。初次扩大运行 98 项中有 19 项失败；修正空角色断言后，另有 18 项加载／模型参数／回执校验预期失败不属于这条专项通过结果，未修改相关业务逻辑或声称整套通过。此次验证使用隔离接口，未执行真实后端保存或浏览器验证。

### 抽线新建入口修复与回归（2026-11-24）

插入菜单原先直接拼接不含 `data.role/order` 的 React Flow 边，随后被连接同步拒绝并提示“连线角色或顺序无效”。现将 Store 原有的连线初始化和目标编号函数原样移到 `canvasConnections.ts`，让插入入口复用；节点、边及一次撤销历史仍原子提交。当前抽线入口按松手落点创建且不聚焦，普通空白菜单成功后仍请求聚焦。浏览器边的 `data.role/order` 通过现有同步与序列化映射到两端引用，未新增接口字段或改变下表的持久化协议。

同日落点调整：抽线松手时用真实 React Flow 坐标转换并显式关闭网格吸附，菜单 Store 的可选 `flowPosition` 保存当时的画布点；点击时直接使用该点作为左上角，允许重叠，不参与避让，不发送自动聚焦通知。菜单屏幕位置与画布点分开，菜单贴边移动、打开后视口改变均不重新计算落点。浏览器字段、默认值和清理时机见[抽线新建节点](canvas.md#抽线新建节点)，节点模板与持久化协议不新增字段。

本轮运行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/Canvas.insert.test.tsx src/page/canvaspage/useNewNodeFocus.test.tsx`，两个文件共 20 项通过；`npm run typecheck` 通过。菜单 10 项含真实拖线开始／松手回调、真实坐标转换在 0.5 和 2 倍缩放与平移下保留小数、不吸附网格、贴边菜单、创建前变更视口、重叠原地创建、关闭／重新打开清理落点、一次撤销重做、保存坐标、双向引用及独立提示词。抽线创建不发聚焦事件且视口状态保持，普通空白菜单仍发送事件；另外 10 项验证共用聚焦 Hook。测试隔离 React Flow 正文与 DOM 测量，不等同真实浏览器鼠标端到端验收；未执行构建或真实后端联调。当前模板 GET 仍被本机代理拒绝，按既有模板与类型核对 text/image/video 的字段容器，本次只改变浏览器落点与通知，不声称已核对最新接口。下文 23 项与提示词 8 项是此前阶段结果。

同日后续调整：删除插入入口读取和复制上游 `prompt` 的逻辑，新节点的输入使用自身模板初始值；连线只建立引用，不把上游提示词写入新节点输入框。既有节点输入保持原值。更新 `Canvas.insert.test.tsx` 的三类创建用例，核对新节点运行态 `prompt`、`inputs.prompt`、保存序列化与重新加载后的提示词为空，同时来源提示词仍保留；撤销重做及双向引用断言继续执行。单独运行该文件 8 项通过，`npm run typecheck` 通过。运行期间有 WebSocket 端口占用及既有 Zustand 弃用提示，测试退出 0。当前模板 GET 再次被本机代理拒绝，仍未核对最新响应；未执行真实浏览器和后端验收。下列 23 项结果属于此前连线修复验证，本次仅复跑菜单 8 项。

验证结果与范围：

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/Canvas.insert.test.tsx src/page/canvaspage/canvasConnections.test.ts`：两个文件共 21 项通过。插入菜单 8 项覆盖文本分别创建文本／图片／视频、双向引用、单次撤销重做、JSON 序列化及重新加载、曲线／直角路由、无来源与禁止连接、非法边及缺失模板容器时不提交、不聚焦。连接模块 13 项覆盖五种来源的角色初始化、目标编号、已有显式角色保留、上传占位跳过及原有引用同步。
- `node node_modules/vitest/vitest.mjs run src/lib/flows/cardBundleSave.test.ts src/stores/canvasConfigTransitions.test.ts -t "连线、改接、断线的两端字段经保存请求和回读保持一致|Entity 按配置方向建立连接"`：两项专项通过，47 项未选中。保存用例经实际保存函数检查 text／Entity／audio 来源、改接、断线、删除与重新编号的请求正文及模拟 GET 回读；Entity 用例检查禁用、成环、重复与非法改接。
- `npm run typecheck` 通过。首次检查发现新增测试的局部模板类型断言及曲线路由枚举错误，修正夹具后通过；业务代码未为测试放松类型或连接校验。测试初次被沙箱阻止启动 esbuild，获准启动子进程后执行通过。

模板依据：本次 GET `https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates` 被本机代理 `127.0.0.1` 拒绝，HTTP 状态为 `000`，未取得当前响应。按 `src/api/canvasConfig.ts` 与[已有模板说明](#画布节点结构核对依据)核对 text/image/video 的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 容器、可空值与空结果；回归使用既有结构样例，保留真实模板构造、节点投影与连接同步。audio/Entity 只检查共用角色初始化，不修改其节点结构；group 不在此次创建范围内。

菜单回归在 jsdom 中使用真实 `Canvas`、`NodeCreationMenu` 和 Store，隔离节点正文、React Flow 渲染测量及视口移动；不等同真实浏览器鼠标拖线或线上保存联调。本次未运行生产构建，未连接真实业务服务。新增及更新测试沿用 `.test.ts/.test.tsx`，按现有 `.gitignore` 忽略规则保留在工作区，未强制加入 Git。

### 两端 connections 同步

连线初始化与目标编号由 `canvasConnections.ts` 的 `appendCanvasConnection`、`numberCanvasTargetEdges` 统一维护；`canvasStore.ts` 的现有编辑入口与 `components/CanvasInsertMenu.tsx` 的插入菜单共用。初始化只作用于新建／改接边及受影响目标的编号，已有角色不覆盖，上传占位预览边不参与编号；严格的同步校验仍拒绝缺失 `role/order` 的正式边，不对回读数据批量补默认值。

本地图文档与浏览器节点的 `connections` 共用一种结构。编辑时从 React Flow 的边生成两端引用。例如 `text(A) → image(B)` 建立后，A 的 `outgoing` 为 `[{ "id": "B", "role": "text", "order": 0 }]`，B 的 `incoming` 为 `[{ "id": "A", "role": "text", "order": 0 }]`。普通素材和 Entity 都引用对端的画布节点 ID；`role` 取来源节点的 `kind`，不能取普通节点共同的 `nodeType: "task"`。连线不向 `inputs.mediaInputs` 添加素材。

| 字段 | 类型 | 含义与约束 |
| --- | --- | --- |
| `connections.incoming` | 必填数组 | 每项指向一个来源节点，无入线时为 `[]` |
| `connections.outgoing` | 必填数组 | 每项指向一个目标节点，无出线时为 `[]` |
| 引用 `id` | 必填非空字符串 | 对端画布节点的 `id`，模板中的空字符串仅为占位 |
| 引用 `role` | 必填字符串 | 新连线和改接按来源节点 `kind` 初始化，文本／图片／视频／音频／Entity 分别为 `text`／`image`／`video`／`audio`／`entity`；回读保留已有角色，节点下方不再编辑此字段；首尾帧按图片参考顺序区分 |
| 引用 `order` | 必填 `number` 或 `null`；已知协议按整数描述，前端入口不逐字段校验 | 新连线按目标节点入线顺序从 0 编号；新增、断线、改接和显式排序时重排受影响目标的入线，并同步来源出线；回读旧数据仍保留 `0` 和 `null` 的区别 |

连线、断线、改接端点、顺序编辑和删除节点均同步双方；新建正式连线按目标的现有展示边顺序追加并重新编号，已有边的角色不被覆盖。加载与复制导入根据当前边重新生成引用，避免旧节点 ID 残留。撤销重做恢复图快照中的参数并重新派生引用，不再次套用模型默认值。Try 仍与模型能力共用素材收集逻辑；有连线但上游无结果时，不当作有效生成素材。结果变化不删除连接关系。固定 action、哨兵参数隐藏及原值提交保持不变，不新增业务校验、字段别名或配置重试。

参考区上传中的占位预览边只存在于 React Flow，`collectCanvasConnections` 跳过以占位为端点的边，目标的 `connections` 仍保持原值；保存时过滤占位与预览边。完整上传节点替换占位后，再用真实画布节点 ID 同步双方引用。预览边不是接口字段，也不能由普通连线入口创建。[参考上传时序](canvas-resource-flow.md#从节点参考区上传)

回读仅为两端存在的 incoming 绘制边：缺失对端静默清理，单边 incoming 同步来源 outgoing，仅有 outgoing 的关系不恢复；运行态、原图和保存缓存使用相同的有效连接。两端都有记录时仍校验角色、顺序一致。显式排序按整数升序展示，未排序项保留收到的相对顺序；有效入线和出线保留各自原引用次序及扩展字段。重复、自连、基于有效 incoming 的环及字段结构错误仍拒绝整图。边 ID、句柄和走线样式只在编辑器使用；缺失对端的运行态边不参与保存。首次加载不额外发送修复请求。[容错范围与验证](flows.md#缺失对端与单边连接容错) · [字段校验与同步](../../src/page/canvaspage/canvasConnections.ts) · [本地回读入口](../../src/page/canvaspage/utils/serialization.ts)

核对依据为 2026-11-18 提供的节点模板、上传结果和档案转换响应。普通素材模板列出三个字段，Entity 模板和两个实际素材样例给出空数组。带连线的本地样例使用本次约定的对端 ID。模板网关本次匿名 GET 返回 HTTP 401。画布 CRUD 的请求体、提交粒度和线上保存回读待后端接口就绪后联调。

本次本地连线验证通过 11 个定向测试文件的 85 项用例、TypeScript 检查和生产构建。隔离 Edge 执行 `canvas-toolbar-smoke.mjs --connections`，以 Ctrl+S 保存“Entity → 图片 → 视频”，核对三字段引用，再用保存的快照刷新页面，两个有向节点对各显示一次。完整工具栏脚本通过连线场景后，在窄屏创作档案“加载更多不被悬浮操作条遮挡”处失败。构建仍提示部分分包超过 500 kB。[复验方式](../engineering/development.md)

任务卡与分组控件直接读取节点的 `connections.incoming`，沿用原有引用列表。本次只替换该列表的数据来源，未增加需要拆分的独立界面区域。

此前配置接入的 8 个定向测试文件共 101 项通过，覆盖模型控件、Try 和隐藏参数提交等功能。浏览器使用模拟接口。

文本自动参数联动已删除：节点／连线增删、上游结果更新、当前结果选择及显式素材引用变更均不改写能力或参数。文本、图片与视频模式只依据模型响应和用户选择；默认参数只在创建或明确切换模型／模式时采用。

用户显式参数编辑与图编辑沿用原撤销记录；结果回执原本不记历史时也不额外记历史。加载、撤销和重做直接使用快照，素材组合变化不自动切换文本能力或参数。新导入节点保持接口原始参数。配置未就绪时不使用空对象创建节点；普通空白创建仍读取模板，有实际内容的导入保留原数据。

文本节点自己的 Try 显隐跟随可见正文：仅以所选 `content.results[].text` 为准，无结果或结果正文为空时不以 `inputs.prompt` 隐藏 Try。任务依赖与上游素材的共用结果判断保留原有手写输入语义，不因本次预览调整改写执行链路。多上游槽位仍按接口顺序合并去重，固定 action 保持原绑定。前端未恢复业务校验、字段兼容或配置重试。

实现入口为 Store 内部 `setGraph`、插入菜单与 `CanvasNodeGenerationControls`；它们均不因素材变化补写参数。当前大组件只调整已有创建分支与读取调用，不增加新的 JSX 职责。

本次复核验证：12 个定向文件共 99 项通过，包含无工具栏挂载时的创建／连线／断线／结果回写／撤销重做联动，以及 Try 多上游合并、配置失败不重试、哨兵值隐藏与原值提交、保存回读。最终完整 TypeScript 与 production 构建通过，构建仍有大 chunk 提示；真实生成服务未调用。新增 `src/stores/canvasConfigTransitions.test.ts` 沿用仓库测试命名，仍受现有 `.gitignore` 规则忽略，未强制加入 Git。

执行按钮的旧 `validateNodeCapabilityParameters` 调用及无运行调用方的 `getNodeCapabilityDefaultPatch` 已删除，旧 meta 必填／范围规则不再阻止执行或补参数。执行、取消、Skill 分发和必要的图输入结构保护仍保留。

旧执行校验删除后追加 4 个文件 66 项回归通过，覆盖固定 action、Skill 分发和图参数联动；存量测试夹具已改用当前 `text_generate` ID 和 `inputs` 参数补丁。最后一次完整类型检查与生产构建通过。浏览器冒烟仅覆盖隔离画布交互，自动能力参数变化以 Store 事务和 Try 渲染测试验证，不宣称已完成真实生成服务联调。

## 完整交互与统一素材来源

Try 和模型能力现在均调用 `collectCanvasMaterials`，合并入边与 `inputs.mediaInputs` 并按来源节点 ID 去重。断开连线但显式引用仍在时，两处仍按有素材展示；清除最后一处引用才切到无素材状态。不会因模型切换、普通参数编辑或撤销重做重新补默认字段，也不新增业务校验或配置重试。

新增真实 DOM 连续回归 `CanvasNodeGenerationControls.test.tsx`：点击模型菜单后，依次撤销／重做、连线、上游结果消失和返回、断线及撤销／重做，再提交隔离任务请求；同步检查 Try 与参数控件输出，以及 `-1`／`adaptive` 的 JSON 请求原值。当时 Chat 控件验证这两个值的隐藏展示；当前仅隐藏 -1 时长，adaptive 的展示回归见[模型说明](models.md#adaptive-三入口统一展示2026-12-05)。该测试使用真实组件与 Store，只有任务 API 被模拟，不等同真实后端验收。另补 Store 的“模型切换＋显式引用＋断线＋撤销重做”序列，验证按当前模型更新并保留版本原值。

本轮 8 个定向文件 79 项通过，包含真实菜单与 Try 同屏连续交互、参数请求原值、Store 事务、图保存、配置失败不重试、固定 action 和 Skill 分发。最后的 TypeScript 检查、production 构建和 diff 空白检查通过；大 chunk 提示仍存在。新增 DOM 回归文件遵循 `.test.tsx` 命名，按既有规则被 Git 忽略，未强制添加。

最终生产预览的 `canvas-toolbar-smoke.mjs` 通过，无页面异常。该脚本覆盖隔离画布基础交互；模型切换／Try／参数连续流程由上述真实 DOM 与隔离任务 API 测试覆盖，未调用真实生成服务。

Entity 的主体字段、视图键名和普通结果的取值差异见[三接口字段对照](canvas-image-node-interface-comparison.md)。

## 组模板实例化与协议边界

`CanvasGroupTemplate` 直接描述 `templates.group.groupData`，与普通任务节点分开。框选和程序化建组共用 `buildGroupNodeData`：深拷贝模板，以一个 UUID 设置组根 `id`，替换实际名称、位置和尺寸，保留 `source/version/nodeType/kind`。组根不含 `groupId`。成员取当前选区，不复制 `group.nodes` 中的示例成员；成员自身 ID 和当前版本保持不变。

接口组根与内部图根都不含 `groupId`，React Flow 组根没有 `parentId`。`canvasGroupData.ts` 负责双向转换，并拒绝仍携带已退役字段的组根；内部空 `status/connections/inputs/content` 仅用于图算法，不写回组协议。完整字段表及保存加载约束见[UUID 组根协议](flows.md#uuid-组根协议与内部父组边界)。

组根删除 `groupId` 依据用户 2026-11-21 提供的当前 `node-templates` 截图；本次直连 GET 被本机代理拒绝，未取得登录态完整响应。组模板中的版本 0、source 空字符串和坐标／尺寸 null 是已有样例原值，实际创建只替换身份与布局，不预加版本。图片和视频成员沿用现有普通任务协议，仍由成员 `groupId` 指向组 UUID。

组协议适配验证：6 文件／93 项定向测试、类型检查、生产构建及 11 个生产预览隔离场景通过；组场景实际执行快捷键建组、重载和解组，检查成员 ID 保留、组 UUID 和无重复保存。详见[流程验证](flows.md#uuid-组根协议与内部父组边界)。

## 节点字段缺失与显式参数编辑

`buildTaskNodeDefaults` 深拷贝完整模板并清理占位数组；创建时仅使用配置明确给出的模型和当前模型确实声明的默认能力。参数只保留当前层且模板已有映射的字段，不补模板未定义的字段，也不保留其他模式的占位参数；模型版本保留模板原值。

`buildCanvasModelSelectionPatch` 在用户明确选择时修改当前 inputs，保留节点输入容器的结构检查。切换模型清空模式和旧参数；选新模式后记录可选 `inputs.capability`，只写当前层选中的原始参数值。无模式或空参数时删除旧可选层，不补空字段；模型版本沿用节点原值。图编辑、加载和接口回写不自动初始化参数，发送时按当前目录键投影而不补值。见[节点模型层级](models.md#节点模型层级与提交原值)。

本轮节点流转回归、构建及真实接口核对范围见[严格节点复核验证](canvas-resource-flow.md#本次严格节点复核验证)。
