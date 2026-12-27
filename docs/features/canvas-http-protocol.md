# 画布 HTTP 下划线协议

## 结果与连线不再逐字段校验（2026-12-07）

`canvasContent.ts` 保留 `CanvasResult/CanvasParameters` 静态类型及实际读取逻辑，删除结果、参数和审核字段检查。`canvasConnections.ts` 保留连接类型及增删同步，不再检查 id/role/order 的基础类型。节点导入直接消费这些数据，仍保留结果身份和关联保护；图层继续保护节点身份、对端身份和关系一致性。

接口字段名、Entity 的独立结果读取、React Flow 适配与持久化格式不变，不裁剪扩展字段、不补造值。当前模板 GET 返回 HTTP 000，本轮使用既有真实样例与接口类型核对，未取得线上当前响应。下文结构表描述协议，不代表运行时字段检查。验证见[依赖移除说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。

## 音频字段统一为 enable_audio

依据用户最新确认，全部接口已经使用 `enable_audio`。前端移除音频字段映射：目录默认值、显式参数选择、节点参数回读、生成提交、首页与会话均直接使用原 key。`ChatComposerParameters` 仍为音频选项提供原有双列展示，只更换识别 key，没有新增界面职责或组件拆分。

音频值的类型、false/null 原值、fixed/default、参数筛选和缺失值处理保持原逻辑；人脸审核双命名兼容和此前撤回的 5 类逻辑均未改动。没有新增旧 key 数据清理或历史数据迁移。下方历史记录中提到的音频映射已由本节取代。

相关测试夹具同步使用 `enable_audio`；浏览器参数脚本删除模拟节点时的音频映射，运行时应提供后端更新后的 models 快照，不能继续用旧目录样例代替最新协议。当前实现只核对用户对 key 的确认，没有重新请求线上接口。

本轮验证：`npm run typecheck` 退出 0；11 个定向测试文件、194 项全部通过，覆盖目录解析、配置默认值、参数切换／回读、生成序列化、视频下游节点及共用控件。音频 true/false/null 原样往返，审核兼容和 5 类撤回行为由 `canvasHttpProtocol.test.ts` 同时回归。运行代码检索无旧音频 key 或参数映射表引用；未重新执行生产构建或浏览器端到端检查。

## 核对依据

- 用户提供的最新 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 响应；原样快照见 [node-templates.http.json](../../src/page/canvaspage/fixtures/node-templates.http.json)。包含 text、image、video、audio、entity、group。
- 用户提供的 `GET /imagestudio/imgapi/v1/canvas/config/models` 响应，版本 `7c00026a868b`：该历史样例的模型参数曾叫 `generate_audio`，节点使用 `enable_audio`。用户后续确认全部接口已统一为 `enable_audio`，本轮以该确认覆盖旧样例的音频 key；未取得更新后的完整在线响应。
- 用户提供的新版 convert 视频、Entity 响应及后端《画布节点数据结构（新旧对比） (1)》：当前生成成功结果、上传两阶段结构、成功媒体结果平铺属性。该文档区分空模板、生成结果和上传完成节点，不能互相套用字段全集。
- 用户提供的 `async_upload` 请求／响应及 `upload_result` 请求／响应：上传上下文和回执均使用下划线，节点路径为 `data.items[].result_data.nodes`。样例用于核对 key 和层级，不据此改变尺寸、状态、默认值或其他业务判断。
- 当前模板 GET 因本机代理连接失败返回 HTTP 000，未取得线上最新响应。本次使用以上真实样例与后端文档核对，不代表已经完成真实接口联调。

## 参数原 key 读写与审核兼容

本轮补充核对仅涉及 key 和访问层级。音频 key 已按用户最新确认统一，人脸审核兼容及优先级保持不变；不新增字段回退、默认值、类型转换或条件分支。若后续接入必须修改值或业务判断，需先向用户说明具体位置与影响并获得确认。浏览器运行态和独立业务协议不做全局改名。

模型目录、首页、AI 对话、画布 inputs.parameters、保存节点及生成请求统一使用 `enable_audio`。已删除 `PARAMETER_FIELDS`／`PARAMETER_KEYS` 及正反向映射，参数按目录原 key 读取和提交。未新增旧音频 key 回退、数据迁移或默认值处理。

`aspect_ratio`、`duration_seconds`、`resolution`、`quality`、`complexity` 及目录扩展参数均按原键使用。参数值保留 JSON 类型，包括 `false/0/null`、数组及对象；不以真值判断代替字段存在判断。新建、显式切换模型时继续使用目录明确给出的 fixed/default；加载和提交不补默认值。仅提交当前模型／能力声明且节点已有的参数。

人脸审核是保留双命名的例外：

| 位置 | 新键 / 兼容键 | 类型与规则 |
| --- | --- | --- |
| 模型 | `require_face_audit` / `requireFaceAudit` | 可选 boolean；新键存在时优先，只有 true 开启审核，无字段不推断 |
| 节点结果；上传原有节点顶层 | `is_asset_registered` / `isAssetRegistered` | 普通结果运行时校验为可选 boolean，不新增 null 接受范围；审核读取助手仍兼容双命名，新键 false/null 不回退旧 true |
| 审核批次响应 | `batch_id` / `batchId`、`source_url` / `sourceUrl`、`error_msg` / `errorMsg` | 按接口返回读取；此独立审核服务的请求仍沿用既有契约 |

成功回写写 `is_asset_registered: true`，仅当旧键已经存在时同步它；不为新节点创建旧键。审核身份仍核对 node ID、结果 ID、asset ID、存储地址，Entity 还核对视图 type，防止迟到结果误标替换素材。普通图片／视频的当前选中结果审核成功后，沿用原规则写入节点顶层标记，即使原节点没有该 key；Entity 只更新对应图片，音频不参与人脸审核。实现见 `src/lib/assets/assetRegistrationFields.ts`、`canvasAuditRegistration.ts`、`chatAuditMaterials.ts`。

## 节点字段

以下是共享字段的消费约束，不意味着给所有来源强制补齐同一组字段。空白模板的空 ID、空字符串、null 和数组占位只用于新建；真实上传或转换节点不从模板补素材信息。

| 当前字段 | 类型、含义及条件 | 前端处理 |
| --- | --- | --- |
| `node_type` / `kind` / `source` | string；媒体与 Entity 样例为 task，group 壳为 group；kind 区分六类节点，source 来自接口 | 直接读取；不再读取 nodeType |
| `id` / `version` | string / 非负整数；模板占位为空 ID、版本 0 | 转换和上传保留真实身份；空白创建替换 ID；保存版本由服务端确认 |
| `group_id` | 普通节点 string 或 null；group 壳不含该字段 | 直接读取；运行态 parentId 仅用于 React Flow 分组，保存回写 group_id |
| `position` | `{x:number\|null,y:number\|null}`；视频 convert 样例还允许 `{}` | 原始响应保留；显示布局计算真实坐标，用户布局按现有保存规则持久化 |
| `size` | `{width:number\|null,height:number\|null}` | 原始尺寸保留；浏览器节点外框不当作媒体像素尺寸 |
| `status.state` / `status.job_id` / `status.error` | state 可为 idle/queued/generating/success/failed/cancelled/null；job_id 为 string/null；上传 status 可为空对象 | 不因上传成功补节点状态；错误保留原结构；生成错误类型见 `src/api/canvasGeneration.ts` |
| `connections.incoming/outgoing` | 数组；每项 id、role、order，order 可 null | 维持真实引用；端口与工具栏属于前端配置，不写 ports/ui |
| `inputs.media_inputs` | 素材数组，`id/name/type` 均为必填 string。`range` 可选，类型为 `[number,number][]`，未定位时省略 | 按来源聚合全部 @，逐处校验 UTF-16 位置，计数按槽位的 type 计算。详见[字段与示例](canvas.md#节点提示词改用名称引用) |
| `inputs.model` / `skills` / `parameters` | 原模型对象／完整 Skill 数组／原始 JSON 参数对象 | 保留模型版本和服务端值；Entity inputs 保持 `{}` |
| `content.selected_result_id` | string/null；Entity 样例为空字符串 | 普通节点仅读取指定结果；Entity 按 type 读取，不把首图 ID 补成选中项 |
| `content.results[]` | 结果数组 | 原结构及扩展保留，成功媒体属性直接从结果读取 |
| `media_type` / `asset_id` | text/image/video/audio；asset_id 可缺失（历史结果）或 null | 不从 node ID、外层回执或本地文件补素材 ID |
| `http_url` / `thumbnail_url` / `url` | 可选 string/null，分别供预览、缩略图、存储地址使用 | 各入口读取正确层级，不从 gs:// 拼出 HTTP 地址 |
| `file_format` | 可选 string/null；上传可能是 MIME 或分类值 | 不假定一定为扩展名 |
| `aspect_ratio` / `resolution` | 可选 string/null | 原样保留，不能从宽高计算覆盖接口值 |
| `duration_seconds` / `enable_audio` | 可选 number/null、boolean/null；生成意图 | 成功结果平铺读取；不回退旧 results[].parameters |
| `duration_milliseconds` / `has_audio` | 可选 number/null、boolean/null；生成视频实测时长、实际有无音轨 | 与意图区分，不相互补值；convert 没返回就不创建 |
| 上传结果 `duration_milliseconds` / `duration_seconds` | 可选 number/null，单位分别为毫秒／秒 | 最新上传样例使用双时长，旧 duration 不再作为上传响应字段；各读所属层级，不从外层补到画布结果 |
| `fps` / `size` / `url_expires_at` | 可选 number/null、number/null（字节）、string/null | 缺失和 null 原样保留 |
| Entity `type` / `function_type` / `description` | type 为 main/triple/audio；分类含 role/character/prop/scene/空串/null；描述可空 | 描述与分类均沿用 main→triple→audio 的非空优先级；不改写原结果 |

成功视频结构节选（不是完整保存请求）：

```json
{
  "node_type": "task",
  "kind": "video",
  "group_id": null,
  "status": { "state": "success", "job_id": null, "error": null },
  "inputs": {
    "parameters": { "aspect_ratio": "16:9", "resolution": "360p", "duration_seconds": 6, "enable_audio": null },
    "media_inputs": []
  },
  "content": {
    "selected_result_id": "video-result",
    "results": [{ "id": "video-result", "media_type": "video", "asset_id": "asset",
      "aspect_ratio": "16:9", "resolution": "360p", "duration_seconds": 6, "enable_audio": null,
      "fps": 24, "size": 2683143, "is_asset_registered": false }]
  }
}
```

## 接口与运行态边界

| 接口或数据边界 | 当前处理 |
| --- | --- |
| `GET /imagestudio/imgapi/v1/canvas/config/models` | 直接保存目录；参数直接使用目录 key；模型审核字段双命名兼容 |
| `GET /imagestudio/imgapi/v1/canvas/config/node-templates` | `templates[kind].nodes`；组为 `templates.group.group_data/nodes`，不增加统一驼峰转换层 |
| `POST /asset/v1/nodes/convert` | 请求业务 ID 数组仍按该接口既有协议；响应 `data.nodes` 直接落图，普通媒体和 Entity 都读下划线 |
| `POST /imagestudio/imgapi/v1/canvas/generate/{text,image,video}` | 正文 context.project_id/flow_id、capability_key、graph.nodes；节点为下划线，受理读取 data.job_id，幂等键保留 |
| `POST /imagestudio/imgapi/v1/canvas/jobs/query` | 请求 flow_id/job_ids。响应 items[].flow_id/node_id/job_id/state/progress/result_graph/created_at/updated_at、not_found。生成中的 [progress](runner.md#生成清单的查询进度) 按 0～100 直接展示，仅更新任务运行态 |
| `POST /imagestudio/imgapi/v1/image/async_upload` | session_id/project_id/canvas_id/canvas_name/is_canva/source_system；files 项用 file_name、类别 file_type 和显式可空的 size/width/height/duration_milliseconds/duration_seconds/resolution/fps；申请读取 asset_id/upload_url/content_type |
| `POST /imagestudio/imgapi/v1/image/upload_result` | 请求 asset_ids；读取 items[].asset_id/fail_reason/result_data。不根据 status 枚举增加交付门槛，沿用既有结果／地址和失败原因判断；画布取 result_data.nodes |
| 卡片包加载与 `/asset/v1/flows/{flowId}/nodes/save` | 节点及 group_data 使用下划线；group_data 去除浏览器空业务容器，成员 group_id 保留。外层 flowId/nodeList/nodeId/operationId/isDeleted 等未确认变更，不全局改名 |
| 浏览器运行态 | React Flow parentId、展示 jobId、参数选择对象、ChatReferenceMedia、UploadedMedia 等保留自己的类型；这些不是服务端节点的兼容别名，不递归改名 |
| Chat、SSE、主体库、资产任务等独立业务接口 | 本次只调整其中实际消费的画布节点；generationOptions、museAssets 外壳、SSE jobId、主体库自身字段及旧任务 extras 维持各自协议 |

上传外层 `thumbnail_url` 可是存储地址，外层展示读 `thumbnail_http_url`；节点内读结果自己的 `thumbnail_url`。`is_canva: false` 的公共上传展示对象不等同画布节点。节点创建、复制、生成、查询回写、操作工具、预览、@ 引用、首页上传交接和保存均已更新直接字段访问。

### 按来源保留的 key 与层级

| 来源 | key／层级 | 读取边界 |
| --- | --- | --- |
| image/video 空模板 | `content.results[].parameters` | 模板扩展保持原结构；与 `inputs.parameters` 分开 |
| convert 视频 | `content.results[].resolution/aspect_ratio/duration_seconds/enable_audio` | 读取平铺字段，不增加嵌套回退或搬移 |
| 生成视频结果 | `duration_milliseconds/has_audio/url_expires_at` 等 | 按已返回字段读取，不要求 convert 或上传补齐 |
| 上传请求 | `project_id/canvas_id/canvas_name/session_id/is_canva/source_system`、`files[].file_name/file_type/size/width/height/duration_milliseconds/duration_seconds/resolution/fps` | file_type 为 image/video/audio；七个可选字段未知时传 null，不阻断上传；双时长从原始值分别四舍五入，[分辨率标签](../engineering/media-upload.md#上传分辨率档位)按图片长边匹配 K 档、视频短边匹配 P 档，音频为 null，fps 四舍五入；旧 duration 从上传请求与响应 DTO 移除，普通音视频改读响应 duration_milliseconds；完整定义见[公共上传字段表](../engineering/media-upload.md#请求与原始响应字段) |
| 上传申请回执 | `data.items[].asset_id/upload_url/content_type/result_data` 及双时长／resolution／fps | 申请回执与最终查询回执分别消费 |
| 上传结果查询 | 请求 `asset_ids`；响应 `data.items[].asset_id/status/fail_reason/result_data` 及双时长／resolution／fps | `result_data.nodes` 保留原始节点，外层字段不补入节点 |
| 上传结果地址 | 外层 `thumbnail_url/thumbnail_http_url`；节点结果 `thumbnail_url` | 各读所属层级，不合并同名字段 |
| 上传登记标记 | 节点和结果均可能有 `is_asset_registered` | 导入时不补标记；普通媒体当前结果审核成功后沿用顶层回写，保留双命名兼容 |

`src/api/mediaUpload.test.ts` 按用户两阶段上传样例覆盖完整上下文、`asset_ids` 请求、原始响应引用及内容不变，检查 `result_data.nodes` 层级没有被转换；样例标识与 URL 已替换为测试占位，未保存签名凭据。

## 验证与实施约束

`canvasHttpProtocol.test.ts` 使用真实模板快照核对六类结构中的任务节点创建、convert 平铺视频和 Entity、音频 true/false/null、审核命名优先级、缺失素材 type 不推断、生成与查询 HTTP 序列化。现有生成、审核异步身份、上传、分组、保存、引用测试一并迁移夹具。

生产预览沿用 `scripts/model-options.browser.test.ts`，注入真实模型目录，在三个真实入口操作参数并检查保存刷新、生成成功和 HTTP 正文；同时验证节点审核图标读取新键、旧键及新 false 优先。所有业务网络隔离。长 TSX 文件仅更新数据访问，原有独立预览和参数组件继续复用，没有新增可拆分界面职责。

本地测试和浏览器脚本受既有 `*.test.ts/tsx` 忽略规则约束；执行通过不代表已纳入 Git 跟踪。

## 本轮 key 与层级复核

以下记录属于此前一次 key 复核，当时仅补测试和文档，没有追加业务改动，但遗漏识别了累计差异中的 5 类行为变化；已按用户后续要求撤回，现状见下方撤回说明。

- `npm run typecheck` 退出 0。
- 定向执行 `canvasHttpProtocol.test.ts`、`canvasConfigRuntime.test.ts`、`chat/chatAuditMaterials.test.ts`、`import/canvasMediaImport.test.ts`（以上相对 `src/page/canvaspage/`），以及 `src/api/mediaUpload.test.ts`、`src/lib/assets/mediaUpload.test.ts`、`src/lib/assets/mediaUploadFailure.test.ts`：7 文件、100 项通过。
- 仓库模板快照与用户提供的 `node-templates` JSON 完整比较一致；核对了 models 样例的音频 key。未重新请求线上接口。
- 本轮只补测试和文档，业务实现未追加修改，因此未重新执行生产构建或浏览器验证。首次测试受沙箱 esbuild 子进程 EPERM 限制，允许执行本地测试后通过。

## 撤回超出 key／层级范围的 5 类行为

本次只撤回用户明确指出的行为变化，保留下划线字段、平铺结果读取、音频映射和人脸审核双命名兼容，不恢复整文件或其他已有改动。

| 范围 | 恢复的原有行为 | 回归依据 |
| --- | --- | --- |
| 上传 | 不按外层 status 枚举设置交付门槛，继续检查失败原因和所属场景需要的结果／地址 | `mediaUploadFailure.test.ts` 验证 status 为 0、2、缺失时，已有结果仍按原逻辑交付 |
| Entity 描述 | 按 main、triple、audio 顺序读取首个非空描述，不改原结果 | `canvasHttpProtocol.test.ts` 验证主图、衍生图、音频优先级 |
| 素材类型 | type 保持必填声明；计数与提交校验不从来源 kind 推断 | 同上，验证缺失／null 不计为图片且提交仍拒绝 |
| 结果校验 | 恢复嵌套 parameters 的原校验（key 为下划线）；普通结果审核标记只接受可选 boolean；扩展平铺字段不新增运行时校验 | 同上，验证扩展透传、嵌套参数拒绝非法值及审核标记不扩大 null 接受范围 |
| 审核回写 | 普通图片／视频当前结果通过时可新增顶层新标记；Entity 仍仅更新匹配图片结果 | 同上及原审核身份、迟到回写与会话保存测试 |

平铺结果的类型声明只服务于读取，不能解释为新增运行时验证。审核读取助手对 null 的既有处理属于保留的兼容逻辑，不意味着普通素材导入校验接受 null。模板与 convert 使用用户提供的真实样例核对，未重新请求线上接口。

本次验证：`npm run typecheck` 退出 0；定向执行以下 11 文件共 182 项测试全部通过。首次运行发现 Entity 的两条旧断言仍要求“只读主图”，已同步恢复原有描述优先级并复跑；普通结果校验与 Entity 展示类型分开，保留后者原有审核空值兼容。未修改依赖、配置或 UI，本次未重新构建生产包或进行真实后端联调。

```powershell
node node_modules/vitest/vitest.mjs run src/page/canvaspage/canvasHttpProtocol.test.ts src/lib/assets/mediaUploadFailure.test.ts src/page/canvaspage/canvasEntity.test.tsx src/page/canvaspage/canvasGenerationState.test.ts src/page/canvaspage/runner/canvasMediaGeneration.test.ts src/page/canvaspage/runner/canvasMaterialAudit.test.ts src/page/canvaspage/chat/chatAuditRegistration.test.ts src/api/mediaUpload.test.ts src/lib/assets/mediaUpload.test.ts src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/chat/chatAuditMaterials.test.ts --maxWorkers=2 --minWorkers=1
```

## 上一轮迁移验证记录（撤回前）

- 类型检查：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。
- 生产构建：`node node_modules/vite/bin/vite.js build --mode production` 退出 0；仍有既有的大分包警告。
- 单测：限定 `--dir src`，按每批 10 个文件、最多 2 个 worker 执行，修正相关夹具后复跑受影响文件。按每个文件最终结果合并，共 146 个文件，1590 项通过、23 项失败、5 项跳过。未将未完成的全量进程计为通过；全量进程曾因内存耗尽退出，改用独立批次完成检查。
- 23 项失败全部在隔离 HEAD 源码副本复现，涉及原有保存回执约束／版本、组布局尺寸、项目状态、存储及节点完整性断言；未为消除旧断言而放宽生产校验。各文件数量：`src/api/flows.test.ts` 1、`src/lib/flows/cardBundleSave.test.ts` 13、`src/lib/flows/groupPersistence.test.ts` 3、`src/lib/projects/projectService.test.ts` 1、`canvasOrganizeLayout.test.ts` 1、`chat/chatWindowSync.test.ts` 1、`nodeFlowIntegrity.test.ts` 3。最后三项路径相对于 `src/page/canvaspage/`。
- 新协议专项：真实模板六类结构、音频 true/false/null、convert 空值与平铺结果、审核双命名／优先级及 HTTP 序列化共 23 项通过；Entity 审核图标和上传外层状态门禁另有回归。
- 最新生产包的 Edge 隔离浏览器 13 个场景全部通过，记录 8 次 Chat、5 次节点生成、15 次保存；无页面异常或未知业务请求。涵盖参数选择／模型切换／保存刷新、新旧审核图标及新 false 优先。
- 中文函数注释核查、改动文件 UTF-8、文档新增链接和 `git diff --check` 已检查。

本地报告位于 `artifacts/canvas-snake-validation-summary.json`、`artifacts/canvas-snake-baseline-reports/`、`artifacts/model-options-browser/results.json`；基线源码临时副本已清理，避免被日常测试重复发现。真实后端调用未验收，线上模板仍受前述 HTTP 000 限制；浏览器成功只代表隔离接口下的前端链路。
