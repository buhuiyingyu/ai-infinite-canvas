# 新增节点放置规则

本文维护所有新增入口的锚点、批次布局、异步回写和视口行为。实现入口为 `canvasPlacement.ts`、`canvasViewport.ts`、`canvasNodeFocus.ts`、`canvasFocusViewport.ts`、`useNewNodeFocus.ts`、`canvasFocusQueue.ts`、`canvasFocusDisplay.ts` 与 `canvasStore.ts`；其余入口只提供操作语义和来源。自动新增的网格和关联序列每行最多两个，横纵间距均为 80 个画布单位。下文带日期的旧验证只记录当时行为。

## 入口规则

| 场景 | 锚点、布局与提交 |
| --- | --- |
| 底部添加节点、全局档案／Entity 添加 | 当前未被贴边聊天／资产面板遮挡的画布中心，忽略旧选区；首张就近避让，同一中心连续单张新增按双列续排，批量添加整批居中 |
| 双击／右键空白处新增 | 打开菜单时冻结画布坐标，作为卡片左上角；精确放置，允许与已有卡片重叠 |
| 从输出端拖线到空白处 | 固定松手点，新卡片输入端对齐该点，建立来源→新卡片的边；成功提交并关闭菜单后统一拉近 |
| 从[选区统一加号](canvas.md#选区批量连线)拖到空白处 | 松手时固定画布坐标，菜单只列出可连接的类型。新建一个顶层下游，沿用 `positionAtCanvasHandle` 的输入端定位，不移动来源。新增节点与全部有效连线共同撤销，全部不兼容时不建节点 |
| 从输入端反向拖线到空白处 | 菜单提供规则允许的上游类型，新卡片输出端对齐松手点，建立新卡片→目标的边；成功提交并关闭菜单后统一拉近 |
| 拖入节点、素材文件、帧图、模板 | 使用松手点，不吸附节点移动网格；整批只布局新增内容 |
| 粘贴节点／图片 | 使用当前有效画布指针；旧指针位于面板、输入框或画布外时回退可见中心；指定落点精确放置 |
| 工作流快捷导入 | 未指定位置时整批居中并避让；指定位置及模板拖入精确放置；保留原内部布局 |
| 工具栏选择文件上传 | 打开文件选择器前冻结可见中心；整批占位按该锚点居中、避让；异步结果替换占位 |
| 节点参考上传／Entity 选择 | 参考素材在目标左侧 80 个画布单位处开始，按提交顺序先近后远排成两列。Entity 每次选择都使用服务端转换返回的节点，不移动已有主体 |
| 重新生成、视频编辑／延长、图片派生、视频剪辑转换、节点 API 动作新增 | 优先取新卡的直接入线，缺少入线时取操作来源。右侧间隔 80 个画布单位，一行两个，遇到已有节点在原列向下避让。组内派生沿用原父组并转换为组内坐标 |
| 会话发送的新素材 | 发送时按已有有效引用确定素材批次锚点，无引用时取可见中心。受理后一次落图，已有引用保持原位 |
| 会话正式清单 | 逐项按 `media_inputs` 建立的直接入线定位。无入线项使用仍在引用中的“从节点加入会话”来源，没有明确来源就使用发送时的可见中心。其他项的引用、残留选区均不参与 |
| Job 加载卡／结果 | 新占位按本轮可用上游的当前位置向右双列续排，无来源的聊天占位沿用本轮锚点。正式主卡优先保留占位最新位置，额外新增且有入线的根卡按各自上游定位。恢复沿用原坐标 |
| 初始载入、历史恢复、撤销重做、已有节点结果更新 | 保留已有坐标，不重新自动摆放；不触发新增聚焦 |

节点按钮派生与参考创建继承父组；全局新增不会因为当前选区或几何落点而自动成为组成员。已有拖动归组行为继续由原入口处理。组框只按必要范围包围新成员，原成员绝对位置保持不变。抽线和聊天输出采用独立任务创建，不自动加入来源组。

## 空白双击与右键落点

`Canvas.tsx` 中双击捕获与 React Flow `onPaneContextMenu` 共用空白入口：打开菜单时经 `screenToFlow` 调用 `screenToFlowPosition(..., { snapToGrid: false })`，将屏幕坐标转换并冻结为 `flowPosition`。菜单位置只负责展示，贴边避让不影响节点左上角；选择类型后继续经 `components/CanvasInsertMenu.tsx` 的 `handleInsertNodeAt` 精确放置、单选、记录撤销并发送聚焦通知。只读、节点、连线与浮层不进入此入口。

右键拖动仍平移画布，只有未平移的右键单击才由 React Flow 打开菜单；不能从根容器被平移逻辑阻止的原生 `contextmenu` 事件再派发创建入口。双击与右键使用同一菜单和模板创建链路，不新增节点数据字段。当前接口核对限制与回归结果见[画布空白入口说明](canvas.md#节点双击与空白新增)。

## 批次与避让

[新增节点布局](../../src/page/canvaspage/canvasPlacement.ts) 的 `collectCanvasLayoutGroups` 供普通网格、关联双列和按入线放置共用。按本批根节点出现顺序处理，每组成员保留提交顺序，成员先于组壳到达也能定位。批次以外的父组只用于绝对坐标换算。分组查询只在当前计算期间复用，不把索引写入节点、历史或续排游标。

普通网格一次统计各列最大宽度与各行最大高度，再累计行列起点。关联新增按目标节点归集入线，先处理上游已经到齐的第一组，最后按原提交顺序返回。自动新增统一每行两个，最后一行允许只有一张。窄视口、画布缩放和面板展开不再改变列数，面板遮挡仍参与可见中心计算。

`placeConnectedCanvasNodes` 对每个新增根节点分别查找实际入线。优先级依次为用户指定的精确位置、直接上游、明确操作来源、无来源入口的默认落点。重新生成副本按继承的原入线定位，无入线才使用被复制节点。`addNode` 读取 `connectFrom`，节点 API 的整图动作读取投影后的边。批内依赖先放上游，返回数组保留提交顺序。参考上传与 Entity 输入在目标左侧独立续排。模板和工作流保持内部布局。

`relatedCanvasPosition` 取全部直接上游的绝对包围框，首格左上角为 `{ x: 最右边界 + 80, y: 最上边界 }`。例如两个上游的右边界分别为 1300 和 1840，顶部为 400 和 220，首格从 `(1920, 220)` 开始。即使该位置在可见区域外，也不按视口中心、缩放或面板宽度修正。整组作为一个单元，成员相对位置保持不变。

`layoutCanvasInsertion` 与刷新后恢复都用 `nextCanvasSlot` 计算下一格。关联输出的第二格在第一张卡右边界以右 80，左侧参考的第二格在第一张卡左边界以左 80。遇到可见障碍时保持 X，移至障碍底边以下 80，继续检查后续障碍。首格下移后第二格从相同高度起排，第二格单独受阻时只下移该卡。下一行从两张卡实际最下边界再加 80 开始。 判断相交时容许 `0.000001` 个画布单位的浮点尾差，排版仍使用完整的 80 间距。

同一来源集合连续新增使用本页内存中的预留游标，来源 ID 去重排序只用于识别序列。拖动或结果尺寸变化不重排旧节点，下一张新卡仍按实际外框检查占用。删除或撤销尾项后，从最后仍存在的预留项继续。Job 和上传占位替换成功后只转接游标身份。游标不写入节点、历史、接口或浏览器持久化。

刷新后加载仍保留原坐标。首次新增时，`recoverCanvasSequence` 从 React Flow 的 `data.connections` 与绝对外框识别已保存的末行，不依赖节点数组顺序。下游要求 `incoming` 的来源 ID 集合完全相同，参考要求 `outgoing` 指向同一目标。末行只有首格就补第二格，两格齐全就从较低的底边换行。隐藏卡片和组壳不占格，组内卡片按绝对位置判断。不同来源、脱离列线的卡片不计入同一序列，仍作为可见障碍。若没有可识别的关联或首格，只从当前锚点重新避让，不推测旧的手动摆放意图。

无入线清单限定在本清单的正式节点 ID 内，按清单次序找回首项锚点。普通单卡首次创建保留就近避让，相同可见中心后续按双列追加。刷新后普通单卡仅从中心相符的独立任务卡逐格识别连续位置，视口中心已变化或首项已移开时重新定位。

独立素材按提交顺序排列。工具栏、文件拖放、图片粘贴和节点参考上传经 `importCanvasMediaFiles` 只排布新占位，正式结果继承占位最新位置。档案与全局 Entity 的 `convertAndAddCanvasResources`、聊天输入、通用资源投影、非聊天 Job 的新增批次共用默认双列网格。组作为完整单元，成员相对位置保留。模板、复制和工作流只平移本批根节点。

网格和续排均使用 `CANVAS_GRID_GAP = 80`。来源到结果或参考到目标的 `CANVAS_RELATION_GAP` 取同一值。独立批次整体平移和居中首张的局部避让保留 `CANVAS_CARD_GAP = 32`。普通批次和[组内宫格](canvas.md#组内节点排列)共用 `getCanvasGridTracks` 计算列宽、行高与起点。新增批次默认双列，组内宫格按成员数开列，整理已有组不会使用或改写新增节点的续排游标。

2026-12-14 批量间距验证：`canvasPlacement.test.ts`、`import/canvasMediaImport.test.ts`、`import/canvasResourceNodes.test.ts`、`runner/canvasJobs.test.ts`、`canvasStore.grouping.test.ts` 共 5 文件、193 项通过，覆盖 80 横纵间距、混合尺寸居中、可见宽度减列、上传替换保留位置、档案／Entity 顺序以及聊天 32 间距回归；类型检查退出 0。本次扩展的布局与上传测试文件沿用 Git 忽略规则，仅保留在工作区。未执行真实上传／转换服务、浏览器视觉验收或生产构建。

本次模板 GET 返回 HTTP 401（Token 无效），未核对当前在线响应。结构核对依据 `src/api/canvasConfig.ts`、已有 `fixtures/node-templates.http.json` 和[三接口字段对照](canvas-image-node-interface-comparison.md)中的上传／转换样例；检查六类节点的布局与业务容器边界，仅改变前端根节点的 `position` 计算和共用间距，不修改节点身份、类型、归组、状态、尺寸或结果协议，也不把 `gap` 写入持久化数据。

单个 Job 的主卡使用占位最新位置，主卡在响应中排在后面时也保留首格。其余新根卡先按双列展开，非聊天增量仍整体避让。`canvasJobs.ts` 在同批结果的有效边合并后，通过 `placeNewJobOutputs` 对首次出现、有实际入线且未预留位置的根卡统一定位。已有节点、已预留主卡和组成员保持原位。历史快照同步新卡位置，不重复消耗序列。

聊天新占位有 `batch.sourceIds` 时读取画布上这些来源的最新绝对位置并复用同来源序列，来源包括已有有效引用和本轮已落图的新输入。无来源时 `batch.sequence` 让单次批量回执和同轮分段回执共用双列游标。刷新恢复使用 Job 日志预留坐标。无批次且没有日志坐标时保留原自动定位。

2026-12-11 验证：单个 Job 改为单列后，`canvasJobs.test.ts` 与 `canvasPlacement.test.ts` 共 127 项通过。批量／分段回执两种场景均验证已有障碍下占位仍保持同一 X、按预计高度加 32 向下排列，以及乱序结果和用户拖动后的原位替换；另有三项覆盖聊天实时／恢复的三个结果节点按返回顺序单列排列、间距 32、允许重叠，以及非聊天仍沿用原规则。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。UTF-8、文档链接及 `git diff --check` 检查通过。测试网络被隔离，未做真实生成、浏览器联调或生产构建。测试文件沿用仓库忽略规则保留在工作区。

本次模板 GET 因本机代理拒绝连接返回 HTTP 000，未核对当前在线响应。依据 `src/api/canvasConfig.ts`、`fixtures/node-templates.http.json` 与[配置核对规则](canvas-config.md#画布节点结构核对依据)检查 text/image/video/audio/entity/group 的节点类型、来源、归组、布局及任务容器；组壳仍按独立结构处理。此次只选择前端放置模式，不改节点字段、可空性、普通媒体或 Entity 结果读取；回归查询夹具保持 null 布局，运行态坐标仍由既有适配生成。

`placeNewCanvasNodes` 的精确模式始终优先，直接保留给定位置；带来源的自动新增和左侧参考采用上述纵向避让，不限制在一屏内。只有序列且无来源的清单与聊天占位保留原双列规则。其他自动入口仍最多检查 64 个局部候选，平移限制为一屏画布宽／高，未挂载视口时为 1600×1000；预算内无空位时允许部分重叠。

只移动本次新增根节点；隐藏节点和组外壳不作为障碍，实际组成员和加载占位参与检查。读取已有测量尺寸或共用展示估算，不把浏览器测量写入素材结果。布局确定后不因图片解码、视口变化或单项完成重新排整批。

## 异步与镜头

转换、上传及会话发送在开始时记录锚点和交互计数。转换返回时复核画布、只读状态与来源身份；上传预检结束时复核目标；跨画布的迟到结果不回写，已删除或撤销占位的结果只更新仍保留该占位的历史，不复活当前图。上传已有占位后目标删除／连线规则变化／进入只读，成功素材仍替换原占位，但不建立已失效的参考边。上传结果保留占位最新位置、父组和选中态，替换不是新撤销步骤；已存在的历史快照同步替换占位身份，撤销重做不会还原已完成上传的旧占位。

普通新增选中新批次并取消旧选中；会话批次不抢选区；等待期间发生新的指针、滚轮或键盘操作时，异步新增不改变当前选区。

新增节点默认自动执行 Toast“查看全部”。`canvasNodeFocus.ts` 按调用入口提供的 ID 发送通知，`useNewNodeFocus.ts` 在下一动画帧合并目标并检查尺寸。React Flow 尚未完成测量时最多再等 12 帧。单个居中，多个按整体绝对包围框缩放。

AI 会话的新素材、清单和 Job 占位在各自落图时就参与聚焦。同轮跨帧新增时，连同此前仍存在、未隐藏的新增节点一起展示。无需等待 SSE 的 `message.completed`、`done` 或 Job 完成。结束会话不再安排聚焦。

拖放文件或帧图、粘贴图片、工具栏选择文件、节点参考上传共用“查看全部”的视口计算。`importCanvasMediaFiles` 在预检后的 `onPrepared` 中调用一次 `appendImportedNodes`，一次性提交本批全部占位和 `showAll: true`。下一帧测量就绪即居中缩放。即使占位全部可见，也会适配可用区域。首次视口计算前返回的正式节点代替对应占位参与计算，聚焦后逐项回写不会再移动视口。

剪贴板同时含图片和有效工作流时，`nodes/function/paste.ts` 同步读取两种内容并固定指针落点。`importCanvasMediaFiles` 在图片预检通过时依次放入工作流和全部占位，使用 `beginCanvasNodeFocusBatch` 同步提交一次通知。预检失败仍单独导入有效工作流，工作流导入失败也不会拦住图片。切换账号或画布、进入只读时不补贴。两类内容各自沿用原有撤销记录。

上传入口仍分别决定落点。拖放和粘贴使用指针位置，文件选择器使用打开时的画布中心，节点参考按原规则放在目标左侧。聚焦范围只包含新上传的节点，已有参考目标和其他关联节点不参与计算。连线、选区、撤销及保存沿用原有规则。

手动创建、连线创建、粘贴与创建副本、档案素材与 Entity 添加、图片派生、视频派生、工作流与模板导入及接口返回的新节点，都遵循同一规则。编辑、剪辑和生成只有实际插入新节点时才触发。

### 新增范围和操作时机

[useNewNodeFocus](../../src/page/canvaspage/useNewNodeFocus.ts) 在执行帧按节点 ID 建立全图索引。[新增队列](../../src/page/canvaspage/canvasFocusQueue.ts) 用这份索引过滤已删除或隐藏的目标，[视口计算](../../src/page/canvaspage/canvasFocusViewport.ts) 继续用它换算父组位置。测量重试时下一帧重新读取图。多个批次同时到达时，先从本帧触发节点反查仍有新增的批次，再按原顺序补入已展示成员。移除一批的最后一个触发项不会带回这批旧卡。

队列跟踪待展示 ID、批次成员和占位替换链。删除清理推迟到微任务，给同一调用栈内的 Job 替换通知保留迁移机会。点击提示时重新收集当前批次的最新成员，解析替换链时去重并防止循环。清空队列时同步解除可见性等待、定时器和待执行的测量帧。

摆放和聚焦共用[外框计算](../../src/page/canvaspage/utils/nodeBounds.ts)中的 `getRectBounds`，一次遍历合并同一坐标系的矩形，各入口仍自行决定哪些成员可见。手动定位同时考虑来源时复用目标的已测外框。媒体就绪后使用该次实际高度复核真实可见区域，手动定位检查扣除留白后的区域。

- 即使目标已可见，也按“查看全部”重新适配。单个目标限制在 10%～800%，多个目标最高 800%，必要时可低于 10%。手动缩放范围不变。
- 扣除贴边的聊天和资产面板后，通常四周预留 48px，留白不超过可见宽、高各自的四分之一。展开聊天挤占宽度时，单个新增节点按[生成占位与结果适配](#生成占位与结果适配)收窄左右留白。批量、上下留白和清单手动定位维持原规则。超宽或超长卡片在最低倍率下仍放不全时对齐安全区域左侧或顶部。
- 已有上游、参考目标和旧组外框不计入范围。父组只用于换算绝对坐标，同批新建的组壳参与计算。删除和隐藏的节点会被过滤。
- `useNewNodeFocus` 在首个可测量帧把所有待展示的新增合并，AI 会话、不同上传批次和无批次新增共用一次 `newNodeFocusViewport` 计算。只有本次实际新增且仍可见的目标能发起缩放。`focusBatch` 分别记录各批成员，执行时才带上同批旧节点。等待期间移除某批最后一个新增项后，其他批次按各自范围展示，已展示的旧节点不会单独拉回视口。`beginCanvasNodeFocusBatch` 收集一次清单同步或一组 Job 回执，同步提交后立即通知。会话自动重连复用本轮批次。
- 新节点以实际落图时刻为准，等待期间的交互仍按原规则保护选区。平移与缩放在一次 250ms 动画中完成，减少动态效果时直接到达目标。指针未释放时等松手再执行，取消手势不重启。
- 标签页在后台、画布尺寸为零或贴边面板完全遮挡画布时，`waitForCanvasVisibility` 保留待展示请求，监听前台恢复、尺寸和面板变化。可用区域恢复后统一展示仍有效的目标，即使在首个动画帧之前按下收起按钮，也会先检查遮挡，保留排队的聚焦。切图、进入只读、初始视图重置和卸载都会清理等待，撤销的目标也从队列移除。
- 画布可见时，画布上的指针按下、滚轮或按键会取消待执行请求，停止动画和本批后续自动定位。聊天面板内点击、输入和滚动仍更新交互计数以保护异步选区，不打断镜头。排队被打断时，单个提供“查看全部”，多个提供“查看本批全部”。点击后重查画布和本批仍有效的目标，解析多级占位替换。
- 生成清单手动定位已有节点时显式传 `showAll: false`，保留原 100ms 合并时间、120% 目标倍率和已可见时的判断。清单补回实际缺失的节点仍按新增处理。

聚焦只修改浏览器视口。节点坐标、选区和撤销历史由原入口管理。手动打组、撤销重做、只读展示、历史画布加载、任务恢复、首页会话交接补回均不触发新增聚焦。从“我的空间”选素材新建画布保留首次整图适配。

按当前画布已展示的节点 ID 跨帧去重，不依赖批次是否一致。上传占位或同一 Job 的单张卡片一对一换 ID 时转移已展示标记和待展示目标，重复通知和状态更新不重播动画。按图中实际移除的 ID 清理展示记录与原批次成员，即使整图节点总数相同或增加也生效。删除后显式补回同一 ID 仍可聚焦。会话和其他 Job 的占位展开为多个结果、实际增加目标时重新展示整批。恢复入口继续落图／查询，但不产生新增聚焦。实时生成清单因初始视图或配置晚到而等待时，按本次访问的清单版本及正式节点 ID 保留原批次，实际补建时立即展示。仅有历史待落位日志的项不参与。续接流中新建的清单和实时提交的新媒体占位仍在落图时立即定位，身份判断见[任务视口通知](runner.md#批量新增的视口通知)。全页刷新不会恢复内存中的发送批次对象；已登记 Job 使用本地日志中预留位置恢复，尚未收到 Job 的输出没有可恢复的位置。

### 生成占位与结果适配

初始整图适配期间，`canvasNodeFocus.ts` 允许实时新增和替换通知进入当前画布的队列。`useNewNodeFocus.ts` 在 `pendingInitialView` 清除后统一测量此时仍存在的目标。恢复数据、只读和其他画布的通知仍不进入队列。React Flow 的 `setViewport` 返回 `false` 时，首次适配尚未生效，正式卡替换该占位可重新申请聚焦。已成功定位的节点换 ID 不重播。

展开聊天时，单卡左右各取「可见宽度减去节点原宽后除以 4」，通常限制在 16～48px，极窄视口仍受原四分之一上限约束。例如可见区域为 527×908px、卡片为 460×360 时，每侧留 16.75px，宽度允许放大到约 107%。高度或剩余空间不足时仍以完整展示优先。

图片和视频的首次生成结果解码且淡入完成后，`useMediaPreviewFrame.ts` 从内容框发出 `new Event('tc:canvas-media-ready', { bubbles: true })`。不播放淡入动画时，解码就绪即可通知。[展示记录](../../src/page/canvaspage/canvasFocusDisplay.ts) 按节点和 Job 身份接收首次就绪事件，复核最近一批新增目标时只将外框实测宽高用于当次视口计算，同帧合并并等初次镜头动画结束。后台或画布被完全遮挡时等可见区域恢复，若有新的新增请求则优先展示新批次。只有实际越过可见边界才重新适配整批，进入预留边距仍算可见。每个目标只检查首次结果，原地重试、上传替换、切换候选、切图、删除或用户接管后不拉回旧视口。

本次核对了[模板类型](../../src/api/canvasConfig.ts)和[仓库模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)中的普通任务、主体与组结构。聚焦依据 React Flow 的节点身份和可见性，媒体复核沿用图片、视频运行态的 `kind`、`source`、`status`、`jobId` 和所选结果。批次、DOM 引用和临时高度仅保留在当前监听中。请求[节点模板接口](canvas-config.md#画布节点结构核对依据)返回 401，未核对当前线上响应。

## 数据边界

以下新增字段仅用于浏览器调用或本地恢复，不属于节点模板、生成接口或卡片包：

| 字段 | 类型、默认和约束 |
| --- | --- |
| `layoutCanvasBatch.options.gap` | 可选 `number`，横纵共用的画布单位间距，省略为 `CANVAS_GRID_GAP`（80）。调用方提供非负有限值，仅参与前端布局 |
| `layoutCanvasBatch.options.columns` | 可选 `1\|2`，默认 2，最多取本批根节点数。自动新增入口使用默认值 |
| `CanvasPlacement.mode` | 可选 `'exact' \| 'auto'`，省略为自动；入口指定精确坐标时显式使用 `exact` |
| `CanvasPlacement.side` | 可选 `'left' \| 'right'`，省略不限制搜索方向 |
| `CanvasPlacement.targetId` | 可选 `string`，左侧上传或 Entity 参考的目标 ID，需在当前画布存在，搭配 `side: 'left'` 和冻结的右边界 `anchor`。省略时不按目标续排 |
| `CanvasPlacement.sequenceIds` | 可选 `string[]`，按清单顺序提供无入线项的正式画布节点 ID。默认不按清单成员恢复，仅供本次前端定位 |
| `CanvasPlacement.sourceIds` | 可选 `string[]`，代表实际上游或备用操作来源的节点 ID。非空时要求来源存在，采用右侧双列和纵向避让。省略或空数组不建立关联。`placeConnectedCanvasNodes` 用当前根节点的实际入线覆盖备用来源 |
| `CanvasPlacement.anchor` | 可选 `{x:number,y:number}`，冻结的绝对锚点。实际入线优先，忽略整批备用锚点。无入线时可指定操作来源右侧或发送中心，省略时关联布局按来源包围框计算，无来源序列取可见中心 |
| `layoutCanvasInsertion.options.avoidExisting` | 可选 `boolean`，默认关闭。关联输出、左侧参考及普通单卡续排时开启，例如 `{ existing: nodes, avoidExisting: true }` |
| `layoutCanvasInsertion.options.left` | 可选 `boolean`，默认关闭。为 `true` 时以锚点 X 为右边界，沿负 X 方向放置第二格 |
| `CanvasPlacement.gap` | 可选 `number`，续排和恢复使用相同的非负横纵间距，默认 80 |
| `CanvasPlacement.sequenceKey` | 可选 `string`，本页序列键，无来源清单使用项目／画布／清单身份，普通单张新增使用可见中心；有来源时使用来源集合，不写节点 |
| `CanvasPlacement.sequence` | 可选 `CanvasPlacementSequence`，显式共享的本页双列游标；无来源 Job 同轮分段回执使用，不持久化 |
| `CanvasPlacementSequence.slots` | 必填 `{id:string,next:{column:0\|1,x:number,y:number,rowHeight:number}}[]`，初值 `[]`；无记录时游标为 `{column:0,x:0,y:0,rowHeight:0}`。记录根节点身份与下一格相对锚点的偏移，尺寸来自首次展示估算或已有测量；不写业务 size |
| `CanvasPlacementSequence.anchor` | 可选 `{x:number,y:number}`，普通居中新增与无来源清单首次落位或恢复时记录，防止后续消息因视口变化换锚点；关联来源仍使用所属操作的锚点 |
| `CanvasNodeInsertion.placement` | 可选 `CanvasPlacement`，只传给新增布局。会话发送时 `placement.anchor` 单独记录无入线清单使用的备用位置，不随本轮新增素材变化。不写入节点 data |
| `CanvasNodeInsertion.interactionVersion` | 可选 `number`，发起时的交互计数，用于保护异步选区及判断原定位规则的延后提示。新增有无此字段均在落图时适配 |
| `CanvasNodeInsertion.batch` | 可选对象，必填 `anchor:{x:number,y:number}`、`inputIds:string[]`；`inputIds` 初值 `[]`，记录本轮实际新素材 ID。可选 `sourceId:string` 表示明确操作来源，`sourceIds:string[]` 表示所有有效引用和本轮已落图输入的去重集合，`sequence:CanvasPlacementSequence` 表示双列游标；省略时不启用对应能力。不进入后端或本地 Job 日志 |
| `CanvasNodeInsertion.focusBatch`、聚焦事件 `focusBatch` | 可选 `object`，用对象引用作为当页批次身份，无业务字段。上下文省略时事件使用 `batch` 对象，同帧新增跨批次合并，省略两者时不累计跨帧成员。Job 为单次调用／数组建立共享身份，Chat 每轮创建或复用发送上下文身份；不进节点、历史、接口或 Job 日志 |
| `importCanvasMediaFiles` 的 `input.position` | 必填 `XY` 对象，`x`、`y` 均为必填的 `number` 画布坐标，例如 `{ x: 240, y: 160 }`。各入口使用相同坐标结构，无需剪贴板来源标记 |
| `importCanvasMediaFiles` 的 `input.beforePlace` | 可选 `(context: CanvasNodeInsertion) => void`，仅本次浏览器调用使用，默认不执行。混合粘贴在提交占位前同步导入工作流，预检失败时只执行一次独立导入。回调不进入上传请求、节点、历史或日志 |
| `CanvasNodeInsertion.showAll`、聚焦事件 `showAll` | 可选 `boolean`。调用时省略则新增或一对多替换为 `true`，一对一替换为 `false`。会话和上传可显式传 `true`，清单手动定位已有节点传 `false`。事件传递计算后的值，恢复入口不发事件 |
| 聚焦事件 `deferred` | 可选 `boolean`，省略按 `false` 处理。未启用 `showAll`、非占位替换且交互计数变化时为 `true`，只提示主动定位 |
| `tc:canvas-media-ready` | 浏览器原生 `Event`，设置 `bubbles: true`，无自定义字段。由最近的 React Flow 节点获取展示 ID，仅所属画布使用 |
| `newNodeFocusViewport` 的 `options.chatExpanded`、`options.onlyIfClipped` | 可选 `boolean`，省略均按 `false`。前者表示展开聊天占用画布宽度，后者限制仅在目标越界时返回新视口，例如 `{ chatExpanded: true, onlyIfClipped: true }`。均不进入接口、历史或持久化 |
| Job 日志 `position` | 可选 `{x:number,y:number}`，有限画布坐标；受理创建占位后保存预留位置，缺省使用当前布局回退；现存节点的最新坐标优先。浏览器本地持久化，不进入 Job 请求或服务端节点字段 |

原 `origin`、`canvasProjectId`、`canvasFlowId`、`replacedId` 定义见[画布通知上下文](canvas.md#新增节点视口聚焦)。位置通过现有 React Flow→卡片包适配进入 `position`；组内位置仍为相对坐标。节点 `nodeType/kind/source/groupId/size/status/connections/inputs/content` 的业务协议不新增布局字段，不写 `ports/ui`。普通媒体 camelCase 结果与 Entity snake_case 视图分别消费。

`resolveCanvasFocusBatch` 只决定本轮聚焦使用的对象，按显式 `focusBatch`、已有 `batch`、新建独立对象的优先级返回。调用方将结果传给后续清单和任务，独立操作之间不共享身份。

`beginCanvasNodeFocusBatch(context: CanvasNodeInsertion): () => void` 是前端生命周期函数，没有新增接口字段：优先复用 `focusBatch`／`batch`，两者都没有时向传入上下文补一个 `focusBatch` 对象。内部 WeakMap 保存 `ids:Set<string>`（初值空）、`depth:number`（嵌套计数，初值 0）及发起画布／交互计数；最外层结束时移除记录并重查所属画布和当前可编辑状态。返回的结束函数可重复调用，只有首次生效。清单和 Job 在各自同步调用的 `finally` 中结束收集。恢复请求不进入集合，替换请求仅替换已有待发身份并更新通知映射，不把普通结果更新误作新增。

批量新增自动查看全部的浏览器通知示例为 `{ projectId: 'p', flowId: 'f', ids: ['new-a', 'new-b'], focusBatch: {}, showAll: true, deferred: false }`。其中 `focusBatch` 为该轮共享的对象引用。完整字段见[画布通知上下文](canvas.md#新增节点视口聚焦)。

本次核对 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前在线模板。依据 `src/api/canvasConfig.ts`、[配置核对规则](canvas-config.md#画布节点结构核对依据)及[已有模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查四类任务、Entity 与组壳的层级、空值及结果容器。样例的旧 `inputs.skills` 不作为当前输入协议依据。视口只消费运行态身份、位置与展示尺寸，不读写业务输入或结果。

## 验证与维护

### 新增聚焦与手动定位复用验证

这次重构共用外框计算、聚焦批次判定和手动定位的单选步骤。请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401（Token 无效），未能核对实时响应。按[结构核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[现有模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)复核 text、image、video、audio、entity 的种类、来源、分组、可空位置与尺寸、状态、连线、输入和结果结构，以及 group 的 `group_data` 组壳。几何计算只读取 React Flow 的位置、父组和展示尺寸，媒体补测只在当次适配生效。未修改节点字段、保存协议或 Job 查询参数。

- 34 个相关测试文件共 743 项通过，覆盖外部和小地图定位、嵌套组、媒体高度复核、删除同帧新增项、遮挡恢复、取消、占位替换与清单分段提交。本次视口测试按仓库忽略规则保留在工作区。另行复跑的两个存量失败文件共 28 项通过，一键整理连线夹具和聊天审核标记两项仍失败，与修改前一致。
- 对照改动前的代码，3,000 组不同坐标、父组、目标尺寸和缩放条件下，外框及镜头计算结果一致。隔离业务网络的 Edge 验证覆盖 1440×1000、390×844、跨批次聚焦、中途打断和双列刷新续排。两种尺寸下六张卡的 DOM 外框、平移与倍率一致。截图单通道最大差值分别为 2 和 1，同一版本重复截图也有同等幅度的差异。
- 全量类型检查仍有 5 个存量测试文件的 8 项错误，与改动前输出一致。缺少聊天样例和 `flowConfirmation` 模块的测试未纳入通过数。未联调线上生成、上传和转换服务。

### 双列新增和刷新续排验证

本批请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401（Token 无效），未核对当前在线模板。对照[核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)、[已有 HTTP 样例](../../src/page/canvaspage/fixtures/node-templates.http.json)和[上传与转换对照](canvas-image-node-interface-comparison.md)检查 text、image、video、audio、entity 和 group。普通节点核对 `node_type`、`kind`、`source`、`group_id`、`position`、`size`、`status`、`connections`、`inputs` 与 `content.results`，保留模板中的空值和结果容器。组壳仍读取 `group_data`。续排只消费运行态连线、绝对位置和展示尺寸，不改变身份、结果、模板、保存字段或版本。

- [Store 回归](../../src/stores/canvasStore.grouping.test.ts)覆盖直接加载保存图、同源重新生成补第二格和换行、撤销重做。另有布局、上传、Entity、清单、Job 和浏览器回归用例按仓库忽略规则保留在工作区。
- 业务网络隔离的 Edge 验证覆盖实际 React Flow 与节点组件。390 像素视口下每张新增后序列化、完整刷新、重新加载，在第 1、2、3 张后分别验证下一格。另检查了视口外上游、面板遮挡、拖动、回写、精确位置及宽窄屏截图。
- 1,000 组小数坐标、不同宽高、视口与缩放模拟中，左右两侧批量、逐张和刷新后续排坐标一致。扩展回归 27 文件共 597 项，595 项通过。基线已有的一键整理夹具连线和聊天人脸审核标记两项失败仍在。全量类型检查与修改前的 8 项报错一致，排除涉及的 5 个存量测试文件后其余 804 个入口文件无类型错误。未联调真实上传、转换或生成服务。

### 布局计算复用验证

本次 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前在线响应。按[节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)、[模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)及[三接口字段对照](canvas-image-node-interface-comparison.md)检查 text、image、video、audio、entity 和 group。普通节点检查类型、来源、组归属、位置、尺寸、状态、连线、输入和所选结果，组根检查 `group_data`。素材投影和保存往返使用已有上传、转换样例，未修改协议字段。

对 1,000 组模拟画布比较网格、双列、入线落位与上游锚点，4,000 次结果一致。隔离业务请求的 Edge 测试使用真实 React Flow 和节点组件，覆盖遮挡、缩放、避让、拖动后续排、保存恢复及精确位置。修改前后双列和窄屏恢复两张截图逐字节一致。

### 上游优先与右侧避让（2026-12-19）

本次仅调整自动新增时的 React Flow 位置计算，保留自动聚焦、缩放、选区、历史和保存协议。开发网关的 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未核对最新在线模板。对照 `src/api/canvasConfig.ts`、[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)和[已有 HTTP 样例](../../src/page/canvaspage/fixtures/node-templates.http.json)，用 text、image、video、audio、entity 与 group 的投影检查布局前后的业务数据。普通节点沿用 `node_type`、`kind`、`source`、可空 `group_id`、`position`、`size`、`status`、`connections`、`inputs`、`content.results`，组壳从 `group_data` 读取。模板中的空坐标和尺寸保持原值，旧样例的 `inputs.skills` 不作为当前输入依据。

- Vitest 定向回归覆盖 18 个文件共 507 项。包括多上游、同批依赖、跨组坐标、连续障碍、重新生成、清单分项、Job 预留与新结果、同批历史、手动位置和原有自动聚焦。清单测试按 `MuseGenerationChecklist` 构造任务，不依赖缺失的历史消息样例。
- `scripts/canvas-related-placement.browser.test.ts` 在隔离 Edge 中挂载真实 React Flow、TaskNode 和 Store。65% 视口与平移至上游不可见、缩放至 160% 并模拟贴边面板时，首次新增三卡坐标一致。验证了右侧向下避让、双列续排、拖动、结果替换、保存恢复和精确位置。业务网络已隔离，未调用真实生成服务。
- 使用项目 `tsconfig.json` 和 TypeScript 编译器检查本次涉及的 13 个源码、测试和脚本文件及其依赖，诊断数为 0。全项目类型检查仍在其他四个聊天测试报出 7 条诊断，涉及缺失的 `muse-chat-20261217.json` 与依赖该样例的回调类型。

定向测试覆盖混合尺寸批次、精确落点、局部避让、遮挡视口、失效指针、反向抽线、上传替换与撤销重做、关联节点、会话受理和乱序 Job。测试采用 `*.test.ts/tsx`，按仓库既有规则在本地忽略，不强制加入 Git。生产预览使用隔离接口和独立 Edge 上下文，结果记录见本节后续验证记录；不等同真实后端联调。

### 生成占位与结果适配验证

等宽旧版的验证记录。在 1260×908 的隔离 Edge 窗口模拟聊天面板占用左侧 733px，使用真实 React Flow、`trackCanvasJob`、`JobNode`、`TaskNode` 和本地模拟查询。图片占位外框与可见卡片均为 460×360，正式卡接替时外框和约 107% 的倍率保持不变。1:1 结果保留该倍率，9:16 图片和视频封面在高度展开后适配到约 97%，上下各留 48px。手动缩放至 130% 后结果就绪未改变镜头。另覆盖遮挡后恢复、减少动态效果及文本、音频占位。

本次 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401。依据 [配置核对规则](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 及[留存模板](../../src/page/canvaspage/fixtures/node-templates.http.json)核对 text、image、video、audio 的任务类型、来源、组归属、可空布局、状态、连接、输入和结果容器。视口读取运行态来源、类型、任务身份、状态和展示尺寸，不改接口、素材结果或保存数据。未验证当前在线模板及真实生成。

### 新增聚焦边界验证

- 24 个 Vitest 文件共 519 项通过。`canvasFocusLifecycle.test.tsx` 覆盖首帧前收起面板、等待期间移除追加节点、跨批重用 ID、整图等长或变长、连续替换与混合粘贴成功、预检失败和切图。`runner/canvasJobs.test.ts` 在模拟查询中核对同一任务从占位到生成中、再到新正式 ID 的连续交接。固定节点校验、普通上传、只读、历史加载、打组和撤销重做沿用原有规则。
- 隔离 Edge 的 `scripts/canvas-new-node-focus.browser.test.ts` 验证首帧前和等待期间收起遮挡面板，两种时序都能按剩余区域同时展示三个不同来源的新增。另用模拟上传暂停网络回执，混合粘贴两张图片和两个工作流节点只发一次新增通知，实际倍率与“查看全部”一致。混合粘贴、普通图片粘贴、文件选择、拖入和节点参考共 8 组、13 个文件，完成后视口样式变化均为零。
- 本次未修改节点结构和上传、转换、Job 或保存协议。请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，按 `src/api/canvasConfig.ts` 和 `src/page/canvaspage/fixtures/node-templates.http.json` 核对 text、image、video、audio、entity 的任务容器及 group 的 `group_data` 与成员结构。上传沿用 `result_data.nodes`，没有取得最新在线模板或进行真实后端联调。
- 全量 TypeScript 检查仍受缺失的 `src/page/canvaspage/chat/fixtures/muse-chat-20261217.json` 阻塞。排除直接引用该样例的 5 个测试文件后，其余 768 个文件无类型错误。

### 同帧合并与可见恢复验证

- Vitest 定向回归 23 个文件、505 项通过。`useNewNodeFocus.test.tsx` 核对跨批次合并、同批追加、重复通知、身份替换、后台、零尺寸和遮挡恢复，以及切换画布或撤销时清除待展示目标。`chatJobs.focus.test.ts` 覆盖三份配置和初始视图分别晚到、切图后恢复、同一清单混有历史待落位项。较长的 TSX 测试复用原有 Hook 挂载环境，没有新增可独立拆分的界面。
- 隔离 Edge 使用实际 React Flow 卡片边界检查三个不同来源的新增同时展示，收起遮挡面板后按剩余区域居中，手动移动后重复通知不拉回视口。模拟 AI 流在结束前检查首个、追加和批量占位。拖拽、粘贴、文件选择和节点参考上传共 7 组、11 个文件，占位时倍率与“查看全部”相符，回写后视口样式变更次数均为零。
- 本次只改浏览器聚焦调度。请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，使用 `src/page/canvaspage/fixtures/node-templates.http.json` 核对 text、image、video、audio、entity 和 group 的节点结构。没有变更字段、转换、上传或持久化协议，未做真实后端联调。
- 全量 TypeScript 检查受缺失的 `src/page/canvaspage/chat/fixtures/muse-chat-20261217.json` 阻塞。排除直接导入该文件的 5 个测试后，其余 767 个文件检查通过。

### 七类新增即时聚焦验证

手动创建、连线创建、复制粘贴、素材与主体添加、图片派生、视频派生、工作流导入及接口新增都由 `requestCanvasNodeFocus` 决定查看方式。生成清单的“定位”单独保留原规则。页面组件只调整此调用参数，较长的 TSX 测试继续沿用已有挂载环境和断言，没有新增可拆分的界面。

- Vitest 两次定向回归共 23 个文件、492 项通过。`useNewNodeFocus.test.tsx` 对比自动适配和点击 Toast 的视口，覆盖同帧合并、跨帧追加、已有来源排除、占位替换和打断。`Canvas.insert.test.tsx`、`canvasResourceNodes.test.ts`、`canvasStore.videoDownstream.test.tsx`、`api.test.ts` 和 `canvasJobs.test.ts` 从实际入口检查目标 ID 和查看方式。额外覆盖加号、首页会话恢复、打组及撤销重做。
- 隔离 Edge 中的 `scripts/canvas-new-node-focus.browser.test.ts` 通过。用实际卡片边界核对单个和批量新增、侧栏避让、不同初始倍率、手动创建、重新生成、工作流导入、创建副本和粘贴。另用模拟回执验证会话结束时视口保持不变，拖入、粘贴、文件选择和节点参考上传共 7 组，11 个文件回写后均未再次修改视口样式。
- `chat/fixtures/muse-chat-20261217.json` 缺失，`chatChecklistCanvas.test.ts` 无法加载，全量 TypeScript 检查未通过。排除直接导入该文件的 5 个测试文件后，其余 767 个文件类型检查通过。在线模板请求返回 HTTP 401，按上方[数据边界](#数据边界)的样例核对，未做真实后端联调。

### 画布上传占位即时聚焦验证

`Canvas.insert.test.tsx` 检查拖放、图片粘贴、文件选择和节点参考上传仅为本批新增发出一次查看全部通知，`useNewNodeFocus.test.tsx` 检查单个和多个占位下一帧聚焦、测量前替换及逐项成功后只执行一次动画。沿用原有画布和 Hook 测试环境，无新增界面职责。连同布局、上传、资源导入、会话和 Job 回归，10 个文件 340 项通过。

隔离 Edge 挂载真实画布，拦截上传并在占位聚焦后放行模拟回执。1440×900 窗口初始 47% 时，粘贴、工具栏选文件、节点参考各测单图和双图，并回归拖入双图。单图均放大至约 165%，横排双图约 134%，目标左侧纵排的双参考约 76%。7 组共 11 个占位均按本批范围完整居中，倍率与“查看全部”一致。全部回写期间视口样式变化次数为 0，参考连线从占位转接到正式节点，数量不变。未请求真实上传服务。

此前拖入专项另测三张方图、120% 时拖入单图、边缘拖入双图、390×840 窗口拖入四图，以及左侧面板展开时混合拖入图片、视频和音频，均完整居中，逐项回写不重复聚焦。

本次节点模板 GET 返回 HTTP 401。按上文已有模板、[三接口对照](canvas-image-node-interface-comparison.md)及[三类上传样例](canvas-upload-template-field-comparison.md)核对图片、视频、音频的占位和正式节点边界。已移除剪贴板来源标记，节点结构、上传与保存协议不变。应用源码和相关测试的定向类型检查通过，全量类型检查受缺失的 `chat/fixtures/muse-chat-20261217.json` 及其关联类型错误阻塞。

### 会话落图即时聚焦验证

让模拟会话保持运行，在隔离 Edge 中使用真实 `runMuseCanvasTurn`、`applyChatJob`、React Flow 和 `JobNode`，以排队中的视频任务验证视口。在 1440×900 窗口，初始 47% 时首个占位出现后缩放至约 212%，一秒后追加第二个节点时一起居中至约 101%，与同帧创建两个节点的视口一致。390×840 窗口同时落图四个节点也完整可见。上述测量均在 `done` 前完成，结束后视口没有再次变化。倍率取决于可用空间和节点尺寸。

`useNewNodeFocus.test.tsx` 覆盖同帧与跨帧合并、主动查看与自动定位一致、去重及一对多替换。`canvasJobs.test.ts` 和 `chatJobs.focus.test.ts` 检查视频占位与实时清单在流结束前通知。连同相关回归共 10 个文件 255 项通过。应用源码和可独立运行的相关测试类型检查通过。工作区缺少 `chat/fixtures/muse-chat-20261217.json`，全量类型检查未通过，另用内存中的双图清单样例验证 `chatChecklistCanvas.test.ts` 两项通过。节点模板接口仍返回 401，按上文已有样例核对，未联调真实生成服务。

### 会话自动查看全部验证

`useNewNodeFocus.test.tsx` 对比自动定位和点击“查看本批全部”的视口，覆盖已可见的单个与多个目标、跨秒收集、占位替换、普通新增隔离及用户打断。`chatJobs.focus.test.ts` 和 `canvasJobs.test.ts` 覆盖新旧媒体同批、清单确认补回、查询合并与历史隔离。`chatErrorPresentation.test.tsx` 核对五种媒体状态、错误转义与无结果链接。连同视口计算、会话恢复、取消、工具卡、消息归并及悬浮任务区，10 个文件共 252 项通过。

隔离 Edge 使用真实 React Flow、TaskNode、ChatBubble 和模拟媒体回执，1440px 单个和双节点、390px 四节点均完整显示在面板之外，五种状态图文对齐且减少动态效果时加载图标静止。应用源码及本次修改的四个测试文件类型检查通过。工作区缺少 `chat/fixtures/muse-chat-20261217.json`，全量类型检查及依赖该样例的 `museCanvasRun.test.ts`、`chatChecklistCanvas.test.ts` 未通过，未联调真实生成服务。

### 批量完整展示验证（2026-12-18）

本次修改 `canvasFocusViewport.ts`、`canvasNodeFocus.ts`、`useNewNodeFocus.ts` 的视口计算、批次收集和交互取消提示，以及 `chatChecklistCanvas.ts`、`museCanvasRun.ts`、`canvasJobs.ts` 的通知边界。单个新增倍率、右侧一行两个的落位、选区、节点数据和撤销历史沿用原规则。清单协调复用普通函数，没有新增产品 TSX 区域或全局 Store；仅更新现有 Hook 内的提示按钮文字。

- 核心 5 个文件 201 项通过：`canvasFocusViewport.test.ts`（17）、`useNewNodeFocus.test.tsx`（22）、`chatChecklistCanvas.test.ts`（29）、`museCanvasRun.test.ts`（19）、`canvasJobs.test.ts`（114）。覆盖超大批次与低于 10% 的适配、已有低倍率完整可见不移动、嵌套组、单个原倍率、显式跨秒／嵌套批次、清单整批通知、占位多级与一对多替换、取消后主动查看、切图隔离及恢复不聚焦。
- 扩展回归 `canvasMediaImport.test.ts`（36）、`canvasResourceNodes.test.ts`（7）、`chatCancellation.test.ts`（4）、`useChatAskSubmission.test.tsx`（19）通过。上述共 267 项通过。命令为 `node node_modules/vitest/vitest.mjs run` 后接对应 `src/page/canvaspage/` 路径。
- 同次扩展运行的 `chat/useChatSend.acceptance.test.tsx` 有 8 项既有失败，均在第 92 行把初始化扫描产生的空列表写入 `[[]]` 与预期 `[]` 比较。使用 `artifacts/new-node-focus/baseline.vitest.config.ts` 仅在测试编译内移除本次 `museCanvasRun` 的四处批次接入，保留用户已有修改，8 项仍在同一断言失败；HEAD 也有该初始化扫描。本任务未修改这些用例或原消息处理，不将整次扩展命令记为全通过。
- `node node_modules/vitest/vitest.mjs run scripts/canvas-new-node-focus.browser.test.ts` 1 项通过。独立随机端口 Vite、隔离 Edge 和业务网络，复用真实 React Flow、TaskNode、Store 与聚焦 Hook；实际 DOM 检查 1440px／390px 视口、左侧遮挡、全部六个新节点完整可见、低于 10% 的超大跨度、单个 50% 拉近至 120%／200% 保持、跨秒结束后定位、用户滚轮取消、结果更新及撤销重做不改视口。桌面和窄屏截图保存在 `artifacts/new-node-focus/` 并已查看。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。测试与浏览器产物按现有忽略规则保留在工作区，未强制加入 Git。

模板 GET 被本机代理 `127.0.0.1` 拒绝，HTTP 000，未核对当前在线响应。依据 `src/api/canvasConfig.ts` 与既有 `fixtures/node-templates.http.json`、聊天清单样例验证本次调用边界；只读取运行态 ID、父组坐标和展示测量，不改六类节点字段、结果、接口或保存协议。浏览器使用模板空卡，验证几何可见范围，不代表媒体服务、线上生成、真实后端或生产构建已验收。

### 来源右侧双列验证（2026-12-18）

本次修改共用布局、Store 导入／派生、资源转换关联入口、图片编辑／节点 API 新增、聊天发送锚点、正式清单及 Job 占位／结果。没有修改产品 TSX 或新增界面区域；纯布局计算留在 `canvasPlacement.ts`，沿用原组件和状态生命周期。

当前 `GET https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates` 被本机代理拒绝，HTTP 000，未取得在线响应。依据 `src/api/canvasConfig.ts`、`fixtures/node-templates.http.json` 与[三接口字段对照](canvas-image-node-interface-comparison.md)核对 text/image/video/audio/entity/group 的身份、类型、来源、归组、可空布局、状态、连接、输入及结果容器；六类模板用例检查放置前后完整 `data/graphNode` 相同，仅运行态根节点坐标变化。组壳仍通过现有 `group_data` 适配；普通媒体和 Entity 结果分别按原结构消费。上传和转换回归使用已有真实样例，未请求真实上传、转换或付费生成服务。

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/canvasPlacement.test.ts src/page/canvaspage/canvasViewport.test.ts src/page/canvaspage/chat/chatChecklistCanvas.test.ts src/page/canvaspage/runner/canvasJobs.test.ts src/stores/canvasStore.grouping.test.ts src/stores/canvasStore.videoDownstream.test.tsx src/page/canvaspage/import/canvasResourceNodes.test.ts src/page/canvaspage/Canvas.insert.test.tsx src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/useNewNodeFocus.test.tsx src/page/canvaspage/nodes/function/image-edit-save.test.tsx`：11 文件、319 项通过。覆盖连续单个／批量双列、混合尺寸、窄视口、多个上游、同批依赖、组内坐标、来源删除、无来源锚点冻结、明确落点、左侧参考、撤销重做、上传、镜头和结果原位替换。
- 随后追加 `canvasJobs.test.ts -t "同来源首个 Job|已有正式主卡"`：2 项通过、112 项未选中；覆盖占位换成正式 ID 后继续第二格，以及已存在主卡保留首格、新结果从第二格展开。两批合计 321 个不同定向用例通过。
- `node node_modules/vitest/vitest.mjs run scripts/canvas-related-placement.browser.test.ts`：1 项通过，独立随机端口 Vite 与无头 Edge 挂载真实 TaskNode／React Flow／Store。实测三个新增一行两个、与障碍重叠、真实鼠标拖动后第四项续排、结果回写及保存恢复保位、390px 视口不减列和精确插入优先；无页面异常。已查看 `artifacts/related-placement/two-columns.png`，另有 `narrow-restored.png`。所有业务网络被隔离，不代表真实后端验收。
- 扩展运行的 `nodes/function/actions.test.ts` 为 34 项通过、1 项存量失败：`resolveNodeMedia` 返回 `details`，旧断言只接受 url/kind/name。已与 `git show HEAD:src/page/canvaspage/nodes/function/media.ts` 核对，当前实现与仓库原版本一致；未为本次布局调整修改媒体解析或放宽断言。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；23 个涉及文件 UTF-8、716 个本地文档链接及本次差异空白检查通过。逐个检查了新增／修改函数的中文职责注释和新测试文件说明。

初次测试启动因沙箱 `spawn EPERM` 失败，按环境授权后使用已安装 Vitest/esbuild 执行；未修改依赖。新增及更新测试继续遵守既有 Git 忽略规则，保留在本地工作区。未执行生产构建或真实服务联调。

2026-11-25 大组件拆分检查：`Canvas.tsx` 当时只调整现有菜单、上传和事件入口，没有新增独立 JSX 业务区域；坐标与布局计算提取为普通函数，继续复用菜单及聚焦 Hook。`useChatSend` 当时只增加本轮上下文引用，未引入第二份图状态或额外全局 Store。


### 2026-11-25 实际验证

- 定向 Vitest 最终分批通过 15 个文件、250 项：`canvasPlacement`、`canvasViewport`、`useNewNodeFocus`、`Canvas.insert`、`canvasMediaImport`、`canvasResourceNodes`、`canvasJobs`、`useChatSend.acceptance`、`useChatSend.assetRegistration`、`useChatSend.uploadMentions`、`museCanvasRun`、`canvasStore.grouping`、`canvasStore.videoDownstream`、`canvasStore.chatMedia`、`image-edit-save`。上传测试额外断言一次撤销移除整次上传、重做恢复真实身份，以及预检期间目标删除不创建占位。分组旧测试补全 DOMRect 并按新自动避让规则更新预期后通过。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。
- `node node_modules/vite/bin/vite.js build --mode production` 退出 0；仍提示既有分包超过 500 kB。
- 独占 `127.0.0.1:8898/muse` 生产预览下运行本地 `artifacts/canvas-placement.browser.test.ts`，常规画布和真实展开 600px 聊天抽屉的场景均通过：可见中心、连续新增、已有节点坐标稳定、缩放保持、精确粘贴、撤销重做、缩放后拖入、双击和右键固定落点。最终生产包复跑展开场景通过，无页面异常；已人工查看截图。接口均被隔离，模板夹具不代表在线响应。
- 本次修改文件 UTF-8 与文档本地路径检查通过，`git diff --check` 通过。新建的本地测试及浏览器截图继续受已有忽略规则管理；已跟踪的 `canvasStore.grouping.test.ts` 同步更新。

未完成真实后端联调，当前模板请求失败的限制仍如上所述；没有将隔离浏览器验证计为真实上传／生成服务验收。


## 新增入口全面复核与修复（2026-11-25）

本轮重新从实际写入点核对：底部／双击／右键／正反向抽线、拖入任务、文件及图片粘贴、远程帧下载、档案／Entity 转换、参考上传、工作流／本地模板、复制、图片派生与尺寸导出、视频剪辑／编辑／延长、节点 API 整图动作、Chat 素材受理／Job，以及分组创建和历史恢复。空间建图和首页交接继续调用共享投影入口。修复下列绕过或时序问题；加载、恢复和现有节点结果更新不当作新建入口重排。

| 问题 | 当前处理 |
| --- | --- |
| 图片派生和视频剪辑先建节点再连线，需撤销两次 | 创建与连线同一事务，连接校验失败不留下孤立节点；组框扩展也在该次历史内 |
| 上传撤销／删除后完成，重做恢复永久占位 | 迟到完成只替换仍保留的历史快照，不复活当前图；成功快照恢复真实节点，失败快照恢复错误状态；真实连线 ID、role/order 和双方引用一起同步 |
| 组内上传或 Job 替换为大图后超出组框 | 对受影响父组执行 contain 扩展，保留成员绝对位置；历史快照各自换算并包围；新组未提供布局的成员首次按统一批次排列 |
| Job 加载卡没有新增撤销记录，其他操作撤销后退回旧占位 | 实时新 Job 占位登记一次新增历史；结果同步同 Job 的历史快照，不另加历史。快照输入／名称／连线仍保留可撤销版本，结果、身份和布局保持一致。恢复来源不新增历史 |
| 空结果终态或查询失败后，撤销其他操作恢复旧加载状态 | 没有正式卡片的终态和查询错误也按 Job 身份同步相关历史；错误不伪造服务端失败状态，恢复错误展示不新增历史 |
| 撤销后查询停止，重做只剩加载卡 | 恢复节点后在微任务中复核画布并续接日志查询；已终态节点不重查，已停止的查询错误仍不隐式重试；只读状态停止回写 |
| Job 查询版本覆盖已保存版本 | 已有节点保留运行态版本和父组、位置；新节点仍取真实响应版本 |
| 只选组框复制遗漏成员，跨组成员粘贴间距错误 | 剪贴板包含组成员及端点都在批次内的边；未复制父组的成员先转为绝对坐标，整组成员仍保留相对坐标 |
| 复制生成中节点携带原 Job，原任务回写会误删除副本 | 副本分配新 ID、版本 0，清除 Job／执行身份；排队／生成中副本回到 idle，保留已有素材结果；不重新发送任务 |
| 远程帧 fetch、模板动态加载或系统剪贴板读取后写入另一个画布 | 等待前捕获画布身份和交互计数，等待后重查画布／只读状态；下游沿用交互计数保护选区，当前新增聚焦规则见[异步与镜头](#异步与镜头) |
| 图片编辑导出期间切图或移动来源 | 保存开始冻结来源右侧的绝对锚点；每次导出／上传等待后复核来源，当前父组用于最终相对坐标换算；失去交互权限时不抢选区 |
| 节点 API 整图动作覆盖等待期间的编辑 | 来源删除、切项目／画布或只读时丢弃；业务内容／图结构变化时报告冲突，不自动重试；仅布局移动时保留已有节点的最新布局，新节点按冻结的来源右侧统一放置 |

### 本轮新增的浏览器调用参数

这些字段只存在于函数参数或图片编辑回调，不属于节点或后端协议。

| 字段 | 类型与约束 |
| --- | --- |
| `addNode.extra.connectFrom` | 可选 `{source:string,sourceHandle:string|null,targetHandle:string|null}`；target 由创建出的节点 ID 决定；缺省不建边，提供时校验与创建必须一起成功 |
| `addNode.extra.interactionVersion` | 可选 `number`；与当前计数不同时保留旧选区并仅提示定位；在建立节点 data 之前剥离 |
| `importWorkflow` 第三参数、`applyTemplateAt` 第三参数 | 可选 `CanvasNodeInsertion`，默认 `{}`；传递异步镜头权限，不写工作流或节点 |
| `importCanvasMediaFiles.input.interactionVersion` | 可选 `number`；远程帧预下载传入最早计数，省略时在上传入口捕获 |
| 图片编辑回调 `insertion` | 可选 `ImageEditInsertion = CanvasNodeInsertion & {position:{x:number,y:number}}`；提供时 position 必填，为保存开始时的世界坐标；项目／画布键用于来源检查，缺省兼容同步编辑调用 |

未扩展服务端数据格式。复制时 version 0、status.jobId null 和运行中转 idle 使用既有新身份／空任务语义；没有从浏览器解码补造媒体结果。组壳仍不含 groupId，普通节点保存组内 position。当前模板 GET 再次因本机代理不可达返回 HTTP 000，本轮字段核对依赖现有真实样例和类型，未核对在线响应。

大组件检查：Canvas 仅补充已有异步入口的归属检查；未新增 JSX 区域，复用原菜单和上传入口。历史与组框修复集中在 Store 和现有 Job 协调器；未改动用户同时进行的 TaskNode、正文组件或浏览器脚本修改。


### 全面复核的实际验证

- 定向 Vitest 先通过 18 文件、310 项；补齐空结果终态、查询错误与恢复分支后，重跑受影响的 `canvasJobs`、`canvasStore.grouping`、`api`、`museCanvasRun` 共 4 文件、136 项通过（其中 Job 为 95 项）。本轮合计覆盖 18 文件、314 个不同用例，没有将重复运行累计为不同用例。
- 新增回归覆盖：上传撤销后成功／失败与重做、组内大图替换、原子创建和连线、组壳复制、跨组成员绝对位置、生成中副本身份隔离、Job 结果和空结果历史同步、重做续查、只读恢复、历史输入保留、图片导出冻结坐标、远程帧等待期间切图、整图响应冲突保护。
- 最终 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `node node_modules/vite/bin/vite.js build --mode production` 均退出 0。构建仅保留既有超过 500 kB 的分包提示。
- 独占 `127.0.0.1:8899/muse` 生产预览运行 `artifacts/canvas-placement.browser.test.ts --audit-group` 和 `--expanded-chat` 均通过：只选组框复制完整成员、整组粘贴一次撤销／重做后坐标一致，以及展开聊天面板后的可见中心、连续新增、旧节点稳定、精确粘贴、缩放后拖入、双击／右键固定落点。无页面异常；两张截图已人工查看。
- 本轮修改文件中文注释与文档对照已检查；UTF-8 解码、无替换字符、说明文档本地路径和 `git diff --check` 均通过。沿用仓库忽略规则管理本地测试与截图，不强制加入 Git。

浏览器使用隔离接口和独立 Edge 上下文，未进行真实上传／生成后端联调；当前在线模板响应仍未取得。上述通过范围不代表服务端最新协议已验证。


## 自动拉近实现与验证（2026-11-25）

以下记录旧版实现与当时验证；单个和批量新增当前按上方[异步与镜头](#异步与镜头)完整适配，不再回退首节点。

新增纯计算文件 `canvasFocusViewport.ts` 负责倍率、可见区域和批次范围；`useNewNodeFocus.ts` 管理测量等待、弱引用批次去重、通知和可中断动画；`canvasNodeFocus.ts` 传递临时批次身份。`components/CanvasInsertMenu.tsx` 提交正反向拖线新增的成功通知，`runner/canvasJobs.ts` 与 `chat/museCanvasRun.ts` 统一单次任务、数组和跨分段输出的身份。沿用已有所有创建／导入入口，不从节点数组变化猜测新增。

本次修改前再次请求当前 node-templates，因本机代理不可达返回 HTTP 000。已对照 `src/api/canvasConfig.ts`、既有模板说明及真实结构样例核对六类节点：只读取 React Flow 的 ID、parentId、position、展示尺寸和关联边；未改变 nodeType/kind/source/groupId/size/status/connections/inputs/content 或结果字段，未写入 ports/ui。未核对最新在线响应。

大组件检查：Canvas 只调整已有创建回调和通知时点，无新增 JSX 区域；纯视角计算独立为普通函数，状态与订阅保留在现有聚焦 Hook，不增加全局 Store。


### 自动拉近的实际验证

- Vitest 11 个文件、234 项通过：`canvasFocusViewport`（12）、`useNewNodeFocus`（18）、`Canvas.insert`（21）、`canvasJobs`（95）、`museCanvasRun`（8）、`useChatSend.acceptance`（6）、`useChatSend.assetRegistration`（20）、`canvasMediaImport`（19）、`canvasResourceNodes`（6）、`canvasStore.grouping`（27）、`canvasViewport`（2）。覆盖倍率边界、批次与嵌套组坐标、面板遮挡、超长卡片、主动查看全部、跨秒／跨分段去重、占位多级替换、交互取消、松手执行、减少动态效果、抽线成功通知及撤销重做不重复聚焦。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `node node_modules/vite/bin/vite.js build --mode production` 均退出 0；构建保留已有超过 500 kB 的分包提示。
- 独占 `127.0.0.1:8900/muse` 生产预览，`artifacts/canvas-placement.browser.test.ts --expanded-chat` 和 `--audit-group` 均通过。使用真实 React Flow 和聚焦 Hook，确认低倍率新增后为 120%、连续新增不叠加、聊天抽屉遮挡、粘贴／拖入／双击／右键的原坐标不变、整组复制，以及撤销重做后节点坐标和视口均一致。跨秒批次浏览器检查直接发送临时聚焦通知，真实 Chat／Job 传递链由上述定向测试覆盖；未将它报告为生成服务联调。无页面异常，两张截图已人工查看。
- `git diff --check`、修改文件 UTF-8 与说明文档本地链接检查通过。测试文件仍遵循既有 `.test.ts/.test.tsx` 忽略规则；已跟踪的 `museCanvasRun.test.ts` 正常保留修改，未强制加入其他本地测试和浏览器产物。

模板在线响应未取得，真实上传／生成后端未联调；本次浏览器采用隔离接口。


## 节点菜单粘贴与创建副本

[画布 Store](../../src/stores/canvasStore.ts) 的 `insertGraphCopy` 只计算一次批次根节点边界，先分配所有新 ID，再映射父组、内部连线和素材引用。只有根节点叠加落点偏移，批次内的组成员保留相对坐标。

工作流先经 `sanitizeGraphForCanvas` 校验，再共用以上复制逻辑。指定位置时精确落点，否则从可见中心自动避让。工作流导入会关闭节点拖拽和连线动画标记，并核对分组序号。异步期间若交互版本发生变化，保留原画布上用户当前的选区，聚焦请求仍携带原插入上下文。

节点右键菜单打开时通过 `screenToFlowPosition(..., { snapToGrid: false })` 冻结落点；点击“粘贴”后交给 `pasteFromClipboardAt` 精确放置，允许重叠，不随鼠标移动或菜单避让改变落点。此入口只处理已复制的画布节点。

“创建副本”与 Ctrl／Cmd+D 直接对选区生成快照，按根节点边界右侧加 32 画布单位插入；整组成员保持相对布局，单独组成员转绝对坐标并脱组。复制和副本共用选区快照，粘贴和副本共用身份、内部引用映射、选中、聚焦请求和单条历史写入。副本不借用或覆盖内部／系统剪贴板。节点内容和已有结果沿用原克隆规则，不启动生成；模板核对限制及验证见[画布节点右键菜单](canvas.md#节点右键菜单)。


## 图片视频阶段尺寸与落点

空图片／视频和对应 Job 占位按 460×360 估算；图片／视频文件上传占位按下述本地素材比例预布局，未知比例仍用 460×360。音频自 2026-12-14 起，无论空态、占位或有结果，都由 `nodeSizes.ts` 按 460×220 估算及显示。正式图片／视频结果按[等面积规则](canvas.md#图片和视频等面积展示)估算当前选中素材的宽高，并由 DOM 自然比例排版；上传完成保留占位最新位置，不重新执行整批布局或新增聚焦。当前阶段的宽高变化沿用既有测量、连接定位和分组边界规则，不覆盖协议 size。其他阶段行为见[阶段尺寸](canvas.md#图片视频阶段尺寸2026-11-27)，音频验证及接口核对范围见[音频统一尺寸](canvas.md#音频统一尺寸波形底板与播放进度2026-12-14)。

### 上传占位按素材比例预布局（2026-12-14）

`importCanvasMediaFiles` 复用公共上传预检返回的 `PreparedMediaFile.width`／`height`。`onPrepared` 在申请上传前，先为整批图片／视频创建带本地比例的占位，再调用 `layoutCanvasBatch`；不重复解码，也不等待上传结果再调整占位布局。仅当宽高都为有限正数时采用比例；缺失、无效、解析失败或超时均用默认 460×360，不新增阻断上传条件。音频保持默认占位。

本地元数据本身不再额外过滤数值：宽高均非空就保留临时尺寸，0 时长也保留并显示 `0.0s`。上述有限正数检查只服务于外框比例计算，零尺寸仍可显示在标题、发送给上传接口；默认外框不覆盖元数据。规则与本轮验证见[本地元数据零值与缺失值](../engineering/media-upload.md#本地元数据零值与缺失值2026-12-14)。

图片和视频占位按本地宽高套用正式结果的[等面积公式](canvas.md#图片和视频等面积展示)，内容以 460×460 为基准，长边最多 720，标题高 28，外壳保留四周各 1px 边框，不留内间距。16:9、9:16、1:1 的外框分别约为 615.33×375、347×643.33、462×490。布局估算和 `TaskNode` 共用 `nodeSizes.ts` 的 `getNodeRenderMetrics`。失败时保留占位，成功后不再使用本地尺寸。空节点和未知尺寸的上传占位仍为 460×360。

批次仍遵循用户文件顺序、普通上传及左侧参考均为双列、间距 80；每行按该行最高占位计算下一行位置。首张参考靠近目标，第二张向左展开，窗口宽度不影响列数。成功后用服务端返回节点整体替换占位，保留占位最新位置、父组与选中态，并移除本地比例。若服务端素材比例不同，正式节点按服务端结果展示，但不重排整批。

| 数据边界 | 字段、类型与约束 |
| --- | --- |
| 浏览器临时上传占位 | `data.__canvasUploadMediaSize?: { width: number; height: number }`，单位为本地媒体像素；仅图片／视频占位且宽高均非 null/undefined 时写入，保留 0，缺失默认不写；只在 `data.__canvasUploadPlaceholder === true` 时读取 |
| 上传占位标题时长 | `data.__canvasUploadDurationSeconds?: number`，单位秒；音视频原始时长非 null/undefined 时换算并四舍五入，缺失默认不写，原始 0 及亚秒舍入的 0 均保留；只在显式上传占位标题读取 |
| 上传接口 | 沿用[公共上传字段](../engineering/media-upload.md)，`width`／`height` 为可空整数，未知值传 `null`；无新增接口字段 |
| 正式节点与持久化 | 不写入 `content`、素材结果、`graphNode` 或 `persistedSize`；占位及关联边沿用既有保存过滤，本地比例不进入保存请求，成功替换和历史快照更新后丢弃 |

上传占位右上角复用上述本地宽高与秒时长，按“宽高 · 时长”显示，例如 `320 × 180 · 13.0s`；音频只显示秒时长。缺少一项时省略该项与分隔点，全部未知时留空。排队、上传、等待回执和失败均保留已有临时信息；删除占位时随之清理。成功后整体替换为正式节点，正式结果缺少字段也不回退临时值。仅增加标题展示，不额外解析媒体、不延长等待或阻断上传、不更改占位尺寸及批量布局。换算与验证见[上传占位标题元数据](../engineering/media-upload.md#上传占位标题元数据2026-12-14)。

本次模板 GET 返回 HTTP 401（Token 无效），未取得当前在线响应。核对依据为 `src/api/canvasConfig.ts`、已有 `fixtures/node-templates.http.json` 与[三接口字段对照](canvas-image-node-interface-comparison.md)。此次只增加浏览器临时展示数据，不改变服务端节点字段、身份、状态或素材结果，不以本地宽高补齐上传结果节点。实现复用现有节点渲染，无 TSX 修改或新增界面职责。

验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodeSizes.test.ts src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/canvasPlacement.test.ts src/page/canvaspage/graphDocument.test.ts src/lib/assets/mediaUpload.test.ts --reporter=dot`，5 文件、167 项通过。覆盖图片／视频不同比例、缺失及无效尺寸、音频与生成节点不受影响、混合批次行高、失败保留比例、原位替换、撤销重做和保存过滤。

`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；本轮 10 个源码／测试／文档文件 UTF-8、277 个本地文档链接、新增锚点及 `git diff --check` 检查通过。已核对新增与修改函数的中文注释。此次占位调整未重复生产构建；公共上传元数据的此前构建记录见[媒体上传验证](../engineering/media-upload.md#可选元数据与视频解析2026-12-14)。

以下为等宽旧版的测试数据。真实浏览器验证：PowerShell 设置 `$env:UPLOAD_PLACEHOLDER_BROWSER_CHECK='1'` 后运行 `node node_modules/vitest/vitest.mjs run scripts/upload-placeholder.browser.test.ts --reporter=dot`，1 项通过，结束后 `Remove-Item Env:UPLOAD_PLACEHOLDER_BROWSER_CHECK`。本机无头 Edge 挂载实际 `TaskNode`、React Flow 与 Store，使用真实 1600×900、900×1600、800×800 PNG 和一个解码失败文件；首个申请等待期间四个外框分别为 460×291.125、460×838、460×488、460×360，第二行以首行最高节点加 80 排列。申请中前三项宽高与图片一致，失败读取项传 null；四项均完成模拟上传并原位替换，本地比例未进入保存图，无页面异常。截图和请求记录位于 `artifacts/upload-placeholder/pending.png`、`verification.json`。仅业务接口及存储回执使用隔离测试数据，未进行真实后端上传；测试文件沿用 Git 忽略规则保留在工作区。
