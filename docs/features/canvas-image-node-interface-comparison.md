# 图片与 Entity 的三接口对照

## 下划线协议迁移（2026-12-03）

三接口节点公共字段已经使用下划线：node_type/group_id/job_id/media_inputs/selected_result_id/media_type/asset_id/http_url/thumbnail_url/file_format/aspect_ratio。成功结果属性平铺；空白模板的 results[].parameters 仍只是模板扩展。上传外层 result_data 与节点结果分开读取，不能用外层媒体信息补节点。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方字段表已同步为当前 key；带日期的联调记录只说明当时的验证范围。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

本文记录同一素材从三个来源进入画布时的取值路径。两个图片实例来自上传与创作档案转换的成功响应；Entity 样例记录其自身返回字段。此表用于人工定位数据边界，前端不以模板响应核验上传或转换节点是否逐字段相同。

| 来源 | 节点路径 | 该来源的约束 |
| --- | --- | --- |
| GET `/imagestudio/imgapi/v1/canvas/config/node-templates` | `data.templates[kind].nodes[]` | 空白节点内的空字符串、null 和结果占位用于描述结构。普通组壳使用 `templates.group.group_data`，`group.nodes` 是成员 |
| POST `/imagestudio/imgapi/v1/image/upload_result` | `data.items[].result_data.nodes[]` | `is_canva:true` 的上传图片含 `source:"upload"`、`version:0`、`status:{}`、数值 `position` 与 `size`。外层 snake_case 字段属于上传回执 |
| POST `/asset/v1/nodes/convert` | `data.nodes[]` | 档案图片样例含 `source:"archives"`、`position:{}`、可空布局宽高，以及 `status:{state:"success",job_id:null,error:null}`。Entity 直接读取转换结果自己的 `task/entity` 节点 |

| 用途 | 图片、视频、音频结果 | Entity |
| --- | --- | --- |
| 身份 | `content.selected_result_id` 与 `content.results[].id` 匹配；`asset_id` 为业务素材 ID | Entity 使用 node.id；结果 id 与 asset_id 只标识结果和素材，不关联主体业务 ID |
| 连线 | 两端引用对方画布节点的 `id`，各保存 `role` 和可空的 `order`；服务端在连接容器或引用上的附加字段也保留 | 使用同一连线结构；图片展示顺序按 main、triple 读取 |
| 展示 | 当前结果的 `thumbnail_url` 字符串，缺少时显示空态 | main、triple 结果各读 `thumbnail_url` |
| 预览、下载 | `http_url` 是原文件地址，下载另需 `name` | 图片预览读各自 `http_url`；沿用现有下载按钮能力 |
| 存储地址 | `url` 保持后端原值，可为 GCS 地址 | 结果中的 `url` 保持原值 |
| 媒体信息 | `width/height` 为数值或 null，`file_format` 为字符串。仅使用已返回字段 | 结果保留 `width/height/aspect_ratio/resolution/file_format/size` 原值 |
| 人脸审核 | 当前结果优先读取 `is_asset_registered`，兼容 `isAssetRegistered`，明确为 true 时显示图标。[节点生成](runner.md#审核成功回写与保存)或[会话普通图片](chat-asset-audit.md#普通图片通过后回写画布)明确通过时更新对应结果，仍选中该结果时同步节点顶层 | 每个视图按相同双命名规则读取自己的审核标记，会话审核不修改 Entity |

主体新结构示例与完整字段表见[Entity 新结果协议](canvas-entity-results.md)；名称来自 node.name，主图和衍生图按 results[].type 查找，公共信息按 main → triple → audio 读取。

图中没有 `ports`、`ui`、`status.progress`。结果不再生成 `title/sourceRef/availability/storageUrl/assetName/assetRefId`；不从回执顶层回填字段，不从浏览器探测素材宽高或时长。组件展示所需的下标和 React Flow 数据只在浏览器使用。缺少必要身份时阻止入图，缺少可选展示信息时省略相应展示，缺少下载字段时提示。

本次用户提供的上传图片样例中，`result_data.nodes[0]` 的节点 `id` 是服务端生成的 `image-upload-…`，`position` 为 `{x:40,y:320}`、外框 `size` 为 `320×208`，结果的媒体 `width/height` 均为 `0`。这三个维度分别是节点身份、画布布局和媒体像素元数据，不相互替代。拖入文件时先插入带 `__canvasUploadPlaceholder: true` 的浏览器进度节点，此标记和占位 ID 不进入卡片包；结果节点到达后保留服务端身份、版本、尺寸和结果字段，运行态位置采用占位节点的最新位置，再由该位置生成 `nodes/save` 的节点 `position`。上传结果原始坐标仍保留在浏览器 `data.graphNode` 中用于协议追溯。接口样例由用户提供，本次请求当前模板被本机代理拒绝，未取得当前登录态响应。

## Entity 转换空状态与主体发送边界

Entity 新模板与转换响应见[新结果协议](canvas-entity-results.md)。模板状态为 idle，实际转换样例的 state/job_id/error 为 null，原样保留。content.selected_result_id 为空字符串，results 携带 main、triple 及可能的 audio，inputs 为空对象。

Chat 的 Entity 与创作档案均发送完整转换节点作为 museAssets 单项；上传仍发送完整 uploadResult。Entity 结果使用 snake_case 字段，原节点与冻结请求不被展示投影改写。

## 完整节点保留边界

画布入口只从上表路径取节点；[素材投影](canvas-resource-flow.md#新增素材的局部摆放)中的 `projectUnplacedCanvasResourceNodes` 对普通素材保留原检查，Entity 直接消费返回内容。画布节点身份冲突及图关系仍使用既有保护，不比较三个接口或模板的字段全集、状态枚举和可空值。解析后仍使用原始节点对象，未知附加字段不因前端尚未展示而删除。接口外层的文件地址和尺寸仍只属于上传回执，不用于补节点。明确退役的节点顶层 `ports/ui` 仍由图协议拒绝，不会在保存时静默剥除。

[双列续排](canvas-node-placement.md#批次与避让)只读取投影后已有的连线关系和卡片外框。参考上传从占位切换到正式节点时，同步替换本页排版游标中的 ID，保存继续采用正式身份和最新位置。刷新后以已保存的节点关系重新识别下一格，三个接口均不增加列号、行号或续排字段。

2026-11-21 本轮匿名请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未获得当前登录态模板。上述调整以用户提供的上传／转换样例和当前代码核对；未验证三个真实接口的在线返回，也未声称它们逐字段一致。
