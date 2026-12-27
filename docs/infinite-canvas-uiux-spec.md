# Aideaon 无限画布视觉规范

版本：1.1
状态：视觉改版规范
适用范围：当前 `/studio` 页面及其已有组件
视觉方向：**Precision Canvas / 精密创作工作台**

本文记录视觉设计目标，不代表所有条目均为当前已实现行为。界面只维护一套默认样式，颜色与原生控件采用浅色设计，不包含模式选择、切换、兼容或兜底逻辑；工具栏、MiniMap 和页面结构以源码及 [画布功能说明](features/canvas.md) 为准。运行验证与生产启动限制见 [最新核查记录](../.cursor/docs/project-audit.md#2026-10-09-代码与说明文档复查)，不能将本规范当作功能验收结果。

## 1. 本期边界

本期只调整视觉表现，不改变产品结构和交互逻辑。

### 可以修改

- 主色、背景色、文字色、状态色
- 间距、内边距、元素间隔
- 圆角、边框、阴影、透明度
- 字号、字重、行高
- hover、active、focus、selected、disabled 等既有状态的视觉反馈
- 现有组件的默认视觉一致性
- 节点、连线、连接点、网格、MiniMap 和画布控制器的样式

### 不修改

- 不改变顶部工具栏、左侧导航、MiniMap、AI 入口的位置和结构
- 不新增或删除按钮、菜单、面板、快捷键和画布模式
- 不改变 hover、click、drag、zoom、pan、selection 等事件逻辑
- 不改变节点内容层级、节点尺寸和节点字段
- 不改变面板的打开、关闭和互斥规则
- 不改变保存、执行、连接、历史、Memory 等业务流程
- 不引入语义缩放、工具模式或新的响应式行为

## 2. 视觉目标

1. 保持现有布局不动，使画布比固定工具更突出。
2. 用统一的蓝色主色连接选中、聚焦、连线和主按钮状态。
3. 减少大面积纯黑、强阴影和玻璃效果，让层级主要由明度和边框建立。
4. 将现有间距收敛到 4px 基线，减少相近但不一致的数值。
5. 将圆角收敛为四档，避免按钮、卡片、面板各自使用随机圆角。
6. 仅维护一套语义颜色，统一各组件的视觉层级。

## 3. 视觉方向

关键词：**克制、精密、安静、清晰、专业**。

- 基础风格：Minimal utility UI。
- 主色：Aideaon Blue，采用可访问的蓝色梯度。
- 表面：中性灰蓝，不使用偏紫或偏棕的黑色。
- 层级：Canvas → Surface → Raised → Overlay 四级。
- 装饰：减少 blur、发光和渐变；媒体预览本身不受限制。
- 边界：默认依靠 1px 边框，只有浮层使用阴影。

## 4. Design Token

使用 Primitive → Semantic → Component 三层 Token。业务组件不得继续增加主题色硬编码。

### 4.1 主色

主色从当前 `#339CFF` 收敛为完整的 Aideaon Blue 色阶：

| Token | 色值 | 用途 |
|---|---|---|
| `--blue-50` | `#EFF6FF` | 浅色选中背景 |
| `--blue-100` | `#DBEAFE` | 浅色提示背景 |
| `--blue-300` | `#93C5FD` | 弱状态 |
| `--blue-400` | `#60A5FA` | 弱强调、Focus |
| `--blue-500` | `#3B82F6` | 连线、图标 |
| `--blue-600` | `#2563EB` | 浅色主按钮 |
| `--blue-700` | `#1D4ED8` | 浅色 hover / active |

主题语义：

| Token | 默认值 |
|---|---|
| `--primary` | `#2563EB` |
| `--primary-hover` | `#1D4ED8` |
| `--primary-foreground` | `#FFFFFF` |
| `--ring` | `#2563EB` |
| `--selection-fill` | `rgba(37,99,235,.10)` |

规则：

- 蓝色仅用于主按钮、选中、Focus、活动连线和信息状态。
- 普通图标、普通按钮和普通边框保持中性，不全部染蓝。
- 同一局部区域最多出现一个实心蓝色主操作。

### 4.2 中性色

| 语义 | 默认值 |
|---|---|
| 页面背景 | `#F4F6F8` |
| 画布背景 | `#F7F8FA` |
| Surface | `#FFFFFF` |
| Surface subtle | `#F2F4F7` |
| Surface raised | `#FFFFFF` |
| 主文字 | `#172033` |
| 次文字 | `#596579` |
| 弱文字 | `#7A8699` |
| 默认边框 | `#DDE3EA` |
| 强边框 | `#C8D0DA` |

不得使用纯黑 `#000000` 作为大面积画布或面板背景。

### 4.3 状态色

| 状态 | 默认值 | 使用规则 |
|---|---|---|
| Success | `#15803D` | 图标、文字、小面积背景 |
| Warning | `#B45309` | 图标、文字、小面积背景 |
| Error | `#DC2626` | 错误边框、图标、文字 |
| Info | `#2563EB` | 信息提示与运行状态 |

状态不能只用颜色表达，保留当前图标或状态文案。

## 5. 间距系统

以 4px 为基础单位：

| Token | 数值 | 用途 |
|---|---:|---|
| `--space-1` | 4px | 图标与短标签、紧凑分隔 |
| `--space-2` | 8px | 按钮内部、同组控件 |
| `--space-3` | 12px | 节点小区块、工具组 |
| `--space-4` | 16px | 卡片和面板默认 padding |
| `--space-5` | 20px | 面板区块间距 |
| `--space-6` | 24px | 大区块分隔 |
| `--space-8` | 32px | 页面级留白 |

### 5.1 当前组件建议

| 组件 | 建议值 |
|---|---|
| 顶部工具栏外边距 | 保持现有位置，边缘间距统一为 12px |
| 顶部工具栏内部 padding | 6px |
| 顶部工具组 gap | 4px |
| 工具组之间 gap | 8px；有 Separator 时使用 12px |
| 左侧导航内部 padding | 8px 6px |
| 左侧导航按钮 gap | 6px |
| 面板 padding | 16px |
| 面板 Section gap | 20px |
| 节点 Header padding | 10px 12px |
| 节点正文 padding | 12px |
| 节点 Footer padding | 8px 12px |
| 表单 label 到输入框 | 6px |
| 表单项之间 | 16px |
| Dialog 内容 padding | 20px |

禁止出现 7px、9px、11px、15px、18px 等无明确原因的间距。已有特殊媒体比例和画布坐标不在此限制内。

## 6. 圆角系统

| Token | 数值 | 使用范围 |
|---|---:|---|
| `--radius-sm` | 6px | Badge、紧凑控件、节点内部小块 |
| `--radius-md` | 8px | Button、Input、Select、Tooltip |
| `--radius-lg` | 12px | 节点、Popover、Dropdown、普通面板 |
| `--radius-xl` | 16px | 顶部工具栏、左侧导航壳、Dialog |
| `--radius-full` | 999px | Avatar、状态点、真正的 pill |

规则：

- 普通矩形按钮统一 8px，不再使用 6px、10px 混用。
- 节点统一 12px；节点内部媒体跟随节点裁切。
- 顶部工具栏和左侧导航统一 16px，不使用 24px 大圆角。
- Badge、Avatar 以外的组件不使用 `999px`。
- 嵌套容器的内圆角比外层小 4px。

## 7. 边框与阴影

### 7.1 边框

| 类型 | 默认值 |
|---|---|
| Subtle | `1px solid #DDE3EA` |
| Strong | `1px solid #C8D0DA` |
| Selected | `2px solid #2563EB` |
| Focus ring | 2px ring + 2px offset |

选中边框应使用 inset 或 outline，不能改变组件尺寸。

### 7.2 阴影

| 层级 | 默认值 |
|---|---|
| Canvas content | `none` |
| Toolbar / node | `0 4px 14px rgba(15,23,42,.08)` |
| Popover / menu | `0 10px 28px rgba(15,23,42,.14)` |
| Dialog | `0 24px 64px rgba(15,23,42,.20)` |

规则：

- 默认节点阴影从当前强阴影降低一个层级。
- hover 只改变边框和表面色，不执行 `translateY`，避免画布工具抖动。
- 选中态不使用大面积蓝色发光。
- backdrop blur 仅保留在顶部栏、左侧导航、Popover 和 Dialog；建议 8px。
- 同一组件不可同时使用强边框、强阴影和发光。

## 8. 字体规范

英文和数字使用 Geist，中文使用 Noto Sans SC；复用全局 `--font-sans`，不在画布内单独声明或加载字体。两个可变字体包随站点部署，加载方式、备用字体及代码块例外见[全局字体说明](less-styles.md#全局字体)。

| 角色 | 字号 / 行高 | 字重 |
|---|---:|---:|
| 面板标题 | 16 / 24 | 600 |
| 节点标题 | 14 / 20 | 600 |
| 正文 | 13 / 20 | 400 |
| 按钮 / Label | 12 / 16 | 500–600 |
| Caption / Metadata | 11 / 16 | 500 |

规则：

- 不使用低于 11px 的可读文本。
- 节点内仅标题和关键数值使用 600，正文不加粗。
- 缩放百分比、时长和数量启用 tabular numbers。
- 次级文字必须达到可读对比度，不能依赖极低 opacity。

## 9. 画布视觉

保持当前网格、平移和缩放逻辑，只调整样式。

### 9.1 背景与网格

- 画布背景：`#F7F8FA`。
- 默认网格仍为 16px 点阵。
- 点阵直径 1px；使用 `rgba(23,32,51,.10)`。
- 当前鼠标 spotlight 网格效果保留，但最大透明度不超过普通网格的 1.8 倍。
- 不增加装饰性大渐变或纹理。

### 9.2 选择框

| 属性 | 默认值 |
|---|---|
| Fill | `rgba(37,99,235,.10)` |
| Border | `1px solid #2563EB` |
| Shadow | none |

### 9.3 控制器与 MiniMap

- 保持当前位置、尺寸和按钮顺序。
- 与顶部、左侧导航统一使用 Surface raised、12px 圆角和同档阴影。
- 控制器按钮 hover 使用中性表面色，active/selected 才使用主色。
- MiniMap 外框使用 subtle border；遮罩透明度 8%。
- MiniMap 节点色统一为中性色；当前选中节点使用 primary。

## 10. 顶部工具栏

保持现有内容、顺序和点击逻辑。

- 整体圆角为 `--radius-xl`。
- 背景：`rgba(255,255,255,.94)`。
- blur：8px；边框使用 subtle；阴影使用 Toolbar 层级。
- 内部按钮统一 32px 高、8px 圆角。
- 图标按钮统一 32×32px，图标 16px。
- 文本按钮水平 padding 10px。
- 同组 gap 4px，组间视觉间隔 8px。
- 当前普通按钮的多重描边和渐变全部移除。
- Save 继续保留当前业务状态，但 filled 样式使用 primary；普通工具使用 ghost。
- `Unsaved` 使用 warning 文本和 6px 状态点，不使用高饱和整块背景。

## 11. 左侧浮动导航

保持入口数量、位置、hover/click 行为和面板逻辑。

- 外壳宽度保持 56px。
- 外壳圆角由 24px 收敛为 16px。
- padding 统一为 `8px 6px`，按钮间距 6px。
- 普通按钮视觉尺寸保持当前值，命中区不做逻辑调整。
- 去除 hover 的 `translateY(-1px)`，只改变背景、边框和颜色。
- hover：中性 Surface subtle。
- active：主色 12% 背景 + 主色图标 + 1px 主色 28% 边框。
- Add 按钮保持视觉主入口，但改为 primary filled，不再使用黑白主题反转。
- 分隔线宽 24px，颜色使用 border subtle。

## 12. 节点视觉

不改变节点 DOM、尺寸、内容、操作显示条件和拖拽逻辑。

### 12.1 节点外壳

| 属性 | 默认值 |
|---|---|
| Background | `#FFFFFF` |
| Border | `#DDE3EA` |
| Radius | 12px |
| Shadow | Node 层级 |
| Header | `#F8FAFC` |

- 节点标题区与正文之间使用 subtle separator。
- 节点内部次级容器使用 Surface subtle，不再为每层增加边框与阴影。
- 图片、视频预览保持内容本身色彩，周边 UI 使用中性色。

### 12.2 状态样式

| 状态 | 视觉 |
|---|---|
| Default | 1px subtle border |
| Hover | strong border，阴影不变 |
| Selected | 2px primary outline + 2px canvas-color offset |
| Focus-visible | 2px focus ring + 2px offset |
| Running | primary 状态图标/进度，不给整卡染蓝 |
| Success | success 图标和文字 |
| Warning | warning 图标和文字 |
| Error | error 图标、文字和局部边框 |
| Disabled | opacity 60%，文字仍保持可读 |

### 12.3 节点内部间距

- Header：`10px 12px`。
- 正文：12px。
- Footer：`8px 12px`。
- 标题与状态：8px。
- 表单项：16px。
- 行内操作：4px。
- 上下游引用卡片之间：8px。

## 13. 连线与连接点

保持当前连接类型、路径计算、交互宽度和显隐逻辑。

### 连线

| 状态 | 默认值 |
|---|---|
| Default | `rgba(89,101,121,.55)` |
| Hover | `#3B82F6` |
| Selected | `#2563EB` |
| Invalid | `#DC2626` |

- 默认线宽 1.5px，hover/selected 2px。
- 移除默认连线的发光效果。
- 箭头与线条使用同色。

### 连接点

- 视觉直径保持现有 12px。
- 默认：Surface + strong border。
- hover/connecting：primary 填充 + 2px canvas 色外环。
- 去除渐变和大阴影。

## 14. 面板、菜单和弹窗

保持当前尺寸、定位、内容和开关方式。

### Panel

- Surface raised 背景。
- 12px 圆角，subtle border，Popover 层级阴影。
- 默认 padding 16px，Section gap 20px。
- 嵌套区块用 Surface subtle + 8px 圆角，不使用新的投影。

### Dropdown / Popover

- 12px 圆角。
- 内容 padding 6px。
- Item 高度 32px，圆角 6px，水平 padding 8px。
- hover 使用 Surface subtle；selected 使用 primary 10% 背景。

### Dialog

- 16px 圆角。
- subtle border + Dialog 阴影。
- Overlay：`rgba(15,23,42,.30)`。
- Header、Body、Footer 使用 20px padding。

## 15. shadcn 组件视觉映射

不更换调用方式，只统一 variant 与 token。

| 组件 | 视觉规则 |
|---|---|
| `Button` | `default` 使用 primary；`secondary` 使用 Surface subtle；`ghost` 无默认背景 |
| `Input/Textarea` | 8px 圆角、Surface、subtle border、focus ring |
| `Select` | 与 Input 完全同高同圆角 |
| `Badge` | 6px 或 full 圆角，11px 字号，禁止大面积高饱和色 |
| `Tooltip` | 8px 圆角、12px 字号、Overlay 色，阴影轻量 |
| `DropdownMenu` | 12px 圆角、6px padding、32px item |
| `Popover` | 12px 圆角、16px padding |
| `Dialog` | 16px 圆角、20px padding |
| `Tabs` | 容器 8px 圆角，Tab 6px 圆角，active 使用 Surface + 轻边框 |
| `Progress` | 高 4px，轨道 muted，进度 primary |

## 16. 视觉状态与动效

不增加新动效，只统一已有状态过渡。

| 属性 | 时长 | 曲线 |
|---|---:|---|
| color / background / border | 120ms | ease-out |
| opacity | 120ms | ease-out |
| shadow | 160ms | ease-out |
| Popover / Tooltip 已有过渡 | 140ms | ease-out |

规则：

- 工具按钮 hover 不位移、不缩放。
- 不为节点 hover 添加位移。
- 不增加持续呼吸、闪烁或流光效果。
- 平移和拖拽期间继续关闭 blur 与重阴影，保持现有性能策略。
- `prefers-reduced-motion` 下移除非必要 transition。

## 17. CSS 落地结构

建议在现有样式中按以下顺序收敛，不需要改业务组件：

```css
/* 1. Primitive tokens */
:root { /* color scale, space, radius, shadow */ }

/* 2. Semantic tokens */
:root { /* background, surface, text, border, primary */ }

/* 3. Component tokens */
:root { /* node, toolbar, panel, edge, handle, minimap */ }

/* 4. Existing selectors consume tokens */
.app-header { /* no raw theme colors */ }
.floating-nav-card { /* no raw theme colors */ }
.tc-task-node { /* no raw theme colors */ }
```

优先修改：

1. `src/styles/tailwind.css`
2. `src/styles/base.less`
3. `src/styles/styles.less` 中顶部栏、FloatingNav、Canvas、Node、Panel 相关选择器
4. `src/components/ui` 中 shadcn 组件的公共 variant

## 18. 视觉验收标准

- [ ] 所有业务入口、按钮顺序和交互方式与改版前一致。
- [ ] 页面只有一套 Aideaon Blue 主色阶。
- [ ] 所有间距落在 4 / 8 / 12 / 16 / 20 / 24 / 32px 体系内，特殊媒体与画布坐标除外。
- [ ] 普通按钮 8px、节点/面板 12px、外壳/Dialog 16px，Avatar/Badge 才使用 full radius。
- [ ] 默认节点不使用强发光或重阴影。
- [ ] hover 不产生元素位移和布局抖动。
- [ ] 默认样式能区分 Canvas、Surface、Raised、Overlay 四级表面。
- [ ] 正文对比度不低于 4.5:1，边界与 Focus 不低于 3:1。
- [ ] 选中、Focus、运行、成功、警告和错误视觉可区分。
- [ ] CSS 中新增主题值全部通过 semantic token 使用。
- [ ] 平移、缩放和节点拖动性能不低于改版前。



当前落地以 [shadcn 与 Tailwind 样式约定](less-styles.md) 为准：同用途组件共用默认外观，本文的设计描述不要求保留独立圆角、边框或颜色体系。
