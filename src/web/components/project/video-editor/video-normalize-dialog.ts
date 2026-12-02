import { 显示模态框, type 模态框句柄 } from '../../../global/manager/modal-manager'
import { 创建元素 } from '../../../global/tools/create-element'

export async function 打开声音归一化(
  获得开启: () => boolean,
  切换命令: (开启: boolean, 更新进度: (文本: string) => void) => Promise<void>,
): Promise<void> {
  await new Promise<void>((resolve) => {
    let 容器 = 创建元素('div', {
      style: { padding: '24px', color: 'var(--文字颜色)', display: 'flex', flexDirection: 'column', gap: '16px' },
    })
    let 说明 = 创建元素('p', {
      textContent:
        '按保留片段分析平均响度，跳过静音，平衡各片段音量。最大提升 12 dB，并限制峰值，减少失真。音量提升也会放大底噪；原始录制文件保持不变。',
    })
    let 状态说明 = 创建元素('p', { role: 'status' })
    let 进度 = 创建元素('p', { role: 'status' })
    let 操作行 = 创建元素('div', {
      style: { display: 'flex', gap: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' },
    })
    let 按钮 = 创建元素('button', { type: 'button' })
    按钮.style.padding = '8px 12px'
    按钮.style.cursor = 'pointer'
    按钮.style.background = 'var(--背景颜色)'
    按钮.style.color = 'var(--文字颜色)'
    按钮.style.border = '1px solid var(--边框颜色)'
    按钮.style.borderRadius = '6px'
    let 已关闭 = false
    let 正在执行 = false
    let 句柄: 模态框句柄 | null = null
    let 更新状态 = (): void => {
      let 已开启 = 获得开启()
      按钮.textContent = 已开启 ? '取消归一化' : '开启归一化'
      按钮.disabled = 正在执行
      状态说明.textContent = 已开启
        ? '声音归一化已开启，剪辑变化时会自动更新。取消后恢复原始音量，保留剪辑结果。'
        : '按当前保留的片段平衡音量。开启后，剪辑变化时会自动更新音量调整。'
    }
    let 执行 = async (): Promise<void> => {
      if (正在执行 === true) return
      正在执行 = true
      let 开启 = 获得开启() === false
      更新状态()
      进度.textContent = ''
      try {
        await 切换命令(开启, (文本): void => {
          进度.textContent = 文本
        })
        进度.textContent = ''
        if (已关闭 === false) await 句柄?.关闭()
      } catch (错误) {
        let 消息 = `处理失败：${String(错误)}`
        if (已关闭 === true) alert(消息)
        else 进度.textContent = 消息
      } finally {
        正在执行 = false
        更新状态()
      }
    }
    按钮.onclick = (): void => {
      void 执行()
    }
    操作行.append(按钮)
    容器.append(说明, 状态说明, 进度, 操作行)
    更新状态()
    句柄 = 显示模态框(
      {
        标题: '声音归一化',
        宽度: '520px',
        高度: 'auto',
        可关闭: true,
        关闭回调: (): void => {
          已关闭 = true
          resolve()
        },
      },
      容器,
    )
  })
}
