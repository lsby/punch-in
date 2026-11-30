import { 关闭模态框, 显示模态框 } from '../../../global/manager/modal-manager'
import { 创建元素 } from '../../../global/tools/create-element'

export async function 打开声音归一化(
  已应用: boolean,
  执行命令: (恢复原声: boolean, 更新进度: (文本: string) => void) => Promise<void>,
): Promise<void> {
  await new Promise<void>((resolve) => {
    let 容器 = 创建元素('div', {
      style: { padding: '24px', color: 'var(--文字颜色)', display: 'flex', flexDirection: 'column', gap: '16px' },
    })
    let 说明 = 创建元素('p', {
      textContent:
        '按每段原始录制分析平均响度，包含剪辑时去掉的区域，跳过静音，平衡各段音量。最大提升 12 dB，并限制峰值，减少失真。',
    })
    let 补充 = 创建元素('p', {
      textContent:
        '剪辑版与完整版共用音量调整，切分或恢复片段不会改变计算结果。音量提升也会放大底噪；原始录制文件保持不变。',
    })
    let 进度 = 创建元素('p', {
      textContent: 已应用 ? '已应用归一化，可重新分析或恢复原音量。' : '尚未应用归一化。',
      role: 'status',
    })
    let 操作行 = 创建元素('div', {
      style: { display: 'flex', gap: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' },
    })
    let 分析 = 创建元素('button', { textContent: 已应用 ? '重新分析并应用' : '分析并应用' })
    let 恢复 = 创建元素('button', { textContent: '恢复原音量', disabled: 已应用 === false })
    let 关闭 = 创建元素('button', { textContent: '关闭' })
    for (let 按钮 of [分析, 恢复, 关闭]) {
      按钮.style.padding = '8px 12px'
      按钮.style.cursor = 'pointer'
      按钮.style.background = 'var(--背景颜色)'
      按钮.style.color = 'var(--文字颜色)'
      按钮.style.border = '1px solid var(--边框颜色)'
      按钮.style.borderRadius = '6px'
    }
    let 执行 = async (恢复原声: boolean): Promise<void> => {
      分析.disabled = true
      恢复.disabled = true
      关闭.disabled = true
      try {
        await 执行命令(恢复原声, (文本): void => {
          进度.textContent = 文本
        })
        已应用 = 恢复原声 === false
        进度.textContent = 已应用 ? '归一化已应用。可关闭此窗口试听，也可撤销本次操作。' : '已恢复原音量。'
        分析.textContent = 已应用 ? '重新分析并应用' : '分析并应用'
      } catch (错误) {
        进度.textContent = `处理失败：${String(错误)}`
      } finally {
        分析.disabled = false
        恢复.disabled = 已应用 === false
        关闭.disabled = false
      }
    }
    分析.onclick = (): Promise<void> => 执行(false)
    恢复.onclick = (): Promise<void> => 执行(true)
    关闭.onclick = async (): Promise<void> => {
      await 关闭模态框()
      resolve()
    }
    操作行.append(恢复, 分析, 关闭)
    容器.append(说明, 补充, 进度, 操作行)
    void 显示模态框({ 标题: '声音归一化', 宽度: '520px', 高度: 'auto', 可关闭: false }, 容器)
  })
}
