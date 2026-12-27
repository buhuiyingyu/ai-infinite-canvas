# 节点能力接口配置

节点展示读取 `GET /imagestudio/imgapi/v1/canvas/config`，模型参数读取 `GET /imagestudio/imgapi/v1/canvas/config/models`，写入节点时使用 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 对应类型的字段。

| 接口字段 | 条件与用途 |
| --- | --- |
| `node_types[].id`、`slots.toolbar`、`slots.try` | 根据节点类型及服务端槽位顺序查找动作。Entity 使用自己的节点类型 `entity`。 |
| `actions[].id`、`scope`、`label`、`icon`、`activeLabel` | 按 ID 和作用域绑定执行模块。可选图标或激活文案缺失时省略。槽位的空标签指定纯图标模式，无障碍名称取该动作的 `label`。 |
| `model.capabilities[id].params[]` | 读取 `key`、`options`、`default` 和可选的 `fixed`。手动创建或自动能力切换使用服务端固定值或默认值。 |
| `inputs.model.id`、`inputs.capability`、`inputs.parameters` | 模型选择写入模板支持的输入字段。自动能力只采用当前 `config.capabilities` 已发布给该类型的 ID。 |

例如模型目录参数 `{"key":"enable_audio","options":[false,true],"default":false}` 对应节点 `{"inputs":{"parameters":{"enable_audio":false}}}`。`aspect_ratio`、`duration_seconds`、`resolution` 和其他目录参数也直接使用原 key。参数值和既有 fixed/default 规则不变，缺失选择仍按原规则省略，不新增别名、回退或值转换。

模型 `meta` 的 `parameters/actions/permissions`、`visibleWhen/disabledWhen` 和独立参数控件已移除。执行器与工具栏共用配置和结果读取规则。完整字段和交互见[画布配置](features/canvas-config.md)、[节点按钮](features/node-actions.md)及[素材流转](features/canvas-resource-flow.md)。

## 已删除的生成参数

生成质量、提示词强度、智能增强提示词、随机种子、运动强度、镜头运动、生成环境音、排除内容已从图片/视频模型示例、节点控件、默认值、状态、写入及专用请求字段中删除。视频目录解析和工具栏不再定义声音绑定；质量菜单及其 props 已删除。没有可见模型参数时，模型选择组件不输出参数项。

本功能直接使用当前模型配置与节点字段，不维护这些参数的旧字段表、别名、迁移、清理、schema 屏蔽、请求过滤或专用兼容测试。通用能力参数、schema 表单及 extras 仍按既有通用协议处理；模型配置应与当前功能保持一致。图片提示词只使用当前普通文本字段，旧结构化提示词转换器已删除，规则见 [画布说明](features/canvas.md#普通文本提示词)。
