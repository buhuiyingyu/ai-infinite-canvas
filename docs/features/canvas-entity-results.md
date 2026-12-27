# Entity 画布结果协议

## Entity 图片卡片悬停投影（2026-12-17）

`EntityNode.tsx` 通过节点根容器的后代选择器，仅为自身 `data-entity-views` 内的主图与衍生图卡片增加悬停投影：`0 6px 18px rgba(15,23,42,0.18)`。默认无新增投影，鼠标移出后恢复，过渡为 150ms；减少动态效果偏好下关闭过渡。两张卡片分别响应自身 hover，图片尺寸、位置、圆角、点击行为与审核标记不变。共用 `EntityImages` 和会话中的图片预览不增加此效果；未新增状态或独立界面职责，沿用现有节点组件。

验证：隔离 Edge 挂载真实 Entity 节点，默认两张卡片投影均为 none，分别 hover 时仅当前卡片出现投影，移出后恢复；悬停前后的卡片坐标和尺寸一致。`git diff --check` 通过；未重复执行类型检查或真实后端联调。

## Entity 节点名称胶囊（2026-12-17）

`EntityNode.tsx` 将原灰色名称行与内部分类标签合为左上角紫色胶囊，跨在节点上边框处，显示 `@名称 · 分类`。背景为 `#7b5bff`，白色 11px 半粗文字、20px 行高、全圆角与轻阴影。标签绝对定位且宽度受节点限制，不额外占据布局高度；根容器不增加顶部留白。按最新明确的间距要求，名称标签底边到图片卡片顶边的净间距为 8px，与左侧内边距一致。标签高 20px 且跨边框一半，因此顶部内边距设置为 18px（10px 半标签高度 + 8px 净间距），左右及底部保持 8px；节点高度随内容自然计算。长名称单行省略，原生 title 提供完整内容。

名称仍读取 `data.label`，分类仍按结果 main→triple→audio 的既有优先级读取 `function_type`，缺少已知分类时仅展示 `@名称`。本次只调整节点标题展示，未新增状态或独立业务职责，保留现有组件；图片、连线、工具栏和节点字段读写不变。当前 node-templates 请求受本机代理连接失败影响（HTTP 000），未核对当前响应；本次不涉及协议调整。

验证：隔离 Edge 挂载真实 `EntityNode`，检查标签内容、紫底白字、11px 字号、20px 高度及跨边框位置，长名称省略与完整 title、无分类时不显示分隔符均通过。首次验证脚本误用 React DOM 的具名导入，改为当前 Vite 模块的 default 导出后通过；`npm run typecheck` 退出 0。未执行真实后端联调。

最新间距核对以名称标签底边为测量起点，不以节点外框顶边为起点；此前顶部 32px 与四周统一 8px 均为已被替代的样式。此次仅调整顶部样式，不涉及节点结构或业务逻辑。

隔离 Edge 实测：标签底边到图片顶边为 8px，与左侧 8px 内边距一致；顶部实际内边距为 18px，右侧与底部仍为 8px。

## Entity 节点外框三态配色（2026-12-17）

`EntityNode.tsx` 在自身 `NodeShell` 调用处覆盖背景与边框色，依据[原型站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/) 的 `.canvas-group-frame` 状态规则：

| 状态 | 背景 | 边框 |
| --- | --- | --- |
| 默认 | `rgba(123,91,255,0.035)` | `rgba(123,91,255,0.4)` |
| 未选中悬停 | `rgba(123,91,255,0.06)` | `rgba(123,91,255,0.62)` |
| 选中（含悬停） | `rgba(123,91,255,0.08)` | `rgba(123,91,255,0.95)` |

悬停覆盖仅在 `data-selected=false` 生效，选中后悬停保持选中色。不修改公共 `NodeShell`、普通节点、图片背景、标题、圆角、边框粗细、阴影、布局或交互。仅调整现有组件外观，没有新增界面职责，无需拆分。未改变 Entity 节点字段、结果读取与保存适配；尝试读取当前 node-templates 接口时本机代理不可达，返回 HTTP 000，未取得当前响应，不能据此声明完成当前接口核对。

验证：独立 Edge 在 `ReactFlowProvider` 中挂载真实 `EntityNode`，使用已有结果结构的隔离样例，默认、hover、选中、选中后 hover 的计算背景和边框色均与表格一致；虚线仍为 1px，普通 `NodeShell` 背景仍为 `#f7f9fc`。首次隔离挂载因加载不同版本查询串的 React Flow 模块导致 Provider 不匹配，检查脚本改为复用组件的模块 URL 后通过。`git diff --check` 通过；未重跑类型检查、业务测试或真实节点转换与保存。

## Entity 不提供媒体预览按钮

Entity 节点不进入普通媒体的分栏 Dialog。`EntityNode.tsx` 排除配置中的 preview 动作，并删除预览地址禁用判断；`EntityImages.tsx` 只渲染图片、加载提示和审核图标，移除 canPreview 与打开弹窗的状态依赖。聊天 `ChatReferencePreview` 保留悬浮双图展示，但不提供点击放大入口。查看主体描述等其他既有动作不变；下文历史验证中的点击预览属于旧行为。此次移除不改变节点结构，模板 GET 仍为 HTTP 000，依据已有真实模板核对，未宣称已验证当前在线响应。


## 下划线协议迁移（2026-12-03）

新版 convert 与 node-templates 的 Entity 字段统一为下划线。results[].is_asset_registered 保留 isAssetRegistered 读取兼容，新键优先；成功回写同步已存在旧键，不创建节点顶层标记。描述与分类均恢复原有 main→triple→audio 的非空优先级。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

本文说明 2026-12-03 下划线 Entity 节点结构在画布、会话、预览、审核和保存中的使用方式。依据是本次用户提供的 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 和 `POST /asset/v1/nodes/convert` 响应，以及后续确认；不兼容旧 `content.entityObjects`。主体库列表、详情、编辑的 DTO 属于独立业务接口，不因画布节点升级而改名。

## 接口与节点身份

- 转换请求仍通过 `entityIds` 传主体库选中的真实业务 ID。业务 ID 仅用于发起请求，前端不从返回节点反推、不建立主体 ID 映射，也不按主体 ID 去重。
- 转换接口每次返回新的 node ID；同一主体可重复添加。前端直接消费 `data.nodes`，Entity 按响应顺序布局，不依据请求数组位置推断对应关系。
- 画布连线、会话引用、删除、审核回写和持久化都使用节点 `id`。同一主体的两个节点可以独立使用；同一节点的重复会话引用仍按节点身份去重。
- 普通档案仍按原 `asset_id` 规则匹配与排序，普通媒体与 Entity 都直接消费下划线字段。
- 不补写节点身份、状态、尺寸、结果或默认字段；不新增 Entity 字段校验、类型／数量业务检查、旧结构读取或回退。已有画布节点 ID 冲突保护、连接约束和异步作用域保护继续使用。

## 字段与数据边界

| 字段 | 类型及样例 | 消费约束 |
| --- | --- | --- |
| `id` | string；模板为 `""`，转换为后端 node ID | 实际添加直接使用转换值；不使用主体业务 ID 或前端 UUID 替换 |
| `version` | number；样例为 `0` | 原样保留，不预增 |
| `node_type` / `kind` / `source` | `"task"` / `"entity"` / `"entity"` | 按节点 kind 分发，Entity 不套普通结果 media_type 等于 kind 的检查 |
| `name` | string | 名称来自节点，结果的空 name 不覆盖节点名称 |
| `group_id` | string 或 null；样例 null | 保留组关系；用户建组由现有画布逻辑更新 |
| `position` | `{x:number\|null,y:number\|null}`；转换样例均 null | React Flow 计算展示坐标，实际布局坐标经原保存适配器进入保存节点 |
| `size` | `{width:number\|null,height:number\|null}`；样例均 null | 原始尺寸保留；600px 展示宽度属于 React Flow style，不覆盖协议尺寸 |
| `status` | `{state:string\|null,job_id:string\|null,error:null}`；模板 idle，转换 null | 样例原值保留，不把 null 改成 idle 或 success；其他错误结构沿用共享图类型 |
| `connections` | `{incoming:[],outgoing:[]}` | 连线按现有[连接协议](canvas-config.md#两端-connections-同步)维护 |
| `inputs` | object；样例 `{}` | 完整保留，不填模型、提示词等字段 |
| `content.selected_result_id` | string；样例 `""` | 原样保留；Entity 展示按结果 type，不依赖或自动设置选中 ID |
| `content.results` | 结果数组 | 直接保存原始结果和扩展字段，不从模板补缺失结果 |
| `results[].id` | string；模板为空，转换为结果 ID | 与 node ID、asset_id 分开，审核回写使用结果身份 |
| `results[].type` | `main / triple / audio` | 用户确认每种最多一个，前端按 type 读取，不增加数量校验 |
| `results[].media_type` | 图片为 image，音频为 audio | Entity 可包含不同媒体；本次只展示与审核 main、triple 图片 |
| `results[].asset_id` / `name` | string | 视图素材身份与文件名，直接保留，不充当主体业务 ID |
| `results[].url` / `http_url` | string | 分别为存储地址、预览地址；不从外层回执或浏览器解码补齐 |
| 图片 `thumbnail_url` | string | 缩略图直接读取，不以原图或另一结果代替 |
| `results[].is_asset_registered` / `isAssetRegistered` | boolean 或 null | 每个结果自己的审核标记；不额外补节点顶层标记 |
| `results[].description` | string；尚未补齐时可缺失 | 只用于展示，按 main→triple→audio 读取首个非空描述，不改写结果字段 |
| `results[].function_type` | `role / character / prop / scene`；空模板为 `""` | role（用户转换样例）与 character（此前确认值）均显示角色，prop 显示产品与道具，scene 显示场景；直接映射展示，不改写原值 |
| 图片 `width` / `height` | number 或 null | 样例主图 1024×1024、衍生图 2752×1536；不修改像素尺寸 |
| 图片 `aspect_ratio` | string | 样例 `1:1`、`43:24`，原样保留 |
| 图片 `resolution` | string 或 null | 模板空字符串，转换样例 null；不补默认分辨率 |
| `file_format` | string | 图片样例 png，音频模板为空，保留接口值 |
| 图片 `size` | 当前样例 null；共用结果类型允许 number 或 null | 不计算、不补值；数字单位未由本次样例确认 |

模板中的空 ID、空地址与 null 是模板占位，不代表真实素材。普通空白节点创建仍由现有模板入口处理；实际转换、会话与保存直接携带真实节点，不用模板补图或补音频。上表是响应说明与 TypeScript 消费范围，不意味着前端增加运行时必填检查。接口未定义的默认值均不自行设置。

以下是新结构节选，不是完整保存请求：

```json
{
  "id": "node-example",
  "node_type": "task",
  "kind": "entity",
  "source": "entity",
  "name": "运动",
  "content": {
    "selected_result_id": "",
    "results": [
      {"id":"main-result","media_type":"image","type":"main","asset_id":"main-asset","description":"主图描述","function_type":"character","http_url":"https://example.test/main.png","thumbnail_url":"https://example.test/main_preview.png","is_asset_registered":false},
      {"id":"triple-result","media_type":"image","type":"triple","asset_id":"triple-asset","description":"衍生图描述","function_type":"character","http_url":"https://example.test/triple.png","thumbnail_url":"https://example.test/triple_preview.png","is_asset_registered":false}
    ]
  }
}
```

## 入口、展示与会话

`canvasContent.ts` 的 `readCanvasEntity` 读取三种结果和公共信息；`readCanvasEntityImages` 只提供主图、衍生图。公共信息按约定优先级读取属于展示投影，不修改 results，不创建第二份协议对象。

`canvasResourceNodes.ts` 直接消费 Entity 转换结果；`connectCanvasEntitiesToNode` 每次转换并连接新节点，取消按主体 ID 复用。空间页新建画布、画布主体浮层与首页会话采用同一边界。首页列表每次点击都添加，移除通过素材条完成；删除主体库条目不按业务 ID 删除已经转换的会话节点。

`EntityImages.tsx` 从原 `EntityViews` 提取，画布与会话预览共用；主图白底、角色主图 9:16、其他主图及衍生图 16:9，保持完整居中显示。只有衍生图时显示衍生图，不伪装成主图；按 type 标注预览和审核名称。会话预览使用 http_url，画布缩略图使用 thumbnail_url。音频没有播放器，也不参与人脸审核；完整音频结果仍在节点内原样传递，分类字段可按约定作为最后来源，描述按 main→triple→audio 读取首个非空值。

悬停预览中的主图及衍生图审核通过图标统一为 16px，由 `EntityImages` 的既有 `preview` 分支控制，覆盖首页、AI 对话素材条、正文引用、消息附件及节点上游引用预览。右上角定位、审核显示条件与预览交互保持原逻辑；画布主体图片继续使用 24px 图标。此次只调整现有展示组件，没有新增独立界面职责；不修改节点字段或结果适配。已对照 `src/api/canvasConfig.ts` 与[模板核对依据](canvas-config.md#画布节点结构核对依据)，当前模板 GET 返回 HTTP 000，未取得最新响应。

本次尺寸调整的类型检查与 `git diff --check` 通过，并核对各入口均复用 `ChatReferencePreview → EntityImages preview`；未执行浏览器视觉验收或真实接口联调。

会话素材条、@ 候选、消息附件、历史回显、下游参考卡及节点操作全部读取新结果。名称取 node.name，分类和描述使用共用优先级。`ChatSelectedEntity` 浏览器状态只保存 `reference`，不保存主体 ID；`auditViews` 是从图片结果派生的显示／审核数据，不新增接口字段。

`museAssets[]` 的每个 Entity 单项仍是完整节点；`museRefs` 为 `{id: node.id, type:"entity", name:node.name}`，正文引用需要时沿用 range。新选择保留转换快照，已有画布引用通过保存适配器读取当前完整节点。新节点仍在受理后落图，同次重试复用冻结请求；两个同主体节点不会合并。

审核按节点 ID、结果 ID、type、asset_id 和 url 匹配成功结果，只更新对应图片的 `isAssetRegistered`，不影响替换后的图片或音频，不补 Entity 顶层审核字段。请求快照与待落图副本仍隔离。

## 验证依据与范围

本轮尝试读取当前模板时，本机代理 `127.0.0.1` 拒绝连接，HTTP 000；未取得在线响应。实现与用例依据用户本次提供的新模板／转换样例，并采用后续确认的 function_type 枚举、每种结果最多一个、后端每次转换生成新 node ID，以及不兼容旧结构的要求。

定向验证覆盖新字段读取、公共信息优先级、音频数据保留与审核排除、同主体重复添加及独立删除、会话节点身份、主图缺失、审核结果身份保护、保存回读与历史展示。

- `npm run typecheck`、`npm run build` 通过；生产构建保留既有的 500 kB 分包提示。
- `node node_modules/vitest/vitest.mjs run` 加定向文件：画布结果／导入／图文档／布局／生成状态、会话审核／引用／受理／历史、首页／空间入口、生成执行、节点工具栏／动作和分组，共 27 个文件 499 项通过（包含修正旧结构断言后的复跑）。整批与构建并行时有一项 5 秒超时，构建结束后单独复跑所在文件 8 项全部通过；未运行全仓库测试。
- `node node_modules/vitest/vitest.mjs run scripts/entity-results.browser.test.ts` 的两项独立 Edge 检查通过。隔离画布覆盖同名节点、角色分类、主图／衍生图地址、仅衍生图、独立删除和不渲染音频；生产预览覆盖真实首页编辑器、连续选择同一主体、两次转换使用不同 node ID、两个独立附件和双图预览。业务请求全部隔离，检查后关闭本轮服务与浏览器。
- 新增 `src/page/canvaspage/canvasEntity.test.tsx` 与 `scripts/entity-results.browser.test.ts` 遵循现有测试忽略规则，仍为本地文件，执行通过不代表已纳入 Git 跟踪。
- `git diff --check`、变更文档的 UTF-8 与本地链接检查通过。
- 本次将独立图片展示职责提取为 `EntityImages`；其余较大的会话组件只传递已有预览数据或切换字段读取，未新增独立业务区域，不做无关拆分。

上述验证不等同真实后端联调；当前在线模板／转换响应未取得。

## 角色主图与分类修复（2026-11-30）

此前迁移只识别确认的 character，漏掉用户转换响应实际包含的 role，导致角色分类文案为空，主图错误使用 16:9。本次在 EntityNode 分类展示和共用 EntityImages 图片布局中直接识别这两个已知角色值，恢复角色主图 9:16、衍生图 16:9 及等高排列；场景、道具主图继续为 16:9。画布和会话预览共用修正，不补字段、不转换保存值、不添加校验或未知分类兜底。仅修改已有展示判断，无新增独立界面职责。

本次模板 GET 返回 HTTP 401，未取得登录态最新响应；依据用户提供的 role 转换样例与当前截图复现。浏览器回归改用 role 样例，并实测画布和会话主图比例、两图等高、分类文案以及 character／scene／prop 分支；`npm run typecheck`、`git diff --check` 与 UTF-8 检查通过；`node node_modules/vitest/vitest.mjs run scripts/entity-results.browser.test.ts -t "新结果在真实画布"` 的 1 项隔离浏览器检查通过，生产预览用例按名称过滤跳过。本次未重跑生产构建，未验证登录态真实后端。

## 迁移行为复核（2026-11-30）

逐项对照迁移前实现，检查画布／首页／空间入口、组与单节点加入会话、正文 @、消息历史、上游参考卡、预览、审核、请求快照、保存和重试。修正以下回归：

- Entity 工具栏曾被新增的图片 http_url 条件整体隐藏；恢复按选中、只读、运行状态和配置决定动作，预览本身仍按其原有地址要求禁用。无预览地址也可查看描述、添加会话，主体引用仍计作一个图片素材，不把主体当空白生成节点。
- 双图预览曾只从图片读取 function_type，遗漏音频上的公共分类。现在统一使用 readCanvasEntity 的 main → triple → audio 读取结果，经浏览器引用对象的 `entityFunctionType?: CanvasResult['function_type']`（可选，无默认值）传递给素材条、历史、@ 标签和上游预览；这是既有接口字段的展示投影，不补到结果对象、节点、museAssets、museRefs 或保存包，不为缺失分类设置默认值。audio 仍不展示、不参与图片审核。
- 共用双图组件恢复原预览的加载与失败提示。每张图片独立维护界面状态，地址变化后重新加载；不切换备用图片，不自动重试，不修改素材字段。
- 共用图片组件曾给画布图片按钮附加 nodrag／nopan，误禁用了原图片拖动热区；画布主图／衍生图继续可以拖动节点；此次移除点击预览后，画布和会话均仅展示图片。
- 画布来源删除时同步清除会话引用携带的图片展示数据，避免清空 URL 后仍能悬停看到旧图；保留节点身份和原有失效提示／发送阻止行为。

允许重复转换、使用后端新 node ID、按响应顺序消费、不读取旧 entityObjects、仅展示一个 main 与一个 triple，是已确认的协议变化，不恢复旧主体 ID 去重或旧多衍生图滚动。名称、分类、主图 9:16、衍生图 16:9、只读／运行态动作门禁、逐图审核、完整节点透传及受理后落图继续保留。

组件职责复核：图片加载状态放在 EntityImages 内部的 EntityPreviewImage；其他大组件仅传递已有公共分类值，不增加独立业务区域。模板 GET 再次返回 HTTP 401，当前在线响应未取得，继续依据用户真实转换样例核对。本轮 `npm run typecheck` 通过；18 个定向测试文件 276 项通过，覆盖导入、空间新建、首页会话、单节点／组加入会话、发送与重试、受理落图、审核、历史、上游引用、计数及保存。`scripts/entity-results.browser.test.ts -t "新结果在真实画布"` 的 1 项浏览器检查通过，实测角色分类与比例、图片拖动、预览点击、无图地址工具栏和模拟图片加载失败反馈；生产预览用例按名称跳过，本轮未重新构建。`git diff --check` 与变更文档 UTF-8／本地链接检查通过。
