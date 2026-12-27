# 素材与 Entity 入画布

## 同批文件上传与占位替换

画布选择、拖入、粘贴和节点参考区共用 [canvasMediaImport.ts](../../src/page/canvaspage/import/canvasMediaImport.ts)。预检后按客户端文件 ID 预留位置和临时连线。[公共上传服务](../engineering/media-upload.md#多文件上传)按申请下标分配签名，合并查询时按 `asset_id` 取回单项。每个成功项仍由原客户端 ID 找到自己的占位，使用该项的 `result_data.nodes` 替换，保留上传期间移动后的位置。等待与失败的占位不进入保存。画布聊天和首页会话分别保存每项原始上传回执，不把整个批次作为一个节点或一份引用。

本次匿名 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401。对照 [模板类型](../../src/api/canvasConfig.ts)、[模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)、[三接口字段对照](canvas-image-node-interface-comparison.md)和[上传样例](canvas-upload-template-field-comparison.md)核对图片、视频、音频的类型、来源、组归属、位置、外框、状态、连接、输入和内容。调度只处理申请位置、资产 ID 和客户端 ID，原样交付每项 `result_data` 和回执，不从模板或外层元数据补节点字段。当前登录态模板与真实批量上传响应未联调。

## 节点直接读取与图保护（2026-12-07）

`canvasResourceNodes.ts` 按 GraphNode 直接读取上传／转换返回的节点，不检查尺寸、位置、状态、输入、结果及其参数的字段类型或必填条件，不从外层回执、旧字段或模板补值。Entity 继续直接消费自身结果，普通节点仍检查结果 ID 去重、媒体与 kind 匹配及选中结果关联。节点身份、组归属、图关系和保存保护仍由现有业务操作执行。

当前 node-templates GET 返回 HTTP 000（本机代理拒绝连接），本轮依据既有真实模板样例、`canvasConfig.ts` 及[三接口对照](canvas-image-node-interface-comparison.md)核对，未验证当前在线响应。验证见[依赖移除说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。

## 下划线协议迁移（2026-12-03）

convert 返回的普通媒体和 Entity 都按下划线节点消费，上传画布节点读取 result_data.nodes。保留接口 node/asset/result 身份及原始空值；React Flow 只计算布局。Entity 描述读取 main.description；成功视频参数平铺，不回退旧 parameters。审核字段由共用读取函数兼容两种命名。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

当前 Entity 请求统一发送完整节点，字段、来源、历史回显和验证边界见[Entity 完整节点链路](chat-request-payload.md#entity-完整节点链路2026-11-26)。

## 新增素材的局部摆放

[素材投影](../../src/page/canvaspage/import/canvasResourceNodes.ts) 将节点校验和根卡排版分开。`projectUnplacedCanvasResourceNodes` 保留原始节点、组关系和展示尺寸，根卡暂以局部原点表示。按组索引成员，缺少组内坐标时沿用同组响应顺序与原有展示步长，已有的零坐标也保留。`projectCanvasResourceNodes` 继续为需要默认布局的调用方提供左上角对齐或整批居中。

档案与全局 Entity 确定次序后只计算一次网格，目标节点的 Entity 参考按目标左侧双列续排。文件上传只在创建占位时排版，正式回执通过校验后由 Store 从当前图和各自的历史快照继承占位位置。最终提交仍按入口处理避让与父组坐标，见[批次与避让](canvas-node-placement.md#批次与避让)。

批量上传、档案／全局 Entity、通用资源投影和节点参考统一使用双列，横纵间距为 `CANVAS_GRID_GAP = 80`。参考上传和 Entity 选择以目标左边界减 80 为右边界，首张靠近目标，第二张向左展开，刷新后从指向该目标的已保存连线和卡片边界识别末行。上传占位成功替换时延续正式节点身份对应的排版位置，不改变上传、转换或保存协议。

`appendImportedNodes` 最终提交时统一处理精确／自动模式。档案与全局 Entity 转换前冻结可见中心，忽略旧选区；返回后普通档案按用户请求顺序排列，Entity 按响应顺序排列，自动就近避让。节点参考上传及新增 Entity 在目标左侧；视频剪辑等关联转换优先按实际入线、其次按操作来源向右排列，固定一行两个，遇阻在原列向下避让，横纵间距均为 80，组内关联创建继承父组。全局素材按双列整批居中。两类布局和混合尺寸规则见[新增节点放置](canvas-node-placement.md)。

拖放文件、粘贴图片、工具栏选择文件和节点参考上传都在预检后整批放置占位，随即按 Toast“查看全部”居中缩放。一次粘贴同时带有有效工作流和图片时，先完成图片预检，再用同一批次提交工作流与占位的新增 ID。预检失败时只导入有效工作流，上传完成不补发缩放。只聚焦本次新增的节点，已有参考目标保持原位并沿用原连接规则。手动拖放和粘贴沿用指针落点，文件选择器使用打开时的画布中心。预检期间的新交互会取消自动选中，落图后已排队的聚焦或正在播放的动画仍可由用户打断。

正式结果保留占位最新位置、父组及选中态，不增加第二次撤销记录。恢复导入保留坐标。普通结果与 Entity 的服务端身份、内容和版本保留，保存继续使用现有布局适配，当前在线模板未取得。

创作档案、Entity 库和节点选择主体后，通过 `appendImportedNodes` 整批报告新增 ID。按来源和画布归属校验后，首个可测量帧按“查看全部”居中显示所有新增节点。上传占位替换只更新目标身份，逐项完成不重复移动视口。Entity 连线新增只聚焦实际新插入的主体，同主体再次添加也会产生新节点并立即聚焦。浏览器运行态事件、取消和字段边界见[新增节点视口聚焦](canvas.md#新增节点视口聚焦)。


本文记录画布编辑器、创作档案和会话共用的入图协议。字段对照见[图片与 Entity 的三接口对照](canvas-image-node-interface-comparison.md)。

| 用户操作 | 数据入口 | 何时写入画布 |
| --- | --- | --- |
| 手动创建空节点 | 对应类型的节点模板 | 创建时分配安全 UUID 与画布落点，模板版本 0 随完整普通卡片包自动保存。模型默认参数取配置 |
| 创作档案添加到画布 | 一次 POST `/asset/v1/nodes/convert`，`assetIds` 为选中 ID 数组 | 校验整批 `data.nodes` 后插入 |
| Entity 添加到画布 | 同一接口，`entityIds` 为选中主体的 ID 数组 | 直接使用完整返回节点整批插入 |
| 我的空间新建画布添加 | Entity 与创作档案两处均先以 `name: "未命名项目"` 创建项目，再以所选真实 `assetIds` 或 `entityIds` 调用同一转换接口 | 读取创建回执中的默认画布，校验整批节点并按读取版本保存成功后进入 Studio |
| 在画布或会话上传 | `async_upload` 传 `isCanva:true`，从 `upload_result.data.items[].resultData.nodes` 取节点 | 画布中先显示不持久化的进度占位；完整节点替换后才自动保存。会话中暂存节点直至发送受理，转换次数为零 |
| 画布引用到会话 | 已有节点 ID | 直接引用原节点 |
| Entity 加入会话 | 加入时按真实业务 ID 调用 convert，完整节点保存在 reference.canvasGraph.nodes | 发送时使用待落图快照，匹配 initial 后插入；不再次 convert，幂等重试复用原记录 |
| 视频剪辑导出 | `isCanva:false` 回执中的 `assetId`，一次转换取得视频节点 | 来源节点仍在原画布且整批验证通过后插入。缺少文件名或原片地址时提示 |
| 普通上传结果 | `isCanva:false` 返回业务素材 | 需落图时按真实 assetId 转换。只有 URL 的资源不能落图 |
| 画布或会话生成的图片、视频 | 任务返回的业务 assetId 交给转换接口 | 已有任务节点接收真实 results 和 selectedResultId，保留原连线和位置。重复会话回执复用已落图的结果 |

多个主体通过同一次请求的 entityIds 提交。Entity 直接按 data.nodes 的响应顺序消费，不建立业务 ID 映射，不检查返回数量是否等于所选主体数；同一主体再次选择时使用后端新节点。普通档案保持 assetId 排序，画布节点 ID 冲突仍由现有图保护处理。

转换请求的前端校验字段如下；接口层始终发送两组数组，未提供的一组由前端填 `[]`，不推断服务端默认值。单次总量从构建配置 `VITE_CANVAS_CONVERT_MAX_IDS` 读取，默认 30；此值仅限制每次转换请求，不限制页面勾选集合。

| 字段 | 前端类型与条件 | 含义与约束 |
| --- | --- | --- |
| `assetIds` | `string[]`，请求时必有 | 创作档案真实资产 ID；组内不得重复，每项非空且最长 200 字符 |
| `entityIds` | `string[]`，请求时必有 | Entity 真实主体 ID；组内不得重复，每项非空且最长 200 字符 |
| 两数组合计 | 1 至配置上限个 ID | 同一次 `POST /asset/v1/nodes/convert` 的数量约束；超限时在发请求前报错，后端仍须独立校验 |

完整请求体示例（示意 ID）：`{"assetIds":["asset-a"],"entityIds":[]}`。列表中的已选数量属于浏览器运行态；超过上限仍可继续勾选、取消选择和执行其他操作，但“添加到画布”与“新建画布添加”禁用。操作条只常显“已选择 N 项”，悬停或键盘聚焦画布添加按钮时提示“单次最多添加 30 项”；超限时追加“请取消 N 项”，禁用态也可通过按钮外层查看，按钮不额外显示信息图标，其中数字取当前配置。空间页创建项目前复用同一校验，避免超限后留下空项目。聊天加入、删除及清空使用各自已有规则，不因转换上限停用。

空间页入口使用 `src/page/spacepage/createSpaceCanvas.ts`：一次操作的创建 `operationId`、项目／画布 ID 和校验过的转换结果只保存在页面运行态，失败重试沿用它们；新的选择重新开始操作。读取默认画布后通过 `projectCanvasResourceNodes` 建立 React Flow 布局，再用 `saveProjectFlow` 按已读卡片包版本保存，不读取或保存服务端视口。若保存请求的响应丢失，重试先读取画布并核对节点身份，整批已存在时直接进入画布；仅部分节点存在时报错，避免重复插入。无弹窗，也不在请求前构造素材结果。项目已经创建而后续转换或保存失败时不自动删除项目；当前选择保留并提示重试。画布内上传完成的节点只通过图变更订阅进入 600ms 防抖队列，失败保留 dirty 并由保存状态提示；上传等待与失败占位不参与保存。实际数据形态仍以[三接口对照](canvas-image-node-interface-comparison.md)和[画布节点模板](canvas-config.md#画布节点结构核对依据)为准。

上述读取与保存是前端现有调用顺序；“新建画布添加”所依赖的画布获取、保存接口尚未就绪，真实服务上的节点持久化和回读未验收。接口契约核对、接入及两处入口的联调列在[我的空间接口待办](space-skill-pages.md#新建画布添加接口待办)，不得以本地隔离响应代替完成状态。

本次实现沿用 `src/api/canvasConfig.ts`、上述三接口字段对照和 `projectCanvasResourceNodes` 的现有节点校验。尝试读取当前 `/imagestudio/imgapi/v1/canvas/config/node-templates` 时网关连接失败，未取得实时模板或真实 `convert` 响应；定向测试使用隔离数据，只覆盖调用顺序、身份匹配入口、保存基线与重试，不将其视为真实接口联调。上线前仍须用登录后的当前模板、真实图片／视频／音频／Entity 转换结果分别核对结构和保存回读。

持久化的素材字段取自节点的 content。浏览器可以安排卡片位置、计算显示外框、渲染连接热区和操作按钮；画布文件上传的节点位置采用鼠标松手后占位节点的最新位置，上传结果中的数值坐标仍须通过完整性校验，但不覆盖用户选择的画布落点。上述界面尺寸不能作为媒体像素尺寸写入 results。连接关系写在节点的 `connections.incoming/outgoing`，工具栏从配置 `node_types[].slots.toolbar` 解析。每种媒体操作独立检查所需字段。转换错误和上传错误可提示用户，处理中只展示等待状态。

### 手动空白节点与上传结果的数据边界

用户提供的当前模板响应中，`text/image/video/audio/entity` 各取 `templates[kind].nodes[0]`，组壳另取 `templates.group.groupData`。空白任务的 `id` 为 `""`、`version` 为 `0`，`position.x/y` 与 `size.width/height` 为 `null`；`connections`、`inputs.mediaInputs` 和 `content.results` 中的空对象仅是字段占位，创建时不当作真实引用或结果。前端保留完整模板 node，为本次手动创建生成 UUID 和放置坐标；原始 `size` 保留在 persistedSize，展示外框不反写为协议尺寸，手动调整才修改该值。保存为 `nodeList: [{nodeId, data:{nodes:[完整节点]}}]`。无安全随机字节时创建失败，不退回时间戳拼接 ID。

本地文件拖入是另一条链：`useCanvasMediaInput.ts` 在 `drop` 时把鼠标屏幕坐标换算为画布坐标，单文件占位节点以该点为左上角；多文件以该点为起点按双列和 80 间距排布。`onPrepared` 插入带 `__canvasUploadPlaceholder: true` 的浏览器运行态节点，只显示上传进度；自动保存的变更检测和构图边界都排除它及其临时连线。`async_upload` 和文件传输完成后，`POST /imagestudio/imgapi/v1/image/upload_result` 的对应 `item.resultData.nodes` 必须提供一个完整节点；校验数值版本与坐标后用该节点替换占位，沿用服务端 `id/version/source/name/size/status/connections/inputs/content/isAssetRegistered`，只把浏览器运行态的 `position` 设为替换瞬间占位节点的最新位置，保留上传期间的拖动结果。占位 ID 与文件元数据不补写到服务端节点，原始上传节点仍保存在运行态 `data.graphNode` 中；构造卡片包时由 React Flow 当前节点的 `position` 写入持久化节点位置。只有替换后的真实节点进入 `nodes/save`；保存开始时读取当前节点快照，期间再次移动会由下一轮保存处理。多文件成功结果可按自动保存窗口合批，失败占位不阻断其他节点保存。示例中的 `results[].width/height: 0` 是接口返回的媒体字段，不用画布外框 `320×208` 改写；`status: {}` 也按原样保留。`resultData.nodes` 与外层 `item.http_url` 分属不同数据边界，不用外层地址补造节点结果。已有创作档案素材拖入仍走 `/asset/v1/nodes/convert`，不走本地文件上传结果。

上传返回的图片节点保留 `source: "upload"` 作为服务端来源字段；图片主图的拖拽热区不再依据该字段判断，上传、创作档案转换和生成图片都可从主图移动节点。浏览器原生图片拖出仍关闭，节点拖动后的位置走现有画布保存链路；其他热区见[画布说明](canvas.md)。

此前热区验证使用上传来源的隔离节点夹具，从主图拖动确认节点位置变化；当时生成来源主图仍固定。此历史结果不代表当前统一热区行为；当前网关请求仍受本机网络代理阻断，未对真实上传回执或保存回读做联调。

字段依据为用户提供的当前模板响应及单张图片上传结果：模板各空白任务为 `version: 0`、`position: {x:null,y:null}`、`size: {width:null,height:null}`；上传节点为 `version: 0`、`position: {x:40,y:320}`、`size: {width:320,height:208}`、`status: {}`。拖入落点修改保持这些接口字段及类型，只调整上传节点的运行态布局与后续保存坐标。定向测试用服务端坐标 `{x:40,y:320}` 与画布松手坐标 `{x:10,y:20}` 分离的样例，核对结果替换采用松手坐标；上传期间移动到 `{x:180,y:240}` 后，保存图仍采用最新坐标，并沿用服务端 ID 与版本；双文件样例核对第二个节点继续按既有间距排布。`npm run typecheck` 和上传／卡片包保存的 51 项定向测试通过；这些测试使用隔离数据，不能代替真实接口联调。本次重新请求当前 `node-templates` 被本机代理 `127.0.0.1:9` 拒绝，未取得实时响应；需在可访问环境用登录态响应和真实保存回读复核。

Entity 转换按后端确认与模板同形的约定实施。成功联调后，用真实 Entity 响应复核视图字段、批量对应关系以及保存重载。

拼图和单镜头生成按业务素材 ID 转换再更新目标结果。尺寸编辑上传时请求画布节点，用户选择覆盖时仅替换该镜头的真实结果，新建时插入返回的原节点。像素裁剪的计算不会写成素材元数据。

上传、档案转换及 Entity 节点入图时，`connections.incoming/outgoing` 的每项均须提供 `id`、`role` 和可空的 `order`。本地保存与回读使用同一结构。对端始终用画布节点 ID，结果的 assetId 仅标识素材，主体业务 ID 只用于请求转换。回读时根据节点种类定位界面句柄。[两端连线字段](canvas-config.md#两端-connections-同步)

## 候选、预览与审核

| 用途 | 普通素材 | Entity |
| --- | --- | --- |
| 业务身份 | `content.results[]` 中与 `selectedResultId` 及节点 `kind` 匹配的结果，其 `assetId` 为素材 ID | Entity 使用 node.id；结果 id 与 assetId 只标识结果和素材，不关联主体业务 ID |
| 画布展示 | 图片及视频封面读 `thumbnailUrl` | main、triple 分别读取自己的 thumbnailUrl |
| 预览、下载 | 原文件读 `http_url`，按同一素材结果的 `name`、`file_format` 和原链接依次[确定文件名](assets.md#素材下载) | 各视图预览读 `http_url`。模板未提供视图文件名，下载动作禁用 |
| 审核通过图标 | 当前结果 `isAssetRegistered === true` | 相应视图 `isAssetRegistered === true` |
| 元数据 | 有有效的 `width/height` 才展示像素尺寸 | 有有效值时使用当前视图字段 |

Entity 画布卡名称取 node.name，分类和描述按 main → triple → audio 的优先级读取 functionType / description。分类仅使用 character、prop、scene；缩略图和预览分别读取结果 thumbnailUrl、httpUrl，不补图。图片区域由 EntityImages 与会话共用；描述仍使用既有弹层，全部为展示投影，不写回结果。详见[Entity 新结果协议](canvas-entity-results.md)。

主图与衍生图区按相同高度左右排列，间距 12px。角色主图为 9:16、衍生图区为 16:9，左右宽度比为 81:256；其他类型两侧均为 16:9、等宽。主图带白色 `bg-white` 背景与圆角，图片绝对定位并以 `object-contain object-center` 完整居中显示，衍生图留白保持卡片底色。衍生图最多一个，位于右侧 16:9 区域；没有 triple 时，主图保留双列时的宽度并居中。比例与背景同时适用于可预览、不可预览及缺少缩略图的状态，不读取或改写视图的 `width`、`height`、`aspectRatio`。

Entity 的 React Flow 展示外框统一宽 600px、高度自适应，顶部另有 28px 高的只读名称行，名称位于卡片外且不提供编辑入口。转换落图与图文档重载共用 `nodeSizes.ts` 中的 Entity 展示宽度；导入时不再用接口 `size.width` 约束展示外框。接口 `size` 及保存节点原值继续保留在原始数据边界，不因 DOM 展示变化而修改；连线位置按实际端口层重新测量。

批量转换包含 Entity 时，根节点的默认横向排布步长为展示宽度加 80px，即 680px；组内兄弟含 Entity 且接口未给横坐标时也使用该步长，已给定的组内坐标原样保留。无 Entity 的批次沿用原有间距。此处只调整前端展示位置，验证包含原始 `graphNode`、`persistedSize` 不变及批量间距，结果见[画布主体展示](entity.md#画布主体-action-展示)。

历史验证记录：该阶段使用的旧 Entity 节点结构已退役，不作为本次协议依据。当前结构、接口不可达限制及回归范围见[Entity 新结果协议](canvas-entity-results.md)。

审核通过的 `IconShieldCheckFilled` 在画布结果和 Entity 视图中沿用主题蓝填充；共用 `FaceAuditIcon.tsx` 只在盾牌内部补白色对勾，不绘制外轮廓。该外观不改变审核字段及其判断条件。

导入时拒绝普通节点携带主体容器，也拒绝主体用普通媒体结果冒充视图。结果 ID 或类型不匹配时该结果不可用。选择其他候选仅变更 `selectedResultId`，原结果的地址、名称、尺寸与审核值保持在对应项上。原图和缩略图分别读取 httpUrl 与 thumbnailUrl；不互相补字段。原图存在时可用于生成，只有缩略图时不能生成。音频卡按接口名称展示播放控件，点击播放前不预取音频元数据。文本编辑保留 `content` 对象，手写空文档表示用户清空了正文。

## 上传结果与会话恢复

会话上传成功时保存服务端 `resultData.nodes`。发送时复用该节点，已在画布的引用按节点 ID 复用。主体在点击加入会话时按真实 `entityIds` 调用 convert，成功后才进入会话。创作档案浮层已移除加入会话及专属回写逻辑；档案添加到画布、已有画布节点引用与历史会话数据读取保留。发送阶段只复用已准备节点，不重复转换。普通项目资产联想与生成任务请求使用各自接口的字段，不能用于填补画布结果。


2026-11-21 Chat 实施补充：`convertChatResources` 在加入阶段校验节点并按真实业务 ID 匹配；`ChatSelectedEntity.reference` 保存可引用节点和 Entity 全视图审核信息。`materializeChatReferenceNodes` 只接收准备好的 React Flow 结构，删除无 type/position 时手造节点的旧分支。受理 initial 前不落图，受理后相同节点 ID 只插入一次；落图失败保留运行身份并报告恢复错误。

公共上传结果新增浏览器字段 `uploadResult?: MediaUploadResultItem`，保存原始查询条目；`canvasGraph` 仍是该条目的 resultData。Chat museAssets 当前已按用户确认发送完整 uploadResult、档案或 Entity 完整转换节点，具体边界见 [Chat 请求结构](chat-request-payload.md)。文字附件缺少合法节点协议时拒绝发送（B09）；已存在的画布文本节点仍可引用。

本轮再次请求 `http://localhost:8888/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未取得实时模板；本次使用现有字段对照与真实样例检查，不声明已和当前接口一致。图片、视频、音频和 Entity 的真实上传／转换／保存回读仍需登录态联调。对应测试和边界见[实施记录](../engineering/canvas-chat-upgrade-plan.md#10-本轮实施记录)。

### 节点原值与前端操作

画布和会话从 `upload_result.data.items[].resultData.nodes[]` 或 `convert.data.nodes[]` 取得完整节点后，以原对象作为数据基线；两接口的节点不与 `node-templates` 逐字段比较。普通素材入口保留落图所需检查；Entity 直接消费返回内容，仅沿用画布身份冲突与图关系保护，不用某一来源的 `status.state` 枚举约束另一来源。React Flow 的坐标、展示外框及上传进度占位与服务端节点分开；用户放置、拖动、改名、选结果和连线造成的字段变更才写入保存节点。未展示的节点顶层字段、`status` 附加字段、`inputs` 和 `content` 扩展字段随原节点保留；接口缺少操作必需的数据时直接报错，不从模板、上传外层或本地文件补造。

生成、拼图及图片编辑回写已删除结果拼接逻辑；现在只接收单个完整任务 node，更新时必须保持目标身份。聊天首次落图可使用一个完整 convert 节点，后续更新同样必须由后端返回完整目标节点。当前 txt 样例的资产节点不能覆盖原任务，错误直接暴露给联调，不补 ID、状态或其他字段。见[完整任务节点写回](runner.md#完整任务节点写回与接口缺口)。当前模板请求返回 HTTP 401，仍未核对登录态最新响应。

本轮进一步删除保存时借用 previous.nodes、补名称、空内容、展示尺寸和 idle 状态的路径；当前节点缺少必需数据直接报错。Chat 待落图快照也不再补节点类型或零坐标。空白节点创建保留完整模板，当前原 node 中已有但界面未展示的字段继续保留；这不用于补齐后端缺失字段，也不增加历史格式适配。

本轮复查 `npm run typecheck`、`npm run build`、`git diff --check` 通过；画布保存／模板创建与 Chat 目录共 27 个测试文件、259 项通过。覆盖缺字段拒绝、当前模板创建、原 node 与连线附加字段、空状态、组壳保存、上传审核及会话快照。生产预览下 `project-card-studio-smoke.mjs` 的 11 个隔离场景通过，含节点移动、删除和组卡保存；独占预览进程已关闭。构建保留已有的大分包提示。当前模板请求仍为 HTTP 401，测试使用已有样例与隔离数据，尚未验证登录态真实接口和生成整节点写回。

## 2026-11-21 Entity 空状态与完整转换节点

本次依据用户提供的 `E:/ai-project/convert.txt`（图片、视频两份响应）及 `E:/ai-project/entity.txt`（Entity 响应）核对。当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前登录态模板；不将样例验证报告为真实服务联调。

| 边界 | 实际取值与处理 |
| --- | --- |
| convert 完整响应 | 取 `data.nodes[]`，接口封装已返回该数组，调用方不再解包 data |
| 普通档案 | `source:"archives"`，结果在 `content.results`，按 selectedResultId 选主结果；完整节点保留 |
| `content.results` | 结果对象数组，type 为 main / triple / audio，每种最多一个；完整保留 camelCase 结果和扩展，字段与空值见[Entity 新结果协议](canvas-entity-results.md) |
| Entity 状态 | `status.state` 可为明确的 null；jobId/error 按样例为 null。不补 idle 或 success，不借主体 main_status/multi_views_status 推导节点状态 |
| 布局 | 接受档案 position:{}、Entity position:{x:null,y:null} 及可空外框；React Flow 计算数值位置和展示外框，data.graphNode 保留原始对象，媒体尺寸不补造 |
| Chat 本轮落图 | 先将完整节点写入 pendingSubmission.referenceNodes，200 后入消息列表，匹配 initial 后消费快照；不从气泡 assets 或 museRefs 重建节点 |

`canvasResourceNodes.ts` 的状态解析与状态必有判断均已允许 Entity 的明确 null，普通档案状态约束不扩大。`graphDocument.ts` 的原始状态类型与展示映射接受 null；未编辑时保存往返保留它。原始节点、content、主体全部视图和扩展字段沿用现有完整对象，不换 ID、不补结果、不改版本。

Chat 的 Entity 请求和落图快照均保留完整节点：`museAssets[]` 放 convert 的完整 `data.nodes[]` 单项，已有画布 Entity 读取当前协议节点。上传继续传完整 uploadResult，创作档案也发送完整转换节点。请求快照与待落图副本均保留已有登记标记，详见[Chat 请求结构](chat-request-payload.md)。

新增 `canvasResourceNodes.test.ts` 内置三份用户样例，验证直接落图、保存往返、会话转换只执行一次、快照落图及重复消费不重复插入。实际验证结果汇总见[聊天说明](chat.md#2026-11-21-entity-主体对象发送与空状态修复)。

## 全链路严格消费补充

导入入口要求每个普通运行态节点携带完整 `data.graphNode`；不再静默跳过无原节点的数据。只有明确标记的上传进度占位不参与协议连接同步和保存；占位尚无服务端节点身份，连线入口拒绝将其作为端点。节点、结果和连接扩展字段在投影、显式编辑及保存中持续保留，不检查不同接口的字段集合是否完全相同。

手动创建只支持当前模板的任务类型，组走独立 groupData 入口。配置明确的创建选项仅替换模板已有字段；缺少字段不会从配置补键，也不从能力列表选择第一项。加载和导入不推断生产层、创作阶段或审批状态。复制预先分配全部新 ID，保留完整字段和连接引用附加信息；文件导入不清空后端状态。浏览器布局、显式用户改名／移动／连线属于编辑操作，与补齐接口数据区分。

新增完整性回归位于 `src/page/canvaspage/nodeFlowIntegrity.test.ts`，覆盖整节点回写、字段缺失拒绝、多结果／ID 不一致拒绝、复制引用保留、输入编辑及当前恢复记录。测试不访问真实生成服务。

## 本次严格节点复核验证

本次严格节点流转复核：45 个文件／395 项隔离测试通过；最后模型字段边界补充另复跑 4 文件／25 项通过。覆盖当前完整节点替换、输入缺失拒绝、生成 ID／多节点拒绝、上传、Entity、聊天、Skill、复制、分组及保存。生产预览 `project-card-studio-smoke.mjs` 的 11 个场景通过；末轮 Skill、上传占位及模型字段边界补充由定向单测验证。新增测试遵循 *.test.ts 命名，沿用现有 Git 忽略规则。模板当前请求返回 HTTP 401，字段依据为用户提供的真实样例；未进行真实付费生成及服务端完整任务 node 回写验收。

最终 `npm run typecheck`、`npm run build` 与 `git diff --check` 均通过；构建仍有既有的大分包提示。文档 UTF-8 和本地链接检查通过。本轮生产预览服务已关闭。

## 从节点参考区上传

`importCanvasMediaFiles` 的可选浏览器参数 `targetNodeId?: string` 指定参考上传的目标画布节点 ID，默认不设置；它不发送到上传接口，也不写入节点协议。参考区在目标左侧安排初始落点，组内目标使用绝对画布坐标。多文件按双列排布占位，上传期间的移动仍保留。

参考区选中文件后，完成预检即创建上传占位节点，并按当前 `connection_rules` 和句柄建立“占位 → 当前节点”的 React Flow 预览边。该边与占位同属浏览器运行态：不写入真实节点的 `connections`，也由保存边界与占位一起过滤，上传中其他画布编辑仍可独立保存。预览边不生成参考卡片，避免把占位 ID 当成实际素材引用。服务端完整节点返回后，Store 以占位最新位置替换为真实节点，并在同一次图更新中把仍存在、仍符合当前配置且画布可编辑的预览边换成“真实节点 → 当前节点”的连线；此时才同步两端 `connections`、记录连线撤销历史并触发自动保存，参考卡片随真实节点出现。失败或结果无效时移除预览边，保留错误占位；用户在等待期间断开预览边后，成功结果只落图、不重新连线。切换画布或身份后的迟到结果不回写；目标删除、变为只读或连接规则变化时，成功素材保留在画布并提示未连接。普通工具栏、拖入和粘贴未传该参数，行为保持原入口语义。

字段依据仍为现有上传真实样例、三接口字段对照与 `src/api/canvasConfig.ts`：普通结果与 Entity 结果均读 camelCase 字段；服务端身份、版本、素材字段与运行态布局边界不变。本次请求当前 `node-templates` 被本机代理 `127.0.0.1:9` 拒绝，未取得最新登录态模板或真实上传回执，不声称完成实时接口一致性验证。

参考上传的连续回归已通过：双文件成功后使用各自服务端节点 ID 自动连线，实际触发卡片包自动保存；刷新恢复两条新入线。参考卡片断开后保存双方空引用，刷新不会恢复已断开的边，素材节点仍保留，目标的其他原有引用不变。验证保留真实前端上传和保存链路，仅模拟网络响应；57 项上传／保存／回读定向测试通过，详情见[连续回归](../engineering/development.md#上传断线与保存连续回归)。

本次加载期连线按[现有节点样例与字段对照](canvas-image-node-interface-comparison.md)检查 image、video、audio 参考节点的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content`：预览占位仅携带浏览器进度标记，不当作接口节点；成功后完整替换为 `/image/upload_result` 的 `resultData.nodes[0]`，接口字段及类型原样保留。定向测试核对加载期可见边、保存快照排除、服务端节点替换、失败清理与两端连接引用。再次请求当前 `/canvas/config/node-templates` 和 `/canvas/config` 均被本机代理 `127.0.0.1:9` 拒绝，未取得当前响应或真实上传回执。

本次定向运行 `canvasMediaImport.test.ts`、`graphDocument.test.ts` 与 `dag.test.ts` 共 58 项通过，包含上传占位和临时边不进入 DAG 执行；隔离生产预览 `canvas-toolbar-smoke.mjs --reference-cycle` 在延迟上传结果时确认两条占位入线可见、参考卡片只包含已有真实入线、保存图仍只有原有节点，随后验证真实节点连线、参考卡片、自动保存、刷新回读和逐条断线。React Flow 连线从右侧句柄外缘起笔，浏览器坐标检查据此取点。构建通过；类型检查仍被现有 `useChatReferences.test.tsx` 的 `PendingUploadsBar` 失效导入阻断，本次新增代码没有其他类型错误。浏览器接口使用夹具，不代替真实上传联调。

## 从节点参考区添加 Entity

`TaskNodeEntityPicker` 每次将所选 entityIds 批量转换为新节点，在当前节点左侧布局并建立 Entity 入线；不复用画布中同主体节点，不按主体业务 ID 匹配返回值。节点、连接和撤销历史仍一次提交，异步作用域与连接规则保留。主图读取 results[type=main].thumbnailUrl。

服务端节点原样保存在浏览器 `data.graphNode`，仅 React Flow `position` 按目标绝对坐标安排在其左侧；不补造 `id`、`version`、`source`、`status`、`size`、`inputs`、`content` 或素材结果。新节点与连线原子写入 Store。保存卡片包时，双方 `connections` 分别增加 `{id: 对端画布节点 ID, role: 来源节点 kind, order: 目标入线序号}`；目标入线从 0 编号，主体业务 ID 只用于发起转换，不用于转换匹配或连线。参考卡片使用 Entity `results[type=main].thumbnailUrl`，这是结果的 camelCase 字段，与普通媒体各自独立读取。接口协议未新增字段，浏览器运行态的按钮、选择和布局不入持久化格式。

本次请求当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 与 `/canvas/config` 均被本机代理 `127.0.0.1:9` 拒绝，无法核对登录态实时响应；结构依据沿用[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[三接口字段对照](canvas-image-node-interface-comparison.md)和已有真实 Entity convert 样例。当前配置是否开放 `entity → image/text/video/audio` 需要在线响应确认；客户端只接受 `allowed: true` 的组合。定向测试以现有完整样例验证身份、连线、参考卡片、保存双方引用、撤销、配置拒绝和已有节点复用，未进行真实服务的转换或保存回读。


## 新增入口复核补充（2026-11-25）

上传结果同时修正当前图和仍保留的历史快照：撤销／删除期间完成不复活节点，重做恢复成功身份或失败状态。组内大图替换同步扩张父组，参考边的真实 ID 与两端引用保持一致。转换入口 `beforeInsert` 可返回连接数组，与整批节点原子提交，视频剪辑由此不再拆成两次撤销。远程帧在下载前捕获画布归属，避免下载后误写新画布。详见[入口全面复核](canvas-node-placement.md#新增入口全面复核与修复2026-11-25)。


## 会话落图的 Entity 宽度恢复（2026-11-26）

会话待提交快照只保存 id/type/position/data 等字段，不保存 React Flow style；此前受理后落图遗漏展示宽度，导致 Entity 按内容收缩，主图和衍生图挤成小卡片。`materializeChatReferenceNodes` 现在按 `getNodeRenderMetrics` 恢复 Entity 的 600px 展示宽度，`EntityNode` 根容器也使用同一规则，使已经落图但缺少 style 的节点恢复正常宽度。高度仍由图片布局自动计算，名称外置、角色主图 9:16、衍生图 16:9 和左右等高布局保持不变。

这只是展示尺寸修复，不修改 convert 节点的 size、content、身份、状态或 museAssets，原始 size.width/height 为 null 时继续保留。当前模板接口请求被本机代理拒绝（HTTP 000），结构依据用户提供的完整 Entity convert 样例及 canvasConfig.ts、canvasContent.ts，未核对最新在线模板。组件未新增独立业务区域，仅恢复根容器宽度，继续复用 EntityImages，无需拆分。

本轮验证：`npm run typecheck`、`git diff --check` 通过；`canvasResourceNodes.test.ts`、`useChatSend.acceptance.test.tsx`、`homeChatEntryRecovery.test.ts` 共 20 项通过。`scripts/entity-node.browser.test.ts` 首次 Vite 冷启动页面加载超时，单独重跑 1 项通过，验证有／无外层 style 的 Entity 均为 600px，以及名称外置、主图比例、左右等高、衍生图滚动、预览与连线。测试文件沿用现有 Git 忽略规则；未运行生产构建或真实后端联调。


## 图片视频上传阶段尺寸

上传申请前为占位卡整批排版。图片和视频按本地素材比例计算 460×460 基准面积的预览，长边上限 720，另计标题和边框，宽高未知时用 460×360。音频使用 460×220。临时比例只属于浏览器占位，不补齐正式素材结果。`projectUnplacedCanvasResourceNodes` 接收正式图片／视频节点后，按当前结果及处理状态估算展示尺寸，外层不再用接口 size 固定展示宽高。完成态依据[当前结果等面积布局](canvas.md#图片和视频等面积展示)计算宽度，缩略图自然撑高；结果宽高为 0 或 null 不妨碍退出固定阶段。原始 `data.graphNode`、`data.persistedSize` 和素材像素字段保留；占位位置、父组、身份替换及撤销重做时序不变。具体规则、字段边界及当前接口核对限制见[比例占位预布局](canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)。
