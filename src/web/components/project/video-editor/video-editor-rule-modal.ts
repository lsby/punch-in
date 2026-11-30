import { 显示模态框 } from '../../../global/manager/modal-manager'
import { 创建元素 } from '../../../global/tools/create-element'
import { 自动剪辑配置Schema, type 自动剪辑配置 } from './video-editor-types'

export async function 打开自动剪辑配置(
  确认命令: (配置: 自动剪辑配置) => Promise<void>,
  取消剪辑命令: () => Promise<void>,
): Promise<void> {
  await new Promise<void>((resolve) => {
    let 容器 = 创建元素('form', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        padding: '20px',
        color: 'var(--文字颜色)',
        fontSize: '14px',
      },
    })
    let 创建填空 = (名称: string, 默认值: string, 最大值?: string): HTMLInputElement => {
      let 输入 = 创建元素('input', {
        type: 'number',
        value: 默认值,
        min: '0',
        step: 'any',
        required: true,
        style: {
          boxSizing: 'border-box',
          width: '76px',
          maxWidth: '100%',
          minWidth: '0',
          margin: '0 4px',
          padding: '4px 6px',
          borderRadius: 'var(--圆角-小)',
          border: '1px solid var(--边框颜色)',
          backgroundColor: 'var(--输入框背景)',
          color: 'var(--文字颜色)',
          font: 'inherit',
          fontWeight: '600',
          verticalAlign: 'baseline',
        },
      })
      输入.setAttribute('aria-label', 名称)
      if (最大值 !== undefined) 输入.max = 最大值
      return 输入
    }
    let 创建语句 = (内容: (string | HTMLInputElement)[]): HTMLParagraphElement =>
      创建元素('p', { style: { margin: '0', lineHeight: '2.4' }, children: 内容 })

    let 音量 = 创建填空('低音量百分比', '5', '100')
    let 持续时间 = 创建填空('低音量持续秒数', '0.3')
    let 缓冲 = 创建填空('缓冲秒数', '0.1')
    let 孤立间隔 = 创建填空('孤立间隔秒数', '0.3')
    let 孤立时长 = 创建填空('孤立区域秒数', '0.15')
    容器.append(
      创建语句(['以录制最高音量为 100%，我们将音量低于', 音量, '% 的区域称为低音区，否则称为非低音区。']),
      创建语句(['短于', 孤立时长, '秒的区域，前后各有', 孤立间隔, '秒以上的另一类区域时，称中间的区域为孤立区域。']),
      创建元素('div', {
        children: [
          创建元素('p', { textContent: '我们会：', style: { margin: '0 0 8px' } }),
          创建元素('ul', {
            style: { margin: '0', paddingLeft: '20px', lineHeight: '2.4' },
            children: [
              创建元素('li', { textContent: '保留孤立低音区，让被短暂低音间隔分开的声音连贯播放。' }),
              创建元素('li', { textContent: '移除孤立非低音区。' }),
              创建元素('li', {
                children: [
                  '移除持续时间大于',
                  持续时间,
                  '秒的低音区，但在切口两侧各留',
                  缓冲,
                  '秒的缓冲，让前后的声音衔接自然。',
                ],
              }),
            ],
          }),
        ],
      }),
    )

    let 错误提示 = 创建元素('div', { role: 'alert', style: { color: 'var(--错误颜色)', display: 'none' } })
    let 操作区 = 创建元素('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '12px' } })
    let 取消按钮 = 创建元素('button', {
      type: 'button',
      textContent: '取消自动剪辑',
      style: {
        padding: '8px 16px',
        borderRadius: 'var(--圆角-中)',
        border: '1px solid var(--边框颜色)',
        backgroundColor: 'var(--按钮背景)',
        color: 'var(--按钮文字)',
        cursor: 'pointer',
      },
    })
    let 确定按钮 = 创建元素('button', {
      type: 'submit',
      textContent: '执行自动剪辑',
      style: {
        padding: '8px 16px',
        borderRadius: 'var(--圆角-中)',
        border: '1px solid var(--主色调)',
        backgroundColor: 'var(--主色调)',
        color: 'var(--主色调文字)',
        cursor: 'pointer',
        fontWeight: '600',
      },
    })
    操作区.append(取消按钮, 确定按钮)
    容器.append(
      创建元素('p', {
        textContent:
          '取消自动剪辑将清除自动剪辑及用户手动进行的所有切分和显示、隐藏修改，全部恢复显示。音量调整保留；可用撤销找回。',
      }),
      错误提示,
      操作区,
    )
    let 已关闭 = false
    let 句柄 = 显示模态框(
      {
        标题: '自动剪辑',
        可关闭: true,
        宽度: '560px',
        高度: 'auto',
        最大高度: '80vh',
        关闭回调: (): void => {
          已关闭 = true
          resolve()
        },
      },
      容器,
    )
    let 正在执行 = false
    let 执行 = async (取消: boolean): Promise<void> => {
      if (正在执行) return
      正在执行 = true
      确定按钮.disabled = true
      取消按钮.disabled = true
      错误提示.textContent = ''
      错误提示.style.display = 'none'
      try {
        if (取消 === true) {
          await 取消剪辑命令()
        } else {
          let 解析结果 = 自动剪辑配置Schema.safeParse({
            低音量百分比: 音量.valueAsNumber,
            低音量持续秒数: 持续时间.valueAsNumber,
            缓冲秒数: 缓冲.valueAsNumber,
            孤立间隔秒数: 孤立间隔.valueAsNumber,
            孤立区域秒数: 孤立时长.valueAsNumber,
          })
          if (解析结果.success === false) {
            错误提示.textContent = 解析结果.error.issues
              .map((问题) => `${问题.path.join('.')}: ${问题.message}`)
              .join('；')
            错误提示.style.display = 'block'
            return
          }
          await 确认命令(解析结果.data)
        }
        await 句柄.关闭()
      } catch (错误) {
        let 消息 = 错误 instanceof Error ? 错误.message : '自动剪辑操作失败，请重试'
        if (已关闭) alert(消息)
        else {
          错误提示.textContent = 消息
          错误提示.style.display = 'block'
        }
      } finally {
        正在执行 = false
        确定按钮.disabled = false
        取消按钮.disabled = false
      }
    }
    取消按钮.onclick = (): void => {
      void 执行(true)
    }
    容器.onsubmit = (事件): void => {
      事件.preventDefault()
      void 执行(false)
    }
  })
}
