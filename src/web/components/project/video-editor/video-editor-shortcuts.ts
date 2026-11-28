import { 浮层管理器 } from '../../../global/manager/overlay-manager'

function 识别历史快捷键(事件: KeyboardEvent): '撤销' | '重做' | null {
  if (
    事件.defaultPrevented ||
    事件.isComposing ||
    事件.altKey ||
    (事件.ctrlKey === false && 事件.metaKey === false) ||
    浮层管理器.获得顶层()?.模态 === true
  )
    return null
  let 编辑文字 = 事件
    .composedPath()
    .some(
      (元素) =>
        元素 instanceof HTMLInputElement ||
        元素 instanceof HTMLTextAreaElement ||
        元素 instanceof HTMLSelectElement ||
        (元素 instanceof HTMLElement && 元素.isContentEditable),
    )
  if (编辑文字) return null
  switch (事件.code) {
    case 'KeyZ':
      return 事件.shiftKey ? '重做' : '撤销'
    case 'KeyY':
      return 事件.shiftKey === false ? '重做' : null
  }
  return null
}

export function 创建历史快捷键监听器(
  是否忙碌: () => boolean,
  撤销命令: () => Promise<void>,
  重做命令: () => Promise<void>,
): (事件: KeyboardEvent) => void {
  return (事件): void => {
    let 操作 = 识别历史快捷键(事件)
    if (操作 === null) return
    事件.preventDefault()
    if (事件.repeat || 是否忙碌()) return
    switch (操作) {
      case '撤销':
        void 撤销命令()
        break
      case '重做':
        void 重做命令()
        break
    }
  }
}
