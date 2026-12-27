// 将预估参数计算和请求放入同一个防抖窗口：正文等待一秒，其他触发等待 400ms，组合输入期间暂停。
import { useEffect, useRef, useState } from 'react'
import { estimateModelCredits } from '@/api/modelCredits'
import type { NodeCreditEstimateInput } from './creditEstimate'

type CalculateEstimate = () => NodeCreditEstimateInput
type EstimateResult = { status: 'idle' | 'success' | 'error'; total?: number; error?: string; reason?: string }
type EstimateState = EstimateResult & { calculate: CalculateEstimate; scope: string }
type EstimateInput = { prompt: string; isComposing: boolean }

// 调用方提供稳定回调和编辑状态；正文或组合输入结束后等待一秒，其他变化保持 400ms，并复用同作用域的已完成报价。
export function useNodeCreditEstimate(calculate: CalculateEstimate | null, scope: string, { prompt, isComposing }: EstimateInput) {
  const [state, setState] = useState<EstimateState | null>(null)
  const completed = useRef<{ scope: string; key: string; result: EstimateResult } | null>(null)
  const inputTiming = useRef<(EstimateInput & { scope: string; readyAt: number }) | null>(null)
  useEffect(() => {
    setState(null)
    if (!calculate || completed.current?.scope !== scope) completed.current = null
    const now = Date.now()
    const previous = inputTiming.current
    let readyAt = previous?.scope === scope ? previous.readyAt : 0
    if (previous?.scope === scope && (previous.prompt !== prompt || (previous.isComposing && !isComposing))) {
      readyAt = now + 1000
    }
    // 首次进入作用域按 400ms 预估；组合期间不建计时器，结束时即使正文未变也重新等待一秒。
    inputTiming.current = { scope, prompt, isComposing, readyAt }
    if (!calculate || isComposing) return
    const controller = new AbortController()
    // 参数或连线变化不能提前打断输入等待，也不能把两段防抖串联成 1400ms。
    const timer = window.setTimeout(async () => {
      let key: string | undefined
      let result: EstimateResult
      try {
        const input = calculate()
        if (!input.request) {
          completed.current = null
          setState({ calculate, scope, status: 'idle', reason: input.reason })
          return
        }
        key = JSON.stringify(input.request)
        // 参考内容变化后若最终计费参数仍相同，则复用报价，也不自动重试同一失败；展示变化由调用方排除。
        if (completed.current?.key === key) result = completed.current.result
        else {
          completed.current = null
          const total = await estimateModelCredits(input.request, controller.signal)
          result = { status: 'success', total }
        }
      } catch (error) {
        result = { status: 'error', error: error instanceof Error ? error.message : '预估暂不可用' }
      }
      if (controller.signal.aborted) return
      if (key !== undefined) completed.current = { scope, key, result }
      setState({ calculate, scope, ...result })
    }, Math.max(400, readyAt - now))
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [calculate, scope, prompt, isComposing])
  // 防抖等待期间立即隐藏旧报价，避免将上一次计算结果当作新输入的积分。
  const current = !isComposing && state?.calculate === calculate && state?.scope === scope ? state : null
  return { status: !calculate ? 'idle' : current?.status ?? 'loading', total: current?.total, error: current?.error,
    reason: !calculate ? '模型配置或用户信息尚未就绪' : current?.reason } as const
}
