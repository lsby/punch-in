import { 显示模态框 } from '../../../global/manager/modal-manager'
import { 创建元素 } from '../../../global/tools/create-element'
import { 视频本地存储 } from './video-storage'

/**
 * 本地录制清单与当前版本结构不一致时, 由用户确认后清除全部本地录制数据并重新加载页面.
 * 弹框不可关闭, 因为不清除数据编辑器无法继续工作.
 */
export function 提示清除不兼容录制(本地存储: 视频本地存储): Promise<void> {
  return new Promise<void>(() => {
    let 容器 = 创建元素('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px' } })
    let 说明 = 创建元素('p', {
      textContent:
        '浏览器中保存的录制数据格式与当前版本不兼容，需要清除本地录制数据后才能继续使用。\n清除后旧录制会被删除且无法恢复。',
      style: { whiteSpace: 'pre-wrap', lineHeight: '1.6', margin: '0' },
    })
    let 按钮区 = 创建元素('div', { style: { display: 'flex', justifyContent: 'flex-end' } })
    let 清除按钮 = 创建元素('button', {
      type: 'button',
      textContent: '清除录制数据并重新加载',
      style: {
        padding: '8px 12px',
        cursor: 'pointer',
        backgroundColor: 'var(--按钮背景)',
        color: 'var(--按钮文字)',
        border: '1px solid var(--边框颜色)',
        borderRadius: 'var(--圆角-中)',
      },
    })
    清除按钮.onclick = async (): Promise<void> => {
      清除按钮.disabled = true
      清除按钮.textContent = '正在清除'
      try {
        await 本地存储.清除全部录制数据()
        location.reload()
      } catch (错误) {
        清除按钮.disabled = false
        清除按钮.textContent = '清除录制数据并重新加载'
        alert(`清除本地录制数据失败：${String(错误)}`)
      }
    }
    按钮区.append(清除按钮)
    容器.append(说明, 按钮区)
    显示模态框({ 标题: '本地录制数据需要清除', 可关闭: false, 宽度: '520px' }, 容器)
  })
}
