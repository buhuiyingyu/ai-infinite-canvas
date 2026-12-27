// 按工具栏实际可用宽度收起按钮文字，保持操作单行且不改变业务状态。
import { useLayoutEffect, useRef } from 'react';

// 监听布局及文案，按参数、模型、其他按钮的顺序收起；变宽时优先恢复模型名称，再恢复参数摘要。
export function useChatToolbarOverflow() {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = ref.current;
    if (!container) return;

    // 每次先还原自然宽度再按固定顺序收起，使变宽时模型先恢复；操作在同一次布局回调内完成。
    const fit = () => {
      const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
      buttons.forEach(button => button.removeAttribute('data-toolbar-compact'));
      const candidates = buttons
        .filter(button => button.textContent?.trim())
        .map(button => ({
          button,
          width: button.getBoundingClientRect().width,
          priority: button.dataset.toolbarCollapse === 'parameters' ? 0 : button.dataset.toolbarCollapse === 'model' ? 1 : 2,
        }))
        .filter(item => item.width > 32)
        .sort((a, b) => a.priority - b.priority || b.width - a.width);
      for (const { button } of candidates) {
        if (container.scrollWidth <= container.clientWidth) break;
        button.setAttribute('data-toolbar-compact', '');
      }
    };

    const resize = new ResizeObserver(fit);
    resize.observe(container);
    // 只监听内容与子节点，忽略本 Hook 写入的展示属性，避免观察器自触发。
    const mutation = new MutationObserver(fit);
    mutation.observe(container, { childList: true, subtree: true, characterData: true });
    document.fonts?.addEventListener('loadingdone', fit);
    fit();
    return () => {
      resize.disconnect();
      mutation.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, []);

  return ref;
}
