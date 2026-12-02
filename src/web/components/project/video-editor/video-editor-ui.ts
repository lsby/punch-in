import { 创建元素 } from '../../../global/tools/create-element'
import { 创建图标 } from '../../general/base/icon'
import { 设置仅点击按钮 } from './video-editor-feedback'
import { 显示使用须知弹窗 } from './video-notice-dialog'
import type { 录制模式 } from './video-storage'

export type 控制栏按钮集合 = {
  控制栏: HTMLElement
  录制按钮: HTMLButtonElement
  插入录制按钮: HTMLButtonElement
  选择屏幕按钮: HTMLButtonElement
  撤销按钮: HTMLButtonElement
  重做按钮: HTMLButtonElement
  切换混音器按钮: HTMLButtonElement
  自动剪辑按钮: HTMLButtonElement
  声音归一化按钮: HTMLButtonElement
  导出按钮: HTMLButtonElement
  存储按钮: HTMLButtonElement
}

export function 创建控制栏(判断是否正在录制: () => boolean): 控制栏按钮集合 {
  let 顶部控制栏 = 创建元素('div', {
    className: 'video-editor-toolbar',
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '12px',
      padding: '12px',
      backgroundColor: '#1a1e23',
      borderRadius: '12px',
      border: '1px solid #333',
      alignItems: 'center',
    },
  })

  let 录制按钮 = 创建元素('button', {
    className: 'record-button',
    textContent: '开始录制',
    style: {
      padding: '8px 24px',
      backgroundColor: '#dc2626',
      color: '#fff',
      border: '1px solid #ef4444',
      borderRadius: '8px',
      fontWeight: 'bold',
      cursor: 'pointer',
      fontSize: '14px',
      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      outline: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
      whiteSpace: 'nowrap',
      flexShrink: '0',
    },
  })
  录制按钮.onmouseenter = (): void => {
    let 正在录制 = 判断是否正在录制()
    录制按钮.style.backgroundColor = 正在录制 ? '#6b7280' : '#ef4444'
    录制按钮.style.transform = 'translateY(-1px)'
    录制按钮.style.boxShadow = 正在录制 ? 'none' : '0 4px 12px rgba(239, 68, 68, 0.3)'
  }
  录制按钮.onmouseleave = (): void => {
    let 正在录制 = 判断是否正在录制()
    录制按钮.style.backgroundColor = 正在录制 ? '#4b5563' : '#dc2626'
    录制按钮.style.transform = 'translateY(0)'
    录制按钮.style.boxShadow = 正在录制 ? 'none' : '0 2px 4px rgba(0,0,0,0.2)'
  }

  let 插入录制按钮 = 创建工具按钮('在此处插入')
  插入录制按钮.className = 'insert-record-button'
  插入录制按钮.title = '在播放头位置插入新录制，后面的内容整体后移'
  插入录制按钮.disabled = true
  插入录制按钮.style.opacity = '0.5'
  插入录制按钮.style.cursor = 'not-allowed'

  let 选择屏幕按钮 = 创建工具按钮('选择录制屏幕')
  选择屏幕按钮.className = 'screen-button'
  选择屏幕按钮.style.marginLeft = 'auto'

  let 撤销按钮 = 创建工具按钮('撤销')
  let 重做按钮 = 创建工具按钮('重做')
  撤销按钮.title = '撤销（Ctrl+Z / Cmd+Z）'
  重做按钮.title = '重做（Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y）'
  let 切换混音器按钮 = 创建工具按钮('混音器')
  let 自动剪辑按钮 = 创建工具按钮('自动剪辑')
  let 声音归一化按钮 = 创建工具按钮('声音归一化')
  let 存储按钮 = 创建工具按钮('本地存储')
  存储按钮.className = 'storage-button'

  let 导出按钮 = 创建元素('button', {
    className: 'export-button',
    textContent: '导出原画 MP4',
    style: {
      padding: '8px 16px',
      backgroundColor: '#2563eb',
      color: '#fff',
      border: '1px solid #3b82f6',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '14px',
      outline: 'none',
      transition: 'all 0.2s',
      whiteSpace: 'nowrap',
      flexShrink: '0',
    },
  })
  导出按钮.onmouseenter = (): void => {
    导出按钮.style.backgroundColor = '#1d4ed8'
    导出按钮.style.borderColor = '#2563eb'
  }
  导出按钮.onmouseleave = (): void => {
    导出按钮.style.backgroundColor = '#2563eb'
    导出按钮.style.borderColor = '#3b82f6'
  }

  let 响应式样式 = 创建元素('style', {
    textContent: `
      .video-editor-toolbar button { min-height: 42px; white-space: nowrap; flex-shrink: 0; line-height: 1.2; }
      @media (max-width: 1150px) {
        .video-editor-toolbar { gap: 6px !important; padding: 8px !important; }
        .video-editor-toolbar button { padding: 7px 10px !important; font-size: 13px !important; }
        .video-editor-toolbar .storage-button { flex: 1 1 170px; min-width: 150px; max-width: 250px; overflow: hidden; text-overflow: ellipsis; }
      }
      @media (max-width: 820px) {
        .video-editor-toolbar { display: grid !important; grid-template-columns: repeat(6, minmax(0, 1fr)); }
        .video-editor-toolbar button { width: 100%; padding: 7px 6px !important; }
        .video-editor-toolbar .screen-button { margin-left: 0 !important; }
        .video-editor-toolbar .record-button, .video-editor-toolbar .screen-button { grid-column: span 2; }
        .video-editor-toolbar .storage-button { grid-column: span 3; min-width: 0; max-width: none; }
      }
      @media (max-width: 520px) {
        .video-editor-toolbar { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      }
    `,
  })

  for (let 按钮 of [
    录制按钮,
    插入录制按钮,
    撤销按钮,
    重做按钮,
    选择屏幕按钮,
    切换混音器按钮,
    自动剪辑按钮,
    声音归一化按钮,
    存储按钮,
    导出按钮,
  ]) {
    设置仅点击按钮(按钮)
  }
  顶部控制栏.append(
    响应式样式,
    录制按钮,
    插入录制按钮,
    撤销按钮,
    重做按钮,
    选择屏幕按钮,
    切换混音器按钮,
    自动剪辑按钮,
    声音归一化按钮,
    存储按钮,
    导出按钮,
  )

  return {
    控制栏: 顶部控制栏,
    录制按钮,
    插入录制按钮,
    选择屏幕按钮,
    撤销按钮,
    重做按钮,
    切换混音器按钮,
    自动剪辑按钮,
    声音归一化按钮,
    存储按钮,
    导出按钮,
  }
}

function 创建工具按钮(文本: string): HTMLButtonElement {
  let 按钮 = 创建元素('button', {
    textContent: 文本,
    style: {
      padding: '8px 16px',
      backgroundColor: '#2d333b',
      color: '#adbac7',
      border: '1px solid #444c56',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '14px',
      outline: 'none',
      transition: 'all 0.2s',
      whiteSpace: 'nowrap',
      flexShrink: '0',
    },
  })
  按钮.onmouseenter = (): void => {
    按钮.style.backgroundColor = '#444c56'
    按钮.style.borderColor = '#768390'
  }
  按钮.onmouseleave = (): void => {
    按钮.style.backgroundColor = '#2d333b'
    按钮.style.borderColor = '#444c56'
  }
  return 按钮
}

export function 构建编辑器主体(
  控制栏: HTMLElement,
  预览组件: HTMLElement,
  时间轴组件: HTMLElement,
  混音器组件: HTMLElement,
): { 容器: HTMLElement; 混音器包装: HTMLElement } {
  let 容器 = 创建元素('div', {
    style: {
      width: '100%',
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
      padding: '20px',
      boxSizing: 'border-box',
      background: '#121212',
      color: '#fff',
      fontFamily: "'Inter', sans-serif",
      gap: '16px',
    },
  })

  // 中部主区域
  let 中部区域 = 创建元素('div', { style: { display: 'flex', flex: '1', gap: '16px', minHeight: '0' } })

  // 左侧主体 (预览 + 时间轴)
  let 左侧主体 = 创建元素('div', {
    style: { display: 'flex', flexDirection: 'column', flex: '1', gap: '16px', minWidth: '0' },
  })

  // 预览区域
  let 预览容器 = 创建元素('div', {
    style: {
      flex: '1',
      position: 'relative',
      minHeight: '0',
      display: 'flex',
      flexDirection: 'column',
      boxSizing: 'border-box',
      backgroundColor: '#000',
      borderRadius: '12px',
      overflow: 'hidden',
    },
  })
  let 须知按钮 = 创建元素('button', {
    type: 'button',
    title: '测试版使用须知',
    style: {
      position: 'absolute',
      right: '12px',
      bottom: '12px',
      zIndex: '10',
      width: '32px',
      height: '32px',
      padding: '0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: '9999px',
      border: '1px solid #444c56',
      backgroundColor: 'rgba(26, 30, 35, 0.85)',
      color: '#adbac7',
      cursor: 'pointer',
      outline: 'none',
      transition: 'all 0.2s',
    },
  })
  须知按钮.setAttribute('aria-label', '测试版使用须知')
  须知按钮.append(创建图标('info', 16))
  设置仅点击按钮(须知按钮)
  须知按钮.onmouseenter = (): void => {
    须知按钮.style.backgroundColor = 'rgba(45, 51, 59, 0.95)'
    须知按钮.style.borderColor = '#768390'
    须知按钮.style.color = '#ffffff'
  }
  须知按钮.onmouseleave = (): void => {
    须知按钮.style.backgroundColor = 'rgba(26, 30, 35, 0.85)'
    须知按钮.style.borderColor = '#444c56'
    须知按钮.style.color = '#adbac7'
  }
  须知按钮.onclick = (): void => {
    void 显示使用须知弹窗(false)
  }
  预览容器.append(预览组件, 须知按钮)

  // 底部时间轴与混音器区域
  let 底部容器 = 创建元素('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px', flexShrink: '0' } })

  时间轴组件.style.height = '200px'

  let 混音器包装 = 创建元素('div', { style: { display: 'none' } })
  混音器包装.append(混音器组件)

  底部容器.append(时间轴组件, 混音器包装)
  左侧主体.append(预览容器, 底部容器)
  中部区域.append(左侧主体)

  容器.append(控制栏, 中部区域)
  return { 容器, 混音器包装 }
}

export function 重置选择屏幕按钮(按钮: HTMLButtonElement | undefined): void {
  if (按钮 === undefined) return
  按钮.textContent = '选择录制屏幕'
  按钮.style.backgroundColor = '#2d333b'
  按钮.style.color = '#adbac7'
}

export type 录制按钮状态 = { 类型: '录制中'; 模式: 录制模式 } | { 类型: '空闲'; 时长: number; 播放头: number }

let 末尾容差秒数 = 0.05

export function 设置录制按钮状态(按钮集: 控制栏按钮集合 | null, 状态: 录制按钮状态): void {
  if (按钮集 === null) return
  let { 录制按钮, 插入录制按钮 } = 按钮集
  let 文本: string
  let 提示: string
  let 允许插入: boolean
  switch (状态.类型) {
    case '录制中':
      switch (状态.模式) {
        case '续录':
          文本 = '暂停录制'
          break
        case '插入':
          文本 = '结束插入'
          break
      }
      提示 = 文本
      允许插入 = false
      break
    case '空闲':
      if (状态.时长 <= 0) {
        文本 = '开始录制'
        提示 = '开始录制新的视频'
        允许插入 = false
      } else if (状态.播放头 >= 状态.时长 - 末尾容差秒数) {
        文本 = '继续录制'
        提示 = '从视频末尾继续录制'
        允许插入 = false
      } else {
        文本 = '从此处重录'
        提示 = '截断播放头之后的内容并从这里重新录制'
        允许插入 = true
      }
      break
  }
  let 正在录制 = 状态.类型 === '录制中'
  录制按钮.disabled = false
  录制按钮.textContent = 文本
  录制按钮.title = 提示
  录制按钮.style.backgroundColor = 正在录制 ? '#4b5563' : '#dc2626'
  录制按钮.style.borderColor = 正在录制 ? '#6b7280' : '#ef4444'
  录制按钮.style.animation = 正在录制 ? 'pulse 1.5s infinite' : 'none'
  录制按钮.style.boxShadow = 正在录制 ? 'none' : '0 2px 4px rgba(0,0,0,0.2)'
  插入录制按钮.disabled = 允许插入 === false
  插入录制按钮.style.opacity = 允许插入 ? '1' : '0.5'
  插入录制按钮.style.cursor = 允许插入 ? 'pointer' : 'not-allowed'
}
