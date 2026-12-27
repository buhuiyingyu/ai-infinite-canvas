# 图片、视频、音频节点字段逐项对照

## 下划线协议迁移（2026-12-03）

上传申请与回执采用 snake_case，画布上传读取 result_data.nodes；外层 status=1 表示服务端完成，前端仍沿用结果／地址与 fail_reason 判断，不新增 status 门槛，节点 status 可为空对象。节点自身 http_url/thumbnail_url/file_format 与外层字段分开。2026-12-14 两阶段回执共用 duration_milliseconds/duration_seconds/resolution/fps，旧 duration 已从上传响应 DTO 和读取逻辑移除；最新图片节点也返回双时长 null 和实际 resolution，不从外层补进节点，不据此补造视频／音频样例未返回的字段。以下早期表格作为历史样例保留，当前字段与验证见[上传响应双时长](../engineering/media-upload.md#上传响应双时长2026-12-14)。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

本文只对比用户提供的 `node-templates.txt` 中图片、视频、音频空白节点，与 `image.txt`、`video.txt`、`audio.txt` 中相同类型的上传节点字段。仅依据这四份文件，未重新请求接口。

## 比较口径

- 每种媒体分别比较 `data.templates.<kind>.nodes[0]` 与 `data.items[0].resultData.nodes[0]`。表中的路径相对这个节点；`[]` 表示数组项。
- 同一字段两侧都存在时，`null`、`""`、`[]`、`{}` 视为可相容的空值；一侧为空、另一侧有值时，不据此报告类型或取值冲突。`false` 和 `0` 是明确值，不当成空值。
- 字段缺失与字段存在但为空仍分开列出。数组模板中的单个占位项只展示项结构；上传空数组没有实际项，不能证明项字段已返回。
- 字符串超过 45 个字符时仅缩写展示；值和大小写以原始四份文件为准。表中“仅模板有”指这次上传样例未返回，不等于服务端协议永远禁止该字段。

## 核心差异

1. 三类上传节点的 `source` 都是 `upload`，相应空白模板均为 `generate`；`kind`、`nodeType`、`version` 则分别保持同类、`task`、`0`。
2. 上传节点的 `status` 与 `inputs` 均为 `{}`，模板中的 `status.state/jobId/error` 和各类生成输入子字段在上传样例中均未出现。
3. 三类上传节点顶层均多出 `isAssetRegistered: false`；模板仅在 `content.results[]` 内有这个字段。顶层和结果内字段须分别看待。
4. 模板的 `connections.incoming/outgoing` 各有一个结构占位项，上传节点均为 `[]`；两边数组字段本身存在，上传样例没有实际连线项可供核对。
5. 图片、视频模板的结果 `parameters` 未在相应上传结果中出现；图片的结果 `resolution`、视频的结果 `thumbnailUrl` 也仅见于模板。图片上传结果额外带 `aspectRatio: null`，它与模板 `aspectRatio: ""` 按空值规则一致。

## 节点字段全量对照

每张表包含该类模板或上传节点中出现的所有字段路径；父级对象和数组也单独列出。

🟨 黄色高亮表示该行有字段缺失；`null`、`""`、`[]`、`{}` 等空值不算缺失。

### 图片（`image`）

字段路径共 64 条：双方均有 34 条、仅模板 29 条、仅上传 1 条。这里的路径计数包含对象、数组及占位项路径。

| 字段路径 | 空白模板 | 上传节点 | 对照结果 |
| --- | --- | --- | --- |
| `connections` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `connections.incoming` | 数组（1 项） | `[]` | 数组类型一致；一侧无样本项，无法核对项字段 |
| <mark>🟨 <code>connections.incoming[]</code></mark> | <mark>对象（3 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `connections.outgoing` | 数组（1 项） | `[]` | 数组类型一致；一侧无样本项，无法核对项字段 |
| <mark>🟨 <code>connections.outgoing[]</code></mark> | <mark>对象（3 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].order</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].role</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].order</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].role</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `content` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `content.results` | 数组（1 项） | 数组（1 项） | 数组类型一致；逐项字段见下方 |
| `content.results[]` | 对象（14 字段） | 对象（12 字段） | 该字段存在；子字段集合不同 |
| `content.selectedResultId` | `""` | `image-result-up-9f7739c6-01b2-…2038083af0f6`（字符串） | 一致（空值按约定忽略） |
| `content.results[].aspectRatio` | `""` | `null` | 一致（空值按约定忽略） |
| `content.results[].assetId` | `""` | `f54e7614-f64d-4bc4-be16-9fe89263a951`（字符串） | 一致（空值按约定忽略） |
| `content.results[].fileFormat` | `""` | `png`（字符串） | 一致（空值按约定忽略） |
| `content.results[].height` | `null` | `0`（数字） | 一致（空值按约定忽略） |
| `content.results[].httpUrl` | `""` | `https://storage.googleapis.com…52943805.png`（字符串） | 一致（空值按约定忽略） |
| `content.results[].id` | `""` | `image-result-up-9f7739c6-01b2-…2038083af0f6`（字符串） | 一致（空值按约定忽略） |
| `content.results[].isAssetRegistered` | `false` | `false` | 一致 |
| `content.results[].mediaType` | `image`（字符串） | `image`（字符串） | 一致 |
| `content.results[].name` | `""` | `722c8b6b8b9541e389c6cc2cf637f0…52943805.png`（字符串） | 一致（空值按约定忽略） |
| <mark>🟨 <code>content.results[].parameters</code></mark> | <mark>对象（2 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>content.results[].resolution</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `content.results[].thumbnailUrl` | `""` | `https://storage.googleapis.com…_preview.png`（字符串） | 一致（空值按约定忽略） |
| `content.results[].url` | `""` | `gs://image-studio-output-stard…52943805.png`（字符串） | 一致（空值按约定忽略） |
| `content.results[].width` | `null` | `0`（数字） | 一致（空值按约定忽略） |
| <mark>🟨 <code>content.results[].parameters.aspectRatio</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>content.results[].parameters.resolution</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `groupId` | `null` | `null` | 一致 |
| `id` | `""` | `image-upload-c874af13-64f1-43e…e609e856bf44`（字符串） | 一致（空值按约定忽略） |
| `inputs` | 对象（5 字段） | `{}` | 该字段存在；子字段集合不同 |
| <mark>🟨 <code>inputs.mediaInputs</code></mark> | <mark>数组（1 项）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[]</code></mark> | <mark>对象（4 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model</code></mark> | <mark>对象（2 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters</code></mark> | <mark>对象（2 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.prompt</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.skills</code></mark> | <mark><code>[]</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].name</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].range</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].type</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model.id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model.version</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters.aspectRatio</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters.resolution</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>isAssetRegistered</code></mark> | <mark>—（缺失）</mark> | <mark><code>false</code></mark> | <mark>仅上传节点有此字段</mark> |
| `kind` | `image`（字符串） | `image`（字符串） | 一致 |
| `name` | `""` | `722c8b6b8b9541e389c6cc2cf637f0…52943805.png`（字符串） | 一致（空值按约定忽略） |
| `nodeType` | `task`（字符串） | `task`（字符串） | 一致 |
| `position` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `position.x` | `null` | `40`（数字） | 一致（空值按约定忽略） |
| `position.y` | `null` | `320`（数字） | 一致（空值按约定忽略） |
| `size` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `size.height` | `null` | `208`（数字） | 一致（空值按约定忽略） |
| `size.width` | `null` | `320`（数字） | 一致（空值按约定忽略） |
| `source` | `generate`（字符串） | `upload`（字符串） | 值不同 |
| `status` | 对象（3 字段） | `{}` | 该字段存在；子字段集合不同 |
| <mark>🟨 <code>status.error</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>status.jobId</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>status.state</code></mark> | <mark><code>idle</code>（字符串）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `version` | `0`（数字） | `0`（数字） | 一致 |

### 视频（`video`）

字段路径共 67 条：双方均有 32 条、仅模板 34 条、仅上传 1 条。这里的路径计数包含对象、数组及占位项路径。

| 字段路径 | 空白模板 | 上传节点 | 对照结果 |
| --- | --- | --- | --- |
| `connections` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `connections.incoming` | 数组（1 项） | `[]` | 数组类型一致；一侧无样本项，无法核对项字段 |
| <mark>🟨 <code>connections.incoming[]</code></mark> | <mark>对象（3 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `connections.outgoing` | 数组（1 项） | `[]` | 数组类型一致；一侧无样本项，无法核对项字段 |
| <mark>🟨 <code>connections.outgoing[]</code></mark> | <mark>对象（3 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].order</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].role</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].order</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].role</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `content` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `content.results` | 数组（1 项） | 数组（1 项） | 数组类型一致；逐项字段见下方 |
| `content.results[]` | 对象（12 字段） | 对象（10 字段） | 该字段存在；子字段集合不同 |
| `content.selectedResultId` | `""` | `video-result-up-2898ea99-dffc-…90bbcd1795b1`（字符串） | 一致（空值按约定忽略） |
| `content.results[].assetId` | `""` | `27222988-4f62-4f4a-8ea1-e5f728e1abb2`（字符串） | 一致（空值按约定忽略） |
| `content.results[].fileFormat` | `""` | `mp4`（字符串） | 一致（空值按约定忽略） |
| `content.results[].height` | `null` | `0`（数字） | 一致（空值按约定忽略） |
| `content.results[].httpUrl` | `""` | `https://storage.googleapis.com…humbnail.png`（字符串） | 一致（空值按约定忽略） |
| `content.results[].id` | `""` | `video-result-up-2898ea99-dffc-…90bbcd1795b1`（字符串） | 一致（空值按约定忽略） |
| `content.results[].isAssetRegistered` | `false` | `false` | 一致 |
| `content.results[].mediaType` | `video`（字符串） | `video`（字符串） | 一致 |
| `content.results[].name` | `""` | `1111111111 (1).mp4`（字符串） | 一致（空值按约定忽略） |
| <mark>🟨 <code>content.results[].parameters</code></mark> | <mark>对象（4 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>content.results[].thumbnailUrl</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `content.results[].url` | `""` | `gs://image-studio-output-stard…1111_(1).mp4`（字符串） | 一致（空值按约定忽略） |
| `content.results[].width` | `null` | `0`（数字） | 一致（空值按约定忽略） |
| <mark>🟨 <code>content.results[].parameters.aspectRatio</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>content.results[].parameters.durationSeconds</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>content.results[].parameters.enableAudio</code></mark> | <mark><code>false</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>content.results[].parameters.resolution</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `groupId` | `null` | `null` | 一致 |
| `id` | `""` | `video-upload-e7103018-4317-43c…820c46f2efba`（字符串） | 一致（空值按约定忽略） |
| `inputs` | 对象（6 字段） | `{}` | 该字段存在；子字段集合不同 |
| <mark>🟨 <code>inputs.capability</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs</code></mark> | <mark>数组（1 项）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[]</code></mark> | <mark>对象（4 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model</code></mark> | <mark>对象（2 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters</code></mark> | <mark>对象（4 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.prompt</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.skills</code></mark> | <mark><code>[]</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].name</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].range</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].type</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model.id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model.version</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters.aspectRatio</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters.durationSeconds</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters.enableAudio</code></mark> | <mark><code>false</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters.resolution</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>isAssetRegistered</code></mark> | <mark>—（缺失）</mark> | <mark><code>false</code></mark> | <mark>仅上传节点有此字段</mark> |
| `kind` | `video`（字符串） | `video`（字符串） | 一致 |
| `name` | `""` | `1111111111 (1).mp4`（字符串） | 一致（空值按约定忽略） |
| `nodeType` | `task`（字符串） | `task`（字符串） | 一致 |
| `position` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `position.x` | `null` | `760`（数字） | 一致（空值按约定忽略） |
| `position.y` | `null` | `120`（数字） | 一致（空值按约定忽略） |
| `size` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `size.height` | `null` | `240`（数字） | 一致（空值按约定忽略） |
| `size.width` | `null` | `320`（数字） | 一致（空值按约定忽略） |
| `source` | `generate`（字符串） | `upload`（字符串） | 值不同 |
| `status` | 对象（3 字段） | `{}` | 该字段存在；子字段集合不同 |
| <mark>🟨 <code>status.error</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>status.jobId</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>status.state</code></mark> | <mark><code>idle</code>（字符串）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `version` | `0`（数字） | `0`（数字） | 一致 |

### 音频（`audio`）

字段路径共 54 条：双方均有 30 条、仅模板 23 条、仅上传 1 条。这里的路径计数包含对象、数组及占位项路径。

| 字段路径 | 空白模板 | 上传节点 | 对照结果 |
| --- | --- | --- | --- |
| `connections` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `connections.incoming` | 数组（1 项） | `[]` | 数组类型一致；一侧无样本项，无法核对项字段 |
| <mark>🟨 <code>connections.incoming[]</code></mark> | <mark>对象（3 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `connections.outgoing` | 数组（1 项） | `[]` | 数组类型一致；一侧无样本项，无法核对项字段 |
| <mark>🟨 <code>connections.outgoing[]</code></mark> | <mark>对象（3 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].order</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.incoming[].role</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].order</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>connections.outgoing[].role</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `content` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `content.results` | 数组（1 项） | 数组（1 项） | 数组类型一致；逐项字段见下方 |
| `content.results[]` | 对象（8 字段） | 对象（8 字段） | 字段与子字段集合一致 |
| `content.selectedResultId` | `""` | `audio-result-up-e6165aea-cfcf-…a1a34d2cd883`（字符串） | 一致（空值按约定忽略） |
| `content.results[].assetId` | `""` | `68bdf351-114b-4d77-9417-8d556aae77a9`（字符串） | 一致（空值按约定忽略） |
| `content.results[].fileFormat` | `""` | `mp3`（字符串） | 一致（空值按约定忽略） |
| `content.results[].httpUrl` | `""` | `https://storage.googleapis.com…t_1_-_副本.mp3`（字符串） | 一致（空值按约定忽略） |
| `content.results[].id` | `""` | `audio-result-up-e6165aea-cfcf-…a1a34d2cd883`（字符串） | 一致（空值按约定忽略） |
| `content.results[].isAssetRegistered` | `false` | `false` | 一致 |
| `content.results[].mediaType` | `audio`（字符串） | `audio`（字符串） | 一致 |
| `content.results[].name` | `""` | `Test 1 Part 1 - 副本.mp3`（字符串） | 一致（空值按约定忽略） |
| `content.results[].url` | `""` | `gs://image-studio-output-stard…t_1_-_副本.mp3`（字符串） | 一致（空值按约定忽略） |
| `groupId` | `null` | `null` | 一致 |
| `id` | `""` | `audio-upload-f6243e7b-921d-443…668efaa187d0`（字符串） | 一致（空值按约定忽略） |
| `inputs` | 对象（5 字段） | `{}` | 该字段存在；子字段集合不同 |
| <mark>🟨 <code>inputs.mediaInputs</code></mark> | <mark>数组（1 项）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[]</code></mark> | <mark>对象（4 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model</code></mark> | <mark>对象（2 字段）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.parameters</code></mark> | <mark><code>{}</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.prompt</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.skills</code></mark> | <mark><code>[]</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].name</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].range</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.mediaInputs[].type</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model.id</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>inputs.model.version</code></mark> | <mark><code>""</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>isAssetRegistered</code></mark> | <mark>—（缺失）</mark> | <mark><code>false</code></mark> | <mark>仅上传节点有此字段</mark> |
| `kind` | `audio`（字符串） | `audio`（字符串） | 一致 |
| `name` | `""` | `Test 1 Part 1 - 副本.mp3`（字符串） | 一致（空值按约定忽略） |
| `nodeType` | `task`（字符串） | `task`（字符串） | 一致 |
| `position` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `position.x` | `null` | `760`（数字） | 一致（空值按约定忽略） |
| `position.y` | `null` | `120`（数字） | 一致（空值按约定忽略） |
| `size` | 对象（2 字段） | 对象（2 字段） | 字段与子字段集合一致 |
| `size.height` | `null` | `120`（数字） | 一致（空值按约定忽略） |
| `size.width` | `null` | `320`（数字） | 一致（空值按约定忽略） |
| `source` | `generate`（字符串） | `upload`（字符串） | 值不同 |
| `status` | 对象（3 字段） | `{}` | 该字段存在；子字段集合不同 |
| <mark>🟨 <code>status.error</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>status.jobId</code></mark> | <mark><code>null</code></mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| <mark>🟨 <code>status.state</code></mark> | <mark><code>idle</code>（字符串）</mark> | <mark>—（缺失）</mark> | <mark>仅模板有此字段；上传样例未返回</mark> |
| `version` | `0`（数字） | `0`（数字） | 一致 |

## 三类上传节点的结果字段差异

- 图片结果有 `thumbnailUrl` 和 `aspectRatio`，视频结果两者都没有；音频结果也没有。图片的 `aspectRatio` 在本例为 `null`。
- 图片、视频结果都有 `width`、`height`（本例均为数字 `0`），音频结果没有这两个字段。三类节点的画布外框 `size.width/height` 均为数字，与结果中的媒体尺寸不是同一字段。
- 三类上传节点的结果均有 `httpUrl`、`url`、`fileFormat`；各自保留样例中的实际值。

## 核对范围与使用提醒

本报告只证明这四份用户提供的样例中指定节点之间的字段关系，不比较响应外层、其他类型模板、运行态或持久化数据。模板是空白生成节点，上传节点是素材节点；涉及画布代码时，仍须按 [画布配置接口说明](canvas-config.md#画布节点结构核对依据) 核对当前接口响应。
