import { 浮层管理器 } from '../../../global/manager/overlay-manager'
import { 创建元素 } from '../../../global/tools/create-element'

export function 设置仅点击按钮(按钮: HTMLButtonElement): void {
  按钮.tabIndex = -1
  按钮.style.userSelect = 'none'
  按钮.onmousedown = (事件): void => 事件.preventDefault()
  按钮.onfocus = (): void => 按钮.blur()
}

export async function 显示编辑处理<T>(
  初始文本: string,
  命令: (报告进度: (文本: string) => void) => Promise<T>,
  更新进度?: (文本: string) => void,
): Promise<T> {
  let 遮罩 = 创建元素('div', {
    style: {
      position: 'fixed',
      inset: '0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
      boxSizing: 'border-box',
      backgroundColor: 'rgba(0, 0, 0, 0.65)',
      backdropFilter: 'blur(4px)',
      cursor: 'wait',
      userSelect: 'none',
    },
  })
  遮罩.onpointerdown = (事件): void => 事件.preventDefault()
  let 提示 = 创建元素('div', {
    role: 'dialog',
    tabIndex: -1,
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '16px',
      width: '420px',
      minHeight: '240px',
      padding: '32px 28px',
      maxWidth: '100%',
      maxHeight: 'calc(100dvh - 40px)',
      overflow: 'auto',
      boxSizing: 'border-box',
      borderRadius: 'var(--圆角-大)',
      border: '1px solid var(--边框颜色)',
      backgroundColor: 'var(--卡片背景颜色)',
      color: 'var(--文字颜色)',
      boxShadow: 'var(--深阴影)',
      textAlign: 'center',
      outline: 'none',
    },
  })
  提示.setAttribute('aria-modal', 'true')
  提示.setAttribute('aria-label', 初始文本)
  let 转圈 = 创建元素('div', {
    style: {
      width: '40px',
      height: '40px',
      flexShrink: '0',
      border: '4px solid var(--边框颜色)',
      borderTopColor: 'var(--主色调)',
      borderRadius: '50%',
    },
  })
  转圈.setAttribute('aria-hidden', 'true')
  let 标题 = 创建元素('h2', { textContent: 初始文本, style: { margin: '4px 0 0', fontSize: '22px' } })
  let 文本 = 创建元素('div', { role: 'status', textContent: '正在准备处理…', style: { fontSize: '16px' } })
  文本.setAttribute('aria-live', 'polite')
  文本.setAttribute('aria-atomic', 'true')
  let 说明 = 创建元素('div', {
    textContent: '处理完成后自动返回，请稍候',
    style: { fontSize: '14px', color: 'var(--次要文字颜色)' },
  })
  提示.append(转圈, 标题, 文本, 说明)
  遮罩.append(提示)
  let 句柄 = 浮层管理器.打开({ 根元素: 遮罩, 内容元素: 提示, 模态: true, 允许Escape关闭: false, 外部关闭: '不关闭' })
  提示.focus()
  let 键盘监听器 = new AbortController()
  document.addEventListener(
    'keydown',
    (事件): void => {
      if (浮层管理器.获得顶层()?.id !== 句柄.id) return
      事件.stopPropagation()
      if (事件.key !== 'Tab') 事件.preventDefault()
    },
    { capture: true, signal: 键盘监听器.signal },
  )
  let 动画 = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? null
    : 转圈.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], {
        duration: 800,
        iterations: Infinity,
      })
  try {
    // 先让浏览器呈现提示，再开始可能占用主线程的剪辑与响度计算。
    await new Promise<void>((完成): number => window.setTimeout(完成, 20))
    return await 命令((进度): void => {
      文本.textContent = 进度
      更新进度?.(进度)
    })
  } finally {
    键盘监听器.abort()
    动画?.cancel()
    await 句柄.关闭()
  }
}
