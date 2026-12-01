import { 显示模态框 } from '../../../global/manager/modal-manager'
import { 创建元素 } from '../../../global/tools/create-element'

let 使用须知本地存储键 = 'lsby-video-editor-notice-version'
let 当前使用须知版本 = '1'

let 须知条目列表: { 标题: string; 内容: string }[] = [
  {
    标题: '1. 本服务仅供测试体验',
    内容: '功能仍在开发中，不承诺一定可用或持续稳定，随时可能出现错误、崩溃、服务中断、功能调整或数据损坏，请勿依赖本工具开展重要工作。',
  },
  {
    标题: '2. 录制数据保存在当前浏览器中',
    内容: '本工具不提供录制数据的云端备份，也不会自动在不同设备、浏览器或浏览器用户配置之间同步。',
  },
  {
    标题: '3. 浏览器本地数据可能丢失',
    内容: '清除站点数据、使用无痕模式、卸载浏览器或浏览器自动清理存储空间，都可能导致本地录制与剪辑数据丢失，且不承诺可以恢复。',
  },
  {
    标题: '4. 更新可能无法兼容旧数据',
    内容: '本工具随时可能进行不兼容更新，不保证新版能够读取旧版数据，也不承诺提供数据恢复或迁移。部分更新可能需要清空本地数据后才能继续使用，届时已有录制数据将被删除。',
  },
  {
    标题: '5. 请自行及时导出重要内容',
    内容: '请在录制和剪辑完成后及时导出并妥善保存成品文件，避免将本工具作为重要资料的唯一存储位置。',
  },
]

export function 检查是否需要显示使用须知(): boolean {
  try {
    return window.localStorage.getItem(使用须知本地存储键) !== 当前使用须知版本
  } catch {
    return true
  }
}

export async function 检查并显示首次使用须知(): Promise<void> {
  if (检查是否需要显示使用须知() === true) await 显示使用须知弹窗(true)
}

function 记录已确认使用须知(): void {
  try {
    window.localStorage.setItem(使用须知本地存储键, 当前使用须知版本)
  } catch {
    // 忽略受限环境下的存储写入异常
  }
}

export function 显示使用须知弹窗(首次进入: boolean): Promise<void> {
  return new Promise<void>((resolve) => {
    let 容器 = 创建元素('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } })

    let 导语 = 创建元素('p', {
      textContent: '欢迎使用补录录。开始使用前，请了解以下事项：',
      style: { margin: '0', fontSize: '13px', lineHeight: '1.6', color: 'var(--次要文字颜色)' },
    })
    容器.append(导语)

    let 列表容器 = 创建元素('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        maxHeight: '52vh',
        overflowY: 'auto',
        paddingRight: '4px',
      },
    })

    for (let 条目 of 须知条目列表) {
      let 项 = 创建元素('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } })
      let 标题 = 创建元素('div', {
        textContent: 条目.标题,
        style: { fontSize: '13px', fontWeight: '600', color: 'var(--文字颜色)' },
      })
      let 正文 = 创建元素('p', {
        textContent: 条目.内容,
        style: { margin: '0', paddingLeft: '12px', fontSize: '13px', lineHeight: '1.6', color: 'var(--次要文字颜色)' },
      })
      项.append(标题, 正文)
      列表容器.append(项)
    }
    容器.append(列表容器)

    let 底部区域 = 创建元素('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        paddingTop: '12px',
        borderTop: '1px solid var(--边框颜色)',
      },
    })

    let 句柄 = 显示模态框(
      { 标题: '测试版使用须知', 可关闭: 首次进入 === false, 宽度: '540px', 关闭回调: (): void => resolve() },
      容器,
    )

    if (首次进入 === true) {
      let 勾选行 = 创建元素('label', {
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '13px',
          cursor: 'pointer',
          userSelect: 'none',
          color: 'var(--文字颜色)',
        },
      })
      let 勾选框 = 创建元素('input', {
        type: 'checkbox',
        style: { width: '16px', height: '16px', cursor: 'pointer', flexShrink: '0' },
      })
      let 勾选文案 = 创建元素('span', { textContent: '我已阅读上述使用须知，并理解和接受测试版的使用风险。' })
      勾选行.append(勾选框, 勾选文案)

      let 确定按钮 = 创建元素('button', {
        type: 'button',
        textContent: '确定',
        disabled: true,
        style: {
          width: '100%',
          padding: '9px 14px',
          borderRadius: 'var(--圆角-中)',
          border: '1px solid var(--边框颜色)',
          backgroundColor: 'var(--主色)',
          color: '#ffffff',
          fontSize: '13px',
          fontWeight: '600',
          cursor: 'not-allowed',
          opacity: '0.45',
          transition: 'opacity 0.15s',
        },
      })

      勾选框.onchange = (): void => {
        let 已勾选 = 勾选框.checked === true
        确定按钮.disabled = 已勾选 === false
        确定按钮.style.cursor = 已勾选 ? 'pointer' : 'not-allowed'
        确定按钮.style.opacity = 已勾选 ? '1' : '0.45'
      }

      确定按钮.onclick = (): void => {
        if (勾选框.checked !== true) return
        记录已确认使用须知()
        void 句柄.关闭()
      }

      底部区域.append(勾选行, 确定按钮)
    } else {
      let 提示 = 创建元素('div', {
        textContent: '您已确认过本须知，可随时关闭。',
        style: { fontSize: '12px', color: 'var(--次要文字颜色)' },
      })
      let 关闭按钮 = 创建元素('button', {
        type: 'button',
        textContent: '我知道了',
        style: {
          width: '100%',
          padding: '9px 14px',
          borderRadius: 'var(--圆角-中)',
          border: '1px solid var(--边框颜色)',
          backgroundColor: 'var(--按钮背景)',
          color: 'var(--按钮文字)',
          fontSize: '13px',
          fontWeight: '500',
          cursor: 'pointer',
        },
      })
      关闭按钮.onclick = (): void => {
        void 句柄.关闭()
      }
      底部区域.append(提示, 关闭按钮)
    }

    容器.append(底部区域)
  })
}
