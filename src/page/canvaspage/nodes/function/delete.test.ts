// 验证画布删除快捷键在编辑和只读状态下不会误删选区。
import { expect, it, vi } from 'vitest'
import { handleDeleteShortcut } from './delete'

it('仅可编辑画布且焦点不在文本输入时删除一次', () => {
  const removeSelected = vi.fn()
  const event = { key: 'Delete', preventDefault: vi.fn() } as unknown as KeyboardEvent

  handleDeleteShortcut(event, false, false, removeSelected)
  handleDeleteShortcut(event, true, false, removeSelected)
  handleDeleteShortcut(event, false, true, removeSelected)

  expect(removeSelected).toHaveBeenCalledTimes(1)
  expect(event.preventDefault).toHaveBeenCalledTimes(1)
})
