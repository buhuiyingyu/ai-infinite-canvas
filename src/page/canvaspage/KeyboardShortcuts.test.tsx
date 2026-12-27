// 验证画布删除、单组解组、方向断线、只读保护、工作流导入及普通节点粘贴优先级。
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import KeyboardShortcuts from './KeyboardShortcuts'
import { handleImportWorkflowShortcut, handlePasteShortcut } from './nodes/function/paste'
import { handleCopyShortcut } from './nodes/function/copy'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const removeSelected = vi.hoisted(() => vi.fn())
const ungroupGroupNode = vi.hoisted(() => vi.fn())
const selectedNodes = vi.hoisted(() => [] as { id: string; type: string; selected: boolean }[])
// 模拟实际断开了连线，检查事件是否被画布消费。
const disconnectSelection = vi.hoisted(() => vi.fn(() => true))
const readonlyState = vi.hoisted(() => ({ viewOnly: false }))
const undo = vi.hoisted(() => vi.fn())

vi.mock('@/stores/canvasStore', () => {
  const noop = () => {}
  const state = {
    removeSelected,
    disconnectSelection,
    copySelected: noop,
    importWorkflow: noop,
    selectAll: noop,
    clearSelection: noop,
    invertSelection: noop,
    addGroupForSelection: noop,
    nodes: selectedNodes,
    ungroupGroupNode,
    formatTree: noop,
  }
  return { useRFStore: Object.assign((selector: (state: object) => unknown) => selector(state), { getState: () => state }) }
})
vi.mock('@/stores/uiStore', () => {
  const state = readonlyState
  return { useUIStore: (selector: (state: object) => unknown) => selector(state) }
})
vi.mock('@/storeHooks/useCanvasHistoryActions', () => ({ useCanvasHistoryActions: () => ({ undo, redo: vi.fn() }) }))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  removeSelected.mockClear()
  ungroupGroupNode.mockClear()
  selectedNodes.length = 0
  disconnectSelection.mockClear()
  undo.mockClear()
  readonlyState.viewOnly = false
  document.body.innerHTML = ''
  const host = window as Window & { __tcPasteNodesAtPointer?: () => void; __tcLastImagePasteAt?: number; __tcLastWorkflowPasteAt?: number }
  delete host.__tcPasteNodesAtPointer
  delete host.__tcLastImagePasteAt
  delete host.__tcLastWorkflowPasteAt
})

it('Ctrl 或 Cmd 加 Shift+G 只消费单组选区，切换成多组和混选后不再解组', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const platform = vi.spyOn(navigator, 'platform', 'get')
  const host = document.createElement('div')
  host.id = 'root'
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<KeyboardShortcuts />))
  try {
    for (const metaKey of [false, true]) {
      platform.mockReturnValue(metaKey ? 'MacIntel' : 'Win32')
      for (const extra of ['groupNode', 'taskNode', null]) {
        selectedNodes.length = 0
        selectedNodes.push({ id: 'g', type: 'groupNode', selected: true })
        if (extra) selectedNodes.push({ id: 'extra', type: extra, selected: true })
        const event = new KeyboardEvent('keydown', { key: 'G', metaKey, ctrlKey: !metaKey, shiftKey: true, bubbles: true, cancelable: true })
        host.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(!extra)
      }
    }
    expect(ungroupGroupNode.mock.calls).toEqual([['g'], ['g']])
  } finally {
    await act(async () => root.unmount())
  }
})

it('窗口失焦后返回画布，Delete 仍只触发一次选区删除', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const host = document.createElement('div')
  host.id = 'root'
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<KeyboardShortcuts />))

  act(() => {
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
  })
  expect(removeSelected).toHaveBeenCalledTimes(1)
  await act(async () => root.unmount())
})

it('Alt 和 Option 按左右方括号键位分别断开入线与出线，只在实际断线时消费事件', async ({ onTestFinished }) => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
  const host = document.createElement('div')
  host.id = 'root'
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(async () => { await act(async () => root.unmount()) })
  await act(async () => root.render(<KeyboardShortcuts />))

  // macOS 的 Option 组合可能产生引号，中文输入法也可能更改 key。
  const press = (init: KeyboardEventInit) => host.dispatchEvent(new KeyboardEvent('keydown', {
    altKey: true, key: '[', code: 'BracketLeft', bubbles: true, cancelable: true, ...init,
  }))
  expect(press({ key: '“', modifierAltGraph: true })).toBe(false)
  expect(press({ key: '‘', code: 'BracketRight' })).toBe(false)
  expect(disconnectSelection.mock.calls).toEqual([['incoming'], ['outgoing']])
  platform.mockReturnValue('Win32')
  disconnectSelection.mockReturnValueOnce(false)
  expect(press({ code: '' })).toBe(true)
  for (const modifiers of [{ altKey: false }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true },
    { modifierAltGraph: true }, { isComposing: true }, { repeat: true }, { code: 'KeyQ', key: 'q' }]) {
    expect(press(modifiers)).toBe(true)
  }
  for (const role of ['dialog', 'alertdialog', 'menu']) {
    host.setAttribute('role', role)
    expect(press({})).toBe(true)
  }
  expect(disconnectSelection).toHaveBeenCalledTimes(3)
  expect(removeSelected).not.toHaveBeenCalled()
})

it('事件来自富文本内部或焦点在输入框时，删除键不交给画布', async ({ onTestFinished }) => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const host = document.createElement('div')
  host.id = 'root'
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(async () => { await act(async () => root.unmount()) })
  await act(async () => root.render(<>
    <KeyboardShortcuts />
    <div contentEditable="true" suppressContentEditableWarning><span>正文</span></div>
    <input /><textarea />
  </>))
  // 分别覆盖事件目标和当前焦点，避免只检查两者之一。
  const pressDelete = (target: Element) => target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
  pressDelete(host.querySelector('span')!)
  for (const field of host.querySelectorAll<HTMLElement>('input, textarea')) {
    field.focus()
    pressDelete(host)
    field.blur()
  }
  expect(removeSelected).not.toHaveBeenCalled()
  pressDelete(host)
  expect(removeSelected).toHaveBeenCalledTimes(1)
})

it('工作流导入快捷键不粘贴节点副本，且只读时不读取系统剪贴板', () => {
  vi.useFakeTimers()
  const pasteNodesAtPointer = vi.fn()
  ;(window as Window & { __tcPasteNodesAtPointer?: () => void }).__tcPasteNodesAtPointer = pasteNodesAtPointer
  const event = new KeyboardEvent('keydown', { key: 'v', shiftKey: true, ctrlKey: true })

  handlePasteShortcut(event, true, false)
  vi.runOnlyPendingTimers()
  expect(pasteNodesAtPointer).not.toHaveBeenCalled()
  expect(() => handleImportWorkflowShortcut(event, true, false, true, vi.fn())).not.toThrow()
})

it('输入焦点下保留原生复制粘贴，不复制或插入画布节点', () => {
  vi.useFakeTimers()
  const copySelected = vi.fn()
  const pasteNodesAtPointer = vi.fn()
  ;(window as Window & { __tcPasteNodesAtPointer?: () => void }).__tcPasteNodesAtPointer = pasteNodesAtPointer
  const copy = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, cancelable: true })
  const paste = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, cancelable: true })
  handleCopyShortcut(copy, true, true, false, copySelected)
  handlePasteShortcut(paste, true, true)
  vi.runOnlyPendingTimers()
  expect(copy.defaultPrevented).toBe(false)
  expect(paste.defaultPrevented).toBe(false)
  expect(copySelected).not.toHaveBeenCalled()
  expect(pasteNodesAtPointer).not.toHaveBeenCalled()
})

it('普通粘贴调用画布定位入口，图片或工作流粘贴后不重复粘贴节点', async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const host = document.createElement('div')
  host.id = 'root'
  document.body.append(host)
  const root = createRoot(host)
  const pasteNodesAtPointer = vi.fn()
  ;(window as Window & { __tcPasteNodesAtPointer?: () => void }).__tcPasteNodesAtPointer = pasteNodesAtPointer

  await act(async () => root.render(<KeyboardShortcuts />))
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, metaKey: true }))
    vi.runOnlyPendingTimers()
  })
  expect(pasteNodesAtPointer).toHaveBeenCalledTimes(1)

  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, metaKey: true }))
    ;(window as Window & { __tcLastImagePasteAt?: number }).__tcLastImagePasteAt = Date.now()
    vi.runOnlyPendingTimers()
  })
  expect(pasteNodesAtPointer).toHaveBeenCalledTimes(1)

  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, metaKey: true }))
    ;(window as Window & { __tcLastWorkflowPasteAt?: number }).__tcLastWorkflowPasteAt = Date.now()
    vi.runOnlyPendingTimers()
  })
  expect(pasteNodesAtPointer).toHaveBeenCalledTimes(1)
  await act(async () => root.unmount())
})

it.each(['Delete', 'Backspace'])('只读快捷键 %s 不能删除、断线或撤销', async key => {
  readonlyState.viewOnly = true
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const host = document.createElement('div')
  host.id = 'root'
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<KeyboardShortcuts />))
  act(() => {
    host.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    host.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, code: 'BracketLeft', bubbles: true }))
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }))
  })
  expect(removeSelected).not.toHaveBeenCalled()
  expect(disconnectSelection).not.toHaveBeenCalled()
  expect(undo).not.toHaveBeenCalled()
  await act(async () => root.unmount())
})

it.each(['input', 'textarea', 'contenteditable'])('%s 编辑时保留原生输入，不删除画布选区或断线', async kind => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  const host = document.createElement('div')
  host.id = 'root'
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<KeyboardShortcuts />))
  const editor = document.createElement(kind === 'contenteditable' ? 'div' : kind)
  if (kind === 'contenteditable') editor.setAttribute('contenteditable', 'true')
  editor.tabIndex = 0
  host.append(editor)
  editor.focus()
  const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })
  act(() => editor.dispatchEvent(event))
  const bracket = new KeyboardEvent('keydown', { altKey: true, code: 'BracketRight', bubbles: true, cancelable: true })
  act(() => editor.dispatchEvent(bracket))
  expect(bracket.defaultPrevented).toBe(false)
  expect(disconnectSelection).not.toHaveBeenCalled()
  expect(removeSelected).not.toHaveBeenCalled()
  expect(event.defaultPrevented).toBe(false)
  await act(async () => root.unmount())
})
