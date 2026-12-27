// 测量普通提示词的光标或触发符位置，供素材与 Skill 菜单定位；调用后移除镜像 DOM。
type CaretMetrics = {
  left: number
  top: number
  lineHeight: number
}

// 用未缩放镜像测量字符，再换算到画布变换后的视口坐标；内部滚动按同一比例折算。
export function getTextareaCaretMetrics(textarea: HTMLTextAreaElement, caret: number): CaretMetrics {
  const styles = window.getComputedStyle(textarea)
  const mirror = document.createElement('div')
  const marker = document.createElement('span')
  const textareaRect = textarea.getBoundingClientRect()

  mirror.setAttribute('data-role', 'prompt-caret-mirror')
  mirror.style.position = 'fixed'
  mirror.style.visibility = 'hidden'
  mirror.style.pointerEvents = 'none'
  mirror.style.left = `${textareaRect.left}px`
  mirror.style.top = `${textareaRect.top}px`
  mirror.style.whiteSpace = 'pre-wrap'
  mirror.style.wordWrap = 'break-word'
  mirror.style.overflowWrap = 'break-word'
  mirror.style.boxSizing = 'border-box'
  mirror.style.width = `${textarea.clientWidth + Number.parseFloat(styles.borderLeftWidth) + Number.parseFloat(styles.borderRightWidth)}px`
  mirror.style.font = styles.font
  mirror.style.fontFamily = styles.fontFamily
  mirror.style.fontSize = styles.fontSize
  mirror.style.fontWeight = styles.fontWeight
  mirror.style.fontStyle = styles.fontStyle
  mirror.style.letterSpacing = styles.letterSpacing
  mirror.style.textTransform = styles.textTransform
  mirror.style.textIndent = styles.textIndent
  mirror.style.padding = styles.padding
  mirror.style.border = styles.border
  mirror.style.lineHeight = styles.lineHeight
  mirror.style.tabSize = styles.tabSize
  mirror.style.textAlign = styles.textAlign

  const valueBeforeCaret = textarea.value.slice(0, caret)
  mirror.textContent = valueBeforeCaret
  // 保留当前位置及后文，避免 / 恰好换行时仍测到上一行末尾。
  marker.textContent = textarea.value.charAt(caret) || '\u200b'
  mirror.appendChild(marker)
  mirror.appendChild(document.createTextNode(textarea.value.slice(caret + 1)))
  document.body.appendChild(mirror)

  const markerRect = marker.getBoundingClientRect()
  const lineHeightValue = Number.parseFloat(styles.lineHeight)
  const fontSizeValue = Number.parseFloat(styles.fontSize)
  const lineHeight = Number.isFinite(lineHeightValue)
    ? lineHeightValue
    : (Number.isFinite(fontSizeValue) ? fontSizeValue * 1.4 : 20)

  const scaleX = textareaRect.width / textarea.offsetWidth
  const scaleY = textareaRect.height / textarea.offsetHeight
  const left = textareaRect.left + (markerRect.left - textareaRect.left - textarea.scrollLeft) * scaleX
  const top = textareaRect.top + (markerRect.top - textareaRect.top - textarea.scrollTop) * scaleY

  document.body.removeChild(mirror)

  return {
    left,
    top,
    lineHeight: lineHeight * scaleY,
  }
}

