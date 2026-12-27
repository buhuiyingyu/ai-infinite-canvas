# 画布节点预估积分

本文说明节点发送按钮前的积分预估接口、入线统计、正文拼接和请求生命周期。预估只用于展示，不修改节点、生成请求、保存数据或发送门禁。

## 入口与职责

文本、图片、视频节点的可编辑操作区在发送按钮左侧展示积分。审核、提交、排队和运行期间持续挂载并展示积分；只读和音频节点不挂载预估组件；操作区隐藏时卸载并取消预估。音频生成协议未接入，本次不扩展其发送功能。

`TaskNodeBottomPanel.tsx` 传递节点 ID、输入框草稿和局部组合输入状态；`NodeCreditEstimate.tsx` 读取图、模型目录和身份，`creditEstimate.ts` 组装请求，`useNodeCreditEstimate.ts` 管理分场景防抖和请求生命周期，`ControlChips.tsx` 接收展示插槽。底栏窄屏允许换行，积分和发送按钮保持相邻。

## 接口与字段

`POST /sb-server/client/v1/model-credits/models/{model_code}/estimate`，由 `src/api/modelCredits.ts` 通过公共 `requestEnvelope` 发起，`baseURL: ''`，沿用 Bearer、页面路径头、401 恢复和业务错误处理。用户确认网关为 `https://client-gw.mesocial.cn`；开发代理配置见[开发说明](../engineering/development.md#积分预估开发代理2026-12-11)。

| 字段 | 类型／条件 | 含义、默认值与约束 |
| --- | --- | --- |
| 路径 `model_code` | `string`，必填 | 当前目录 `model.id`，路径编码后使用；无默认值，不用展示名或计费响应的 model_id 替代；模型服务与 billing 须保持编码一致 |
| 请求 `values` | JSON 对象，必填 | 模型配置参数加下述四项必填统计值，以及有视频秒数时的可选 reference；不提交整个节点 |
| `values` 模型参数 | `CanvasModelParameterValue`，按当前已有值传递 | 仅传当前模型／模式声明且位于 config 白名单的参数；保留 string/number/boolean/null/数组/对象原始类型，不补默认值、不转换类型；仅 duration_seconds 的数值 -1 按下一行省略，其他字段的 -1、false、0、null 均保留 |
| `values.duration_seconds` | `CanvasModelParameterValue`，可选 | 目标生成时长；预估 HTTP 请求仅省略严格等于数值 -1 的值，其他值保持原类型，缺失时不补字段，无默认值；不把字符串 "-1" 识别或转换成自动时长，不影响节点保存或实际生成提交 |
| `values.count` | `number`，必填 | 固定 1，不取节点同名参数 |
| `values.output_images` | `number`，必填 | 固定 1 |
| `values.reference_image` | `number`，必填 | 直接入线的图片与 Entity 数量，依赖画布连线约束，不在预估层去重；无参考为 0 |
| `values.reference_video` | `number`，必填 | 直接入线的视频数量，不在预估层去重；缺少时长仍计入视频数量，无参考为 0 |
| `values.reference` | 可选 `number`，单位秒 | 直接入线视频当前所选结果的 duration_seconds 之和；缺失或 null 不累计，没有任何可累计值时不传此字段，无默认值；明确的 0 保留，不额外取整或转换单位 |
| 请求 `prompt` | `string`，必填 | 当前草稿与连线文本所选正文拼接的文案，允许空字符串，不放入 values |
| 响应 `code` / `msg` | `number` / `string` | code: 200 表示成功；失败沿用公共业务错误处理 |
| 响应 `data.total` | `number`，成功时必填 | 服务端已取整的积分，0 正常展示；不使用 unrounded_total 或明细重新计算 |

配置来自 `GET /imagestudio/imgapi/v1/canvas/config` 的 `data.estimate_parameter_keys`，复用现有目录 store，不增加配置请求。

| 配置字段 | 类型／条件 | 消费规则 |
| --- | --- | --- |
| `estimate_parameter_keys` | 对象，必填，无默认值 | 属于配置接口，不写入节点 |
| `.config` | `string[]`，必填 | 动态模型参数白名单；附件样例为 aspect_ratio、duration_seconds、enable_audio、quality、resolution |
| `.calculate` | `string[]`，必填 | 按已确认业务组装 count、output_images、reference_image、reference_video，并在有视频秒数时组装 reference；不扩展 images/input |
| `.other` | `string[]`，必填 | 不消费；reference_image 即使同时出现在 other，仍只按指定计算规则生成一次 |

有模式的模型读取所选模式参数，无模式模型读取根层参数，复用 `getCanvasModelSettings` 与 `readCanvasNodeParameters`。未在当前参数层声明的历史残留字段不提交；模式和模型版本不额外添加到预估请求。

请求示例（当前模型声明了所列参数，连入两张图片、三个视频和一个文本节点；视频所选结果的秒数分别为 5、8 和缺失，目标生成时长参数为 5）：

```json
{
  "values": {
    "resolution": "720p",
    "duration_seconds": 5,
    "enable_audio": false,
    "count": 1,
    "output_images": 1,
    "reference_image": 2,
    "reference_video": 3,
    "reference": 13
  },
  "prompt": "将以下内容改写成电影分镜\n\n连线文本节点正文"
}
```

## 自动时长的预估请求例外（2026-12-17）

`src/api/modelCredits.ts` 的 `estimateModelCredits` 仅在 `values.duration_seconds === -1` 时复制 `values` 并删除副本中的该字段，不发送 null、0 或其他占位值。参数类型仍沿用 `CanvasModelParameterValue`；不增加校验、转换、递归过滤或默认值。其他字段中的 -1、嵌套对象中的同名字段以及 `values.reference` 均保持原样。

这是积分预估接口的单独规则。节点 `inputs.parameters.duration_seconds`、`creditEstimate.ts` 返回的请求对象、Hook 的报价缓存键以及保存和实际生成请求仍保留原值。该过滤不改变预估防抖、报价复用、取消、鉴权、失败处理、参考数量与视频秒数累计，也不修改节点协议；当前防抖时机见下文“请求与展示”。

例如，当前模型只提供时长参数且节点值为数值 -1、没有连线素材或正文时，节点及浏览器预估输入仍保留 -1，实际 HTTP 请求为：

```json
{
  "values": {
    "count": 1,
    "output_images": 1,
    "reference_image": 0,
    "reference_video": 0
  },
  "prompt": ""
}
```

本轮验证：执行 `node node_modules/vitest/vitest.mjs run src/api/modelCredits.test.ts src/page/canvaspage/nodes/creditEstimate.test.ts src/page/canvaspage/nodes/useNodeCreditEstimate.test.tsx src/page/canvaspage/nodes/NodeCreditEstimate.test.tsx`，退出 0，4 个文件共 34 项通过。API 的 10 项检查包含数值 -1 省略、冻结输入不被修改、其他字段及嵌套同名字段的 -1 保留、5／0／null／字符串 "-1"／-2／false 原样传递、缺失时长不补值，以及原有路径、身份、业务错误和取消；其余 24 项回归计算、参考视频秒数、组件和 Hook 生命周期。旧 API 测试的路径断言同步为当前已有 `/sb-server/client/v1/...`，产品请求路径未改。修改实现前，新断言因 HTTP 正文仍含 `duration_seconds: -1` 失败；首次沙箱运行受 esbuild 子进程权限限制，按权限流程重跑后才执行到断言。

TypeScript 检查（`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`）、`git diff --check`、UTF-8、规则链接、文档锚点及 JSON 示例检查通过。API 测试通过真实 Axios adapter 截获序列化正文，未调用实际计费服务；测试文件仍遵循 Git 忽略规则。已对照 `src/api/canvasConfig.ts` 与[节点结构核对依据](canvas-config.md#画布节点结构核对依据)，本次仅改变预估 HTTP 出站参数，不修改任何节点字段或适配。当前节点模板 GET 被本机代理拒绝（HTTP 000），未核对最新在线响应；未运行全量测试、浏览器、生产构建或真实后端联调。

## 连线统计与正文

只遍历 React Flow edges 中 target === nodeId 的直接入线，直接消费来源列表，不使用 Set 或其他方式去重；同一来源不能重复连接由画布连线约束保证。不统计输出连线，不递归上游，不读取 inputs.media_inputs、@ 定位或引用编辑器状态。不复用 `countCanvasRequestMaterials`，因为它用于发送门禁，包含显式引用和业务槽位规则。

图片、视频每个来源节点计一次；不同节点即使 URL 相同也分别计数。Entity 每个节点按一张图片计入，不遍历主图和衍生图。音频与其他类型不新增预估字段。来源节点缺失、上传／Job 占位、图片／视频没有所选可用结果，或文本尚无所选正文结果时，显示“参考素材尚未就绪”，不通过漏计获得报价。

视频时长复用 `selectedCanvasResult`，按 `content.selected_result_id` 读取对应视频结果的平铺 `content.results[].duration_seconds`（可选 number/null，单位秒，无预估默认值；所属结果协议见[画布 HTTP 字段](canvas-http-protocol.md)）。只累加该字段已经返回的数值，不读其他历史结果、旧 results[].parameters、inputs.parameters、上传外层回执或浏览器上传元数据，不从 duration_milliseconds 换算，也不加载视频、解码或发起额外请求获取时长。仅缺少时长不会阻止预估，也不会减少 reference_video；已有素材就绪门槛保持不变。

没有连线视频，或所有视频秒数均缺失／null 时，values 中完全省略 reference，不发送 null、undefined 占位或默认 0。明确返回的 0 正常累计，有可累计值且合计为 0 时传 reference: 0；只跳过缺失值，不按真值过滤数值。仅有一个缺少时长的视频时，统计字段片段为 `{"count":1,"output_images":1,"reference_image":0,"reference_video":1}`；明确返回零秒时为 `{"count":1,"output_images":1,"reference_image":0,"reference_video":1,"reference":0}`。这些是预估请求片段，不是节点持久化格式。

文本通过 `selectedCanvasResult` 读取 `content.results[].text`，不回退生成提示词或其他历史结果。正文原串可能包含 HTML，按当前文本结果协议原样传递，不执行 HTML 或自行改写内容；结果 text 可空，空白正文段跳过。

当前草稿在前，上游正文按已有 upstreamReferenceOrder 排列，未列入排序的来源保留入线顺序；非空段落以两个换行拼接。非空原串保留，@名称仅作为正文字符，不解析或展开。草稿与上游正文都为空时也允许预估，prompt 传空字符串；模型、配置和素材就绪即可按参数与参考数量估算。拼接结果不回写输入框，也不更改实际生成 prompt。

## 请求与展示

参数计算与请求共用一个计时器：当前输入框正文变化后等待 1000ms，首次展示和模型／参数／连线等其他变化保持 400ms；中文输入法组合期间不计算、不请求，组合结束后即使正文未变化也从结束时等待 1000ms。计时结束才执行模型参数投影、上游计数和文本拼接，再直接请求接口，不叠加第二个延迟。输入等待期间发生参数或连线变化时，取“最后一次正文变化／组合结束后 1000ms”与“其他变化后 400ms”两个截止时间的较晚者，使用同一次计算读取最新快照，不能提前打断输入等待。

通过 nodeCreditEstimateDependencyKey 订阅当前节点模型／参数、直接入线身份与参考结果内容；相同业务字段的普通重渲染、拖动、尺寸／选择变化、视口平移缩放、出线和无关节点变化不会重建计算回调、清除报价、重置防抖或取消正在进行的请求。业务内容变化后才延后计算，最终请求与同作用域最近已完成请求相同则复用其结果（含失败），不重复请求。上游正文结果变化、入线增删和排序变更仍按其他业务变化的 400ms 处理；进行中的旧请求随输入变化或组合输入开始取消，不复用被取消请求的结果。

输入或用户／会话版本／项目／画布／节点作用域变化时，旧报价立即失效；清理计时器并 abort 旧请求，回调也检查取消标记。预估中显示“计算中”，成功显示 data.total，未就绪显示横线及原因。失败显示系统错误色 text-destructive 的“预估失败”文案及末尾 IconInfoCircle，使用无背景的 span，不可聚焦、无点击操作、不提供手动重试；整块文字和图标共用现有 Tooltip，悬停展示公共请求层保留的接口 message，不追加“仍可发送”等文字，不显示假零积分、不自动循环重试。输入或配置变化后按原有防抖再次预估，仍允许按原有条件发送。积分通过带上下文的 status 区域宣布，不移动焦点。

预估组件不调用保存、生成、审核或节点写入接口；状态不进入全局 store、撤销历史或持久化卡片包。

### 正文输入专用防抖（2026-12-17）

`useNodeCreditEstimate` 接收稳定计算回调、作用域及 `{ prompt, isComposing }`，在 Hook 的 ref 中记录当前作用域的正文和输入等待截止时间。切换用户／会话／项目／画布／节点时清除旧等待边界，新作用域首次预估仍为 400ms；卸载清理计时器和旧请求。组合输入开始立即使旧报价失效并取消旧请求，期间不建立预估计时器。结束、失焦或编辑锁定后的恢复走同一个计时器，正文的显示、回写和生成操作不等待积分。

| 浏览器组件字段 | 类型、必填条件与默认值 | 边界 |
| --- | --- | --- |
| `NodeCreditEstimate.prompt` | `string`，必填，无默认值 | 当前节点输入框草稿；内容变化触发 1000ms 等待，不修改原正文 |
| `NodeCreditEstimate.isComposing` | 可选 `boolean`，默认 false | 仅表示当前正文输入区正在组合输入；由操作区传入，不进入预估 HTTP、节点或持久化数据 |

`TaskNodeBottomPanel` 在既有 composer 容器捕获正文区域的 compositionstart／compositionend／blur，不阻止事件传播或编辑器处理。局部状态关联当前 nodeId；隐藏、切换节点、只读或运行锁定时清理，模型参数控件的组合事件不暂停正文预估。沿用现有操作区和独立积分组件：本次没有新增界面区域，状态需要在正文与积分之间协调，因此保持在父面板，不另建包装组件或全局 store。事件边界见[节点操作区组合输入](node-actions.md#节点操作区组合输入与积分预估)。

专项浏览器入口为 `node node_modules/vitest/vitest.mjs run scripts/credit-input-debounce.test.ts`：使用随机端口 Vite、独立 `node_modules/.vite-credit-input` 缓存与无头 Edge，挂载真实 React Flow、TaskNodeBottomPanel、Tiptap、NodeCreditEstimate 和 HTTP 封装，业务响应通过浏览器路由隔离。浏览器时钟检查 999／1000ms、399／400ms 和混合变化，CDP 的 IME 输入协议产生真实 composition 事件；截图写入 `artifacts/credit-input-debounce/verified.png`。这不等于操作系统中文输入法实机或真实计费联调。原 `scripts/credit-estimate-ui.test.ts` 的正文等待同步为 1100ms，参数／连线断言保持原等待。

本轮验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/useNodeCreditEstimate.test.tsx src/page/canvaspage/nodes/NodeCreditEstimate.test.tsx src/page/canvaspage/nodes/taskNode/components/TaskNodeBottomPanel.test.tsx src/page/canvaspage/nodes/creditEstimate.test.ts src/api/modelCredits.test.ts` 退出 0，5 个文件共 47 项通过；新增时序断言在实现前复现 6 项失败。覆盖 500／800ms 连续输入、组合期间暂停、组合结束但正文未变、参数与输入截止时间合并、切换作用域、取消及迟到结果、真实面板的事件筛选／失焦／隐藏／只读／运行清理；原字段省略、参考统计、失败与报价复用继续通过。

上述真实编辑器浏览器专项退出 0，1 项通过，确认草稿先于预估立即更新、中文组合期间无请求、确认后仅请求最终正文，未发生生成调用或意外业务请求；截图已复核。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`git diff --check` 及相关文档编码、链接检查通过。测试仍遵循 Git 忽略规则；原独立错误样式／窄屏浏览器用例仅同步等待时间，本轮未重跑。未运行全量测试、生产构建、完整业务画布、操作系统输入法实机或真实计费联调。

已对照 `src/api/canvasConfig.ts`、现有模板夹具及[节点结构核对依据](canvas-config.md#画布节点结构核对依据)，新增编辑状态与截止时间只存在于组件和 Hook，不改变 text/image/video/audio/entity/group 的节点字段、结果、适配或持久化格式。当前模板 GET 被本机代理拒绝（HTTP 000），未核对最新在线响应。

计算防抖调整（2026-12-11）：`NodeCreditEstimate` 不再于渲染期间调用 `buildNodeCreditEstimate`，而通过 useMemo 稳定回调，交给 `useNodeCreditEstimate` 的单一定时器执行。等待期间立即使旧报价失效；隐藏、卸载、配置未就绪或作用域变化会清理待执行计算并取消旧请求。最近结果只保留在 Hook ref 内，切换作用域或出现不同请求后失效，不建立跨节点或持久化缓存。未改动节点字段、入线统计规则或接口参数格式。

该调整验证：Hook 6 项、参数组装 7 项，共 13 项通过；其中直接监测计算回调，确认连续输入在最后一次修改后的 400ms 才计算和请求，不是仅延迟网络。普通重渲染不重算，未就绪素材不请求，卸载清理待计算定时器，失败仍由输入变化触发下一轮。TypeScript 检查和既有隔离 Edge 浏览器 1 项通过，浏览器继续覆盖入线正文、断线、失败纯文案和窄屏。注释及本文同步更新，未重跑生产构建或真实后端联调。

## 视频参考秒数与直接入线统计（2026-12-16）

`creditEstimate.ts` 的 `buildNodeCreditEstimate` 直接消费入线来源列表，移除来源 ID 的 Set 去重；在已有所选视频结果上累加平铺 duration_seconds，有可累计值才向预估 values 添加 reference。累计变量只存在于本次计算，不回写节点、保存包或生成参数；没有新增媒体探测、字段兼容、数值转换或请求。`nodeCreditEstimateDependencyKey` 原本已包含来源 content，因此时长回写、所选结果切换和入线增删直接沿用现有 400ms 防抖及过期请求取消，无需修改组件或新增 Hook。

结构核对：本轮 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 先被本机代理拒绝（HTTP 000），按权限流程直连后返回 HTTP 401、Token 无效，未取得当前在线模板。依据 `src/api/canvasConfig.ts`、`src/page/canvaspage/canvasContent.ts`、已有 `fixtures/node-templates.http.json` 和[结果平铺协议](canvas-http-protocol.md)核对 video 的 node_type/kind/source/group_id/position/size/status/connections/inputs/content；只新增读取已声明的可选 number/null 结果秒数，不修改这些字段的结构、类型、可空性或运行态适配。空白模板的 results[].parameters 占位不作为时长来源，测试秒数是按已有结果协议构造的用例值，不声称已与当前接口一致。text/image/Entity 仍沿用原来的正文或数量读取；不读取 Entity 视图时长，也不改 audio/group 协议。

本轮验证：

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/creditEstimate.test.ts src/page/canvaspage/nodes/NodeCreditEstimate.test.tsx src/page/canvaspage/nodes/useNodeCreditEstimate.test.tsx`：3 个文件、24 项通过。实现前新增用例复现 3 项失败，分别为多视频时长缺失、零秒缺失及连线后预估没有 reference；实现后通过。首次沙箱运行因 esbuild 子进程 spawn EPERM 未执行测试，按权限流程运行后才获得上述断言结果。
- 计算回归覆盖所选视频结果累加、小数原值、null／缺失跳过、零秒保留、视频数量独立、排除非连线视频与音频、不回退毫秒／嵌套参数／生成参数／其他历史结果，以及不修改原节点。旧测试中的重复连线夹具按画布已有约束移除，不再要求预估层去重。
- 真实组件与 Store 的 jsdom 回归依次连接视频、更新秒数、切换结果、改为 null／0／缺失并断线，每一步核对 399ms 内不请求、400ms 时使用最新参数及字段省略；现有拖动、缩放、取消和相同报价复用用例继续通过。该回归模拟积分接口，不是浏览器或真实计费联调。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。中文职责注释、涉及文件说明和请求字段表已同步；业务 TSX 未修改，扩展的测试文件为单一验证职责，无独立界面区域需要拆分。测试沿用 `.test.ts/.test.tsx` 及现有 Git 忽略规则，未强制加入版本控制。

本轮未运行全量测试、生产构建、浏览器检查或真实计费接口联调；历史验证结果不计作本轮通过结果。

## 核对依据与验证

2026-12-11 请求当前 config 与 node-templates：沙箱内代理拒绝连接，获准在沙箱外重试后两者均返回 HTTP 401（Token 无效），未取得当前在线响应。配置依据为用户提供的 version: 000ea96b61f5、generated_at: 2026-12-11T09:33:28+08:00 响应；节点依据为 `src/page/canvaspage/fixtures/node-templates.http.json` 和 `src/api/canvasConfig.ts`，不宣称已与当前在线结构一致。

本次读取 text/image/video/entity 的 kind、inputs.model/parameters/capability、content.selected_result_id/results 及 React Flow 入线；Entity 按节点身份计数，不混用其 snake_case 视图与普通结果。模板的 node_type/group_id、结构化 status/position/size/connections 和运行态适配不变，不新增节点字段、结果或保存适配。模板只用于结构验证，不作为预估默认数据。

定向测试：`src/api/modelCredits.test.ts`、`src/page/canvaspage/nodes/creditEstimate.test.ts`、`src/page/canvaspage/nodes/useNodeCreditEstimate.test.tsx`、`src/page/canvaspage/nodes/NodeCreditEstimate.test.tsx`。覆盖 HTTP 参数和身份、业务失败、代理、直接入线与 Entity 计数、视频秒数累加及缺失省略、正文选择与排序、原始类型、待上传、取消、防抖及失败后输入变化恢复。配置类型新增必填字段后，同步补齐存量配置／模型／保存测试夹具，不改变其业务断言。

初版验证结果（2026-12-11；其中手动重试已由下方纯文案调整替代）：

- 新增 API、组装函数、Hook 三个文件共 14 项全部通过。含补齐夹具的扩展回归共 14 个文件、229 项，211 项通过、18 项失败。失败集中在 cardBundleSave.test.ts（13 项）、Canvas.insert.test.tsx（2 项）和 CanvasNodeGenerationControls.test.tsx（3 项）；通过临时 Vite load 插件只读加载 Git HEAD 的原组件与配置模块后，相同 18 项全部复现（该三文件 53 通过、18 失败），未调整这些存量业务断言或生产逻辑。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。首次检查发现旧配置夹具缺少新增必填字段，补齐后通过；没有将正式类型改为可选以绕过检查。
- `node node_modules/vite/bin/vite.js build --mode production` 通过，仍有大于 500 kB 的分包提示。本次没有新增依赖或调整分包策略。
- `scripts/credit-estimate-ui.test.ts` 的隔离 Edge 浏览器用例通过：真实积分组件、真实 API 封装与拦截的计费响应共同验证请求字段、上游正文修改、断线更新、失败仍可发送、键盘重试；1000／390／320px 下按钮和积分未裁切，系统深色偏好仍使用项目浅色样式。截图已检查，位于 artifacts/credit-estimate/。初次隔离页因直接导入 React DOM 预构建模块的命名导出而失败，修正为默认导入后通过；开发 HMR WebSocket 被本机浏览器网络检查阻止，不影响该用例的 HTTP 与 UI 验证。
- `scripts/credit-estimate-production.test.ts` 的 1 项检查通过，覆盖生产项目页面及包含积分组件的画布懒加载模块初始化。测试页不触发真实生成、扣费或保存。测试脚本初始化断言采用实际页面标题，浏览器动态导入通过字符串执行，避免 Vitest 将浏览器代码转换为 SSR 导入。
- 本轮 29 个相关文件的 UTF-8、冲突标记、修改的 TSX 文件行数和新增文档链接检查通过；本轮跟踪文件的 git diff --check 通过。新增／修改函数的中文职责注释和新文件头部说明已核对；父操作区新增职责已独立成组件与 Hook。

浏览器重跑：先启动独占开发服务（例如 8898），设置 `CREDIT_PREVIEW_URL=http://127.0.0.1:8898` 后执行 `node node_modules/vitest/vitest.mjs run scripts/credit-estimate-ui.test.ts`；完成生产构建并启动独占预览（例如 8899），设置 `CREDIT_PRODUCTION_URL=http://127.0.0.1:8899` 后执行 `node node_modules/vitest/vitest.mjs run scripts/credit-estimate-production.test.ts`。两变量均为带端口的 origin，不附加 /design。未设置对应变量时脚本跳过，不隐式启动服务。

新增测试文件按仓库 `.gitignore` 被忽略，仍可本地执行，未强制加入 Git。未完成带真实身份的 config/node-templates/estimate 联调；模型编码一致性、特殊参数的 billing 规则和生产网关转发仍需真实环境验收。隔离浏览器验证的是积分与发送组件组合，不代表完整画布所有交互已端到端验收。

## 失败状态改为纯文案（2026-12-11）

按用户补充，NodeCreditEstimate 的失败分支改为普通 span 状态文字，无按钮背景、点击处理或键盘焦点；保留错误原因提示和 status 无障碍语义。useNodeCreditEstimate 移除已无消费者的手动重试状态及回调；输入变化后继续正常预估，不改变发送条件。复用现有独立组件，未增加新的界面职责或改动节点结构、素材统计、请求路径与字段。既有 Hook 和浏览器用例同步改为验证纯文案、点击无请求、输入变化恢复及窄屏展示。

本轮验证：Hook 4 项测试、隔离 Edge 浏览器 1 项及 TypeScript 检查通过。浏览器确认失败状态为无背景、tabIndex 为 -1 的 span，点击不增加请求，发送按钮仍可用，修改输入后恢复预估；1000／390／320px 均未裁切，已查看 320px 截图。文档与代码注释同步更新；本轮不涉及节点数据协议，未重跑生产构建或真实后端联调。开发 HMR WebSocket 仍受浏览器本机网络检查限制，不影响本轮 HTTP 和 UI 断言。

## 预估触发条件收敛（2026-12-11）

原组件直接订阅整个 nodes/edges，拖动产生新数组后会重建回调，导致重置防抖、隐藏旧报价并中断请求。现改为只比较当前节点 kind、inputs.model.id/capability/parameters、upstreamReferenceOrder，以及直接入线的 ID、来源、句柄／业务角色顺序和来源节点 kind、上传／Job 占位标记、content。订阅键只检测业务变化，不做计费参数投影、素材计数或正文拼接；实际计算仍在 400ms 后读取最新图。目标自己的结果展示、名称、media_inputs 不参与订阅。位置、尺寸、选中、拖动、缩放和视口字段不进入订阅键。

参考图片内容变化仍会重新计算，但若最终模型、参数、数量与文案相同，则复用已完成报价；不把本轮临时订阅键写入节点或保存包。该职责仍放在已有独立组件和计算模块，无需新增 Hook 或全局状态。

## 视频节点空文案预估（2026-12-11）

截图所示视频节点输入框为空、仅有媒体参考。已通过真实组件回归复现：此前 combinedPrompt 为空时返回“请输入文案或连接有正文的文本节点”，因此没有调用积分接口。该限制属于前端自行加入的预估门禁，接口资料未要求非空文案。现移除此门禁，各节点都可发送 prompt: "" 进行预估，不填造提示词；仍检查模型和上游素材就绪状态，也不更改实际生成的必填文案校验或发送条件。真实视频节点界面对应后端计费规则尚未联调，此结论来自截图条件和当前源码的隔离复现。

本轮再次请求当前 node-templates 返回 HTTP 401，仍沿用前述模板样例与 src/api/canvasConfig.ts 核对字段；没有改动节点结构或持久化协议。

本轮验证：`creditEstimate.test.ts`、`useNodeCreditEstimate.test.tsx`、`NodeCreditEstimate.test.tsx` 共 18 项通过，TypeScript 检查通过。新增真实组件回归覆盖拖动／缩放不重置防抖、不取消在途请求、空文案视频、文案／配置／入线／参考内容变化，以及相同计费参数复用报价。隔离 Edge 浏览器 `scripts/credit-estimate-ui.test.ts` 的 1 项通过：连续位置与视口更新后报价保持且请求数不增加，空文案视频请求包含空 prompt 和正确参考数量，失败文案和窄屏展示仍通过。浏览器使用模拟接口，不代表真实后端验收；HMR WebSocket 受本机网络检查限制，HTTP 与 UI 断言正常。本轮未重跑生产构建。

## 失败颜色与接口消息提示（2026-12-11）

悬停光标补充：错误文案和信息图标所在的 TooltipTrigger 使用 cursor-pointer，整块区域显示小手；保留 span、原有消息浮层及无点击操作。此次仅添加光标类并同步中文注释，已检查修改差异与文档编码，未重跑浏览器、类型检查或构建；此前验证结果不计作本次验证。

NodeCreditEstimate 的错误分支复用系统 text-destructive（当前为 #dc2626）和现有 Tooltip，文字后添加同色信息图标。TooltipTrigger 通过 render 使用 span，保留 status、aria-live 和包含错误原因的无障碍名称，tabIndex 为 -1，不变成按钮。文案和图标均可触发浮层，只展示原错误消息；HTTP 失败的 message 已由公共请求层透传，未改动接口封装、计算、防抖和发送条件。组件仍是独立展示职责，无需拆出额外组件。

此轮仅修改失败展示；上一条空文案拦截仍是方案，未实施。当前模板接口返回 code: 401、Token 无效，未核对当前模板响应；本轮不读取或修改节点结构与持久化字段。

本轮验证：TypeScript 检查通过；隔离 Edge 浏览器 1 项通过，使用 HTTP 400、code: BAD_REQUEST 和截图所示 message，确认文字与图标均为系统错误红色、分别悬停均展示完整消息、点击不增加请求、发送功能正常，1000／390／320px 布局未裁切。最初断言按 tooltip 角色定位超时；DOM 核实浮层已打开，现有 Base UI 在该有无障碍名称的触发器上未生成此角色，改为定位公共组件 data-slot 后通过，未调整公共 Tooltip。HMR WebSocket 仍受本机网络检查限制；本轮未重跑生产构建或真实计费联调。

## 执行期间保留积分（2026-12-11）

TaskNodeBottomPanel 移除积分插槽的 !isRunning 条件，文本、图片和视频节点在审核、提交、排队、执行及完成后保持同一预估组件。输入未变时沿用已有报价，目标执行状态不是预估业务依赖，不额外计算或请求；预估尚未完成或失败时继续展示既有加载或错误状态。运行中的发送禁用、文案只读和素材禁用逻辑保持不变。只读、音频和操作区隐藏规则不变；隐藏后重开仍按原生命周期重新预估。

仅调整现有插槽挂载条件，父组件职责仍为操作区协调，积分职责已经独立，无需拆分。未改节点结构或持久化字段；当前模板接口仍返回 code: 401、Token 无效，未取得当前模板响应。

本轮验证：TaskNodeBottomPanel.test.tsx 和 NodeCreditEstimate.test.tsx 共 12 项通过，TypeScript 检查和 git diff --check 通过。修复前文本／图片／视频三个生命周期用例均复现积分消失；修复后提交、排队、运行、完成切换保持同一组件且发送仍禁用，真实积分组件的状态切换保持报价、计算和请求均只有一次。测试沿用仓库忽略规则保留本地；本轮未重跑浏览器、生产构建或真实后端联调。
