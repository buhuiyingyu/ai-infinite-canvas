// 校验当前项目与画布归属后返回服务端会话 ID；归属不完整或不匹配时禁止发送。
export function resolveEffectiveChatSessionKey(input: {
  session?: { sessionId: string; projectId: string; flowId: string } | null
  projectId: string | null | undefined
  flowId: string | null | undefined
}): string {
  const scope = input.session
  if (!scope || !input.projectId || !input.flowId) return ''
  if (scope.projectId !== input.projectId || scope.flowId !== input.flowId) return ''
  return input.session?.sessionId.trim() || ''
}
