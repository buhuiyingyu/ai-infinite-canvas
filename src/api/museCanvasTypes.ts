// 画布聊天公开类型统一由三卡协议推导。
import type { MuseHistoryPage } from './museChatProtocol'
export type { MuseRef as MuseCanvasRef, MuseHistoryPage as MuseCanvasHistoryPage, MuseStreamEvent as MuseCanvasStreamEvent } from './museChatProtocol'
export type MuseCanvasActiveRun = NonNullable<MuseHistoryPage['activeRun']>
