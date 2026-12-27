# UI 与主题

统一使用已有 shadcn/ui、Base UI base-nova 与 Tailwind 4。API 以 src/components/ui/ 当前源码为准，不套用其他底层库或旧封装的属性。

官方按钮、徽章、菜单、标签页、浮层和滚动区域在 `src/components/ui/`；业务按钮使用 `src/components/AppButton.tsx`，仅增加加载与选中态。普通布局使用原生 HTML 与 Tailwind；同用途组件使用默认外观，布局差异使用工具类。primitives.tsx 已删除，不新增通用样式转换层。

官方 Field 与 ToggleGroup 在 `src/components/ui/field.tsx`、`toggle-group.tsx`；项目字段组合在 `src/components/form-fields.tsx`，业务单选组在 `src/components/ChoiceGroup.tsx`。弹窗组合在 dialog-panel.tsx，提示组合在 hint.tsx。使用原生输入事件、onValueChange、onCheckedChange 和 open / onOpenChange；Slider 可接收单值或数组，单滑块调用方显式提供单项默认值。保留标签、焦点、加载、禁用、错误、取消及键盘行为。菜单标题放在对应分组内。

唯一主题入口为 src/styles/tailwind.css，必须在 main.tsx 中先于 App 导入。只维护浅色界面，使用 shadcn 语义 token；模板 `dark:` 类仅在显式 `.dark` 类下启用，不随系统深色偏好切换。不另建主题 Provider、变量别名或存储。业务 Less 经 Vite 编译为 CSS，在 components 层维护画布、媒体和富文本的几何及复杂状态；详见 [样式说明](../../docs/less-styles.md)。

PanelCard 复用 Card，InlinePanel 使用 muted 表面。SVG 网格、端口和连线读取 src/lib/canvas-colors.ts 的业务颜色。共用 Portal 浮层层级为 10000。

通知与确认弹窗继续使用 modals.tsx / notifications.tsx 和现有宿主，消息工具见 components/toast.tsx；不另建消息系统。新增图标优先使用当前 `tabler` 配置的 `@tabler/icons-react`。

components.json 的 utils 别名为 @/lib/utils，当前组件实际使用 cn 包；生成新组件时核查导入路径。文案、注释与文档使用中文，技术标识保留原文。兼容类型声明沿用原有用途，不以历史诊断替代当次类型检查。

验证入口见 [开发与验证](testing-validation.md)，实际范围见 [项目审计](project-audit.md)。
