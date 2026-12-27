// @vitest-environment jsdom
// 验证任务节点与组名编辑的打开、取消、失焦和提交状态转换。
import { act, type ChangeEvent, type KeyboardEvent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { handleTaskNameKeyDown, useGroupNameEditor, useTaskNameEditor } from './rename'

let root: Root | undefined
let container: HTMLDivElement | undefined
let editor: ReturnType<typeof useGroupNameEditor>
let taskEditor: ReturnType<typeof useTaskNameEditor>
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

// 挂载真实 Hook，供用例检查连续事件后的状态。
function Harness({ renameGroup, viewOnly = false }: { renameGroup: (id: string, label: string) => void; viewOnly?: boolean }) {
  editor = useGroupNameEditor({ id: 'group-1', label: '原组名', renameGroup, viewOnly })
  return null
}

// 挂载任务节点名称编辑 Hook，检查草稿和快捷键提交的回写。
function TaskHarness({ updateNodeLabel }: { updateNodeLabel: (id: string, label: string) => void }) {
  taskEditor = useTaskNameEditor({ id: 'task-1', label: '原名称', updateNodeLabel, viewOnly: false })
  return null
}

it('任务节点名称由 Enter 提交草稿，Escape 只取消编辑', () => {
  const updateNodeLabel = vi.fn()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root!.render(<TaskHarness updateNodeLabel={updateNodeLabel} />))

  act(() => taskEditor.startEdit())
  act(() => taskEditor.onLabelDraftChange({ currentTarget: { value: '新名称' } } as ChangeEvent<HTMLInputElement>))
  const enterEvent = { key: 'Enter', preventDefault: vi.fn(), stopPropagation: vi.fn() }
  act(() => handleTaskNameKeyDown(enterEvent as unknown as KeyboardEvent<HTMLInputElement>, taskEditor.commitLabel, taskEditor.cancelEdit))
  expect(updateNodeLabel).toHaveBeenCalledWith('task-1', '新名称')
  expect(enterEvent.stopPropagation).toHaveBeenCalledOnce()

  act(() => taskEditor.startEdit())
  act(() => taskEditor.onLabelDraftChange({ currentTarget: { value: '放弃名称' } } as ChangeEvent<HTMLInputElement>))
  const escapeEvent = { key: 'Escape', preventDefault: vi.fn(), stopPropagation: vi.fn() }
  act(() => handleTaskNameKeyDown(escapeEvent as unknown as KeyboardEvent<HTMLInputElement>, taskEditor.commitLabel, taskEditor.cancelEdit))
  expect(updateNodeLabel).toHaveBeenCalledTimes(1)
  expect(taskEditor.labelDraft).toBe('原名称')
  act(() => taskEditor.startEdit())
  act(() => taskEditor.onLabelDraftChange({ currentTarget: { value: '  ' } } as ChangeEvent<HTMLInputElement>))
  act(() => taskEditor.commitLabel())
  expect(updateNodeLabel).toHaveBeenLastCalledWith('task-1', '')
})

it('组名编辑可打开、Escape 取消并忽略失焦，Enter 提交新名称', () => {
  const renameGroup = vi.fn()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root!.render(<Harness renameGroup={renameGroup} />))

  act(() => editor.begin())
  expect(editor.editing).toBe(true)
  act(() => editor.onDraftChange({ currentTarget: { value: '应取消' } } as ChangeEvent<HTMLInputElement>))
  const escapeEvent = { key: 'Escape', preventDefault: vi.fn(), stopPropagation: vi.fn() }
  act(() => editor.onKeyDown(escapeEvent as unknown as KeyboardEvent<HTMLInputElement>))
  expect(escapeEvent.stopPropagation).toHaveBeenCalledOnce()
  act(() => editor.submit()) // 模拟取消编辑后输入框触发失焦。
  expect(editor.editing).toBe(false)
  expect(editor.draftLabel).toBe('原组名')
  expect(renameGroup).not.toHaveBeenCalled()

  act(() => editor.begin())
  act(() => editor.onDraftChange({ currentTarget: { value: ' 新组名 ' } } as ChangeEvent<HTMLInputElement>))
  const enterEvent = { key: 'Enter', preventDefault: vi.fn(), stopPropagation: vi.fn() }
  act(() => editor.onKeyDown(enterEvent as unknown as KeyboardEvent<HTMLInputElement>))
  expect(enterEvent.stopPropagation).toHaveBeenCalledOnce()
  act(() => editor.submit()) // 模拟 Enter 提交后输入框再次失焦。
  expect(renameGroup).toHaveBeenCalledWith('group-1', '新组名')
  expect(renameGroup).toHaveBeenCalledTimes(1)
  expect(editor.editing).toBe(false)
})

it('只读时不能打开组名编辑，编辑中切入只读会取消草稿且失焦不保存', () => {
  const renameGroup = vi.fn()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root!.render(<Harness renameGroup={renameGroup} viewOnly />))
  act(() => editor.begin())
  expect(editor.editing).toBe(false)

  act(() => root!.render(<Harness renameGroup={renameGroup} />))
  act(() => editor.begin())
  act(() => editor.onDraftChange({ currentTarget: { value: '只读后不可保存' } } as ChangeEvent<HTMLInputElement>))
  expect(editor.editing).toBe(true)
  act(() => root!.render(<Harness renameGroup={renameGroup} viewOnly />))
  act(() => editor.submit())
  expect(editor.editing).toBe(false)
  expect(renameGroup).not.toHaveBeenCalled()
})
