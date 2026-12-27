// 验证目录参数默认值直接进入选择状态并保留接口原始类型。
import { describe, expect, it } from 'vitest'
import { getCanvasParameterDefaults } from './canvasModelCatalog'

describe('画布模型目录默认参数', () => {
  it('保留接口值类型，直接采用服务端默认值', () => {
    const capability = {
      name: '文生视频', materials: {}, params: [
        { key: 'resolution', name: "分辨率", options: [{ name: '720p', value: '720p' }, { name: '1080p', value: '1080p' }], default: '720p' },
        { key: 'duration_seconds', name: "时长", options: [{ name: 4, value: 4 }, { name: 5, value: 5 }], default: 5 },
        { key: 'enable_audio', name: "生成音频", options: [{ name: true, value: true }, { name: false, value: false }], default: true },
        { key: 'fixed_empty', name: "fixed_empty", options: [], default: '', fixed: '' },
        { key: 'outdated', name: "outdated", options: [{ name: 'a', value: 'a' }], default: 'b' },
      ],
    }
    expect(getCanvasParameterDefaults(capability)).toEqual({ resolution: '720p', duration_seconds: 5, enable_audio: true, fixed_empty: '', outdated: 'b' })
  })

})
