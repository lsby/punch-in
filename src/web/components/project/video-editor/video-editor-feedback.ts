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
  let 提示 = 创建元素('div', {
    role: 'status',
    style: {
      position: 'fixed',
      top: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 'calc(var(--浮层起始层级) + 100)',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '12px 20px',
      maxWidth: 'calc(100vw - 32px)',
      boxSizing: 'border-box',
      borderRadius: 'var(--圆角-中)',
      border: '1px solid var(--边框颜色)',
      backgroundColor: 'var(--面板背景颜色)',
      color: 'var(--文字颜色)',
      boxShadow: 'var(--深阴影)',
      pointerEvents: 'none',
      userSelect: 'none',
    },
  })
  提示.setAttribute('aria-live', 'polite')
  提示.setAttribute('aria-atomic', 'true')
  let 转圈 = 创建元素('div', {
    style: {
      width: '18px',
      height: '18px',
      flexShrink: '0',
      border: '2px solid var(--边框颜色)',
      borderTopColor: 'var(--主色调)',
      borderRadius: '50%',
    },
  })
  转圈.setAttribute('aria-hidden', 'true')
  let 文本 = 创建元素('span', { textContent: 初始文本 })
  提示.append(转圈, 文本)
  浮层管理器.获得门户根().append(提示)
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
    动画?.cancel()
    提示.remove()
  }
}
