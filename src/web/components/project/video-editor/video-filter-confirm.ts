import { 显示模态框 } from '../../../global/manager/modal-manager'
import { 创建元素 } from '../../../global/tools/create-element'

export function 确认滤镜操作(标题: string, 内容: string, 取消文本: string, 确认文本: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let 结果 = false
    let 容器 = 创建元素('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px' } })
    let 说明 = 创建元素('p', { textContent: 内容, style: { whiteSpace: 'pre-wrap', lineHeight: '1.6', margin: '0' } })
    let 按钮区 = 创建元素('div', {
      style: { display: 'flex', justifyContent: 'flex-end', gap: '12px', flexWrap: 'wrap' },
    })
    let 取消 = 创建元素('button', { type: 'button', textContent: 取消文本 })
    let 确认 = 创建元素('button', { type: 'button', textContent: 确认文本 })
    for (let 按钮 of [取消, 确认]) {
      按钮.style.padding = '8px 12px'
      按钮.style.cursor = 'pointer'
      按钮.style.backgroundColor = 'var(--按钮背景)'
      按钮.style.color = 'var(--按钮文字)'
      按钮.style.border = '1px solid var(--边框颜色)'
      按钮.style.borderRadius = 'var(--圆角-中)'
    }
    按钮区.append(取消, 确认)
    容器.append(说明, 按钮区)
    let 句柄 = 显示模态框({ 标题, 可关闭: true, 宽度: '520px', 关闭回调: (): void => resolve(结果) }, 容器)
    取消.onclick = (): void => {
      void 句柄.关闭()
    }
    确认.onclick = (): void => {
      结果 = true
      void 句柄.关闭()
    }
  })
}
