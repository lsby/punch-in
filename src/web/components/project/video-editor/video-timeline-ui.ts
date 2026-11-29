import { 创建元素 } from '../../../global/tools/create-element'
import { 创建图标 } from '../../general/base/icon'

export type 时间轴UI元素 = {
  容器: HTMLElement
  轨道容器: HTMLElement
  内容层: HTMLElement
  交互层: HTMLElement
  画布容器: HTMLElement
  刻度尺画布: HTMLCanvasElement
  波形画布: HTMLCanvasElement
  播放头元素: HTMLElement
  分割按钮: HTMLButtonElement
  波形加载遮罩: HTMLElement
  预览窗: HTMLElement
  预览画布: HTMLCanvasElement
  预览时间标签: HTMLElement
  预览分贝标签: HTMLElement
}

export function 构建时间轴UI(shadow: ShadowRoot): 时间轴UI元素 {
  let 容器 = 创建元素('div', {
    style: {
      width: '100%',
      height: '100%',
      backgroundColor: '#16191d',
      display: 'flex',
      flexDirection: 'column',
      border: '1px solid #333',
      borderRadius: '12px',
      fontFamily: "'Inter', sans-serif",
      userSelect: 'none',
      webkitUserSelect: 'none',
      position: 'relative',
    },
  })

  let 轨道容器 = 创建元素('div', {
    style: {
      flex: '1',
      width: '100%',
      position: 'relative',
      overflowX: 'auto',
      overflowY: 'hidden',
      backgroundColor: '#0f1115',
      backgroundImage:
        'linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)',
      backgroundSize: '20px 20px',
    },
  })

  let 内容层 = 创建元素('div', { style: { position: 'absolute', top: '0', left: '0', height: '100%', width: '0px' } })

  let 交互层 = 创建元素('div', {
    style: {
      position: 'absolute',
      top: '32px',
      left: '0',
      height: 'calc(100% - 32px)',
      width: '0px',
      cursor: 'pointer',
    },
  })

  let 画布容器 = 创建元素('div', {
    style: {
      position: 'sticky',
      top: '0',
      left: '0',
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      pointerEvents: 'none',
    },
  })

  let 刻度尺画布 = 创建元素('canvas', {
    style: { width: '100%', height: '32px', borderBottom: '1px solid #333', backgroundColor: '#1a1e23' },
  })

  let 波形包裹器 = 创建元素('div', { style: { flex: '1', position: 'relative', width: '100%' } })
  let 波形画布 = 创建元素('canvas', {
    style: { width: '100%', height: '100%', backgroundColor: 'rgba(79, 70, 229, 0.02)' },
  })

  let 播放头元素 = 创建元素('div', {
    style: {
      position: 'absolute',
      top: '0',
      bottom: '0',
      width: '2px',
      left: '-1px',
      transform: 'translateX(0px)',
      zIndex: '10',
      pointerEvents: 'none',
    },
  })

  let 播放头线 = 创建元素('div', {
    style: { width: '100%', height: '100%', backgroundColor: '#ef4444', boxShadow: '0 0 8px rgba(239, 68, 68, 0.6)' },
  })

  let 播放头顶 = 创建元素('div', {
    style: {
      position: 'absolute',
      top: '0',
      left: '50%',
      transform: 'translateX(-50%)',
      width: '12px',
      height: '12px',
      backgroundColor: '#ef4444',
      clipPath: 'polygon(0 0, 100% 0, 100% 60%, 50% 100%, 0 60%)',
    },
  })

  播放头元素.append(播放头线, 播放头顶)

  let 分割按钮 = 创建元素('button', {
    className: 'timeline-split-button',
    type: 'button',
    title: '在播放头处分割',
    disabled: true,
    style: {
      position: 'absolute',
      top: 'calc(50% + 16px)',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '24px',
      height: '44px',
      borderRadius: '999px',
      border: '1px solid var(--错误前景)',
      backgroundColor: 'var(--错误颜色)',
      color: '#fff',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '0',
      zIndex: '10',
      boxShadow: '0 3px 10px var(--深阴影颜色)',
    },
  })
  分割按钮.setAttribute('aria-label', '在播放头处分割')
  let 剪刀图标 = 创建图标('scissors', 16)
  剪刀图标.style.transform = 'rotate(-90deg)'
  分割按钮.append(剪刀图标)

  波形包裹器.append(波形画布)
  画布容器.append(刻度尺画布, 波形包裹器, 播放头元素)

  内容层.append(交互层)
  轨道容器.append(内容层, 画布容器)

  let 波形加载遮罩 = 创建元素('div', {
    style: {
      position: 'absolute',
      top: '0',
      left: '0',
      right: '0',
      bottom: '0',
      backgroundColor: 'rgba(15, 17, 21, 0.9)',
      display: 'none',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: '1000',
      backdropFilter: 'blur(8px)',
      color: '#818cf8',
      gap: '12px',
      fontSize: '14px',
      fontWeight: '500',
      borderRadius: '12px',
    },
  })

  let 加载动画 = 创建元素('div', {
    style: {
      width: '24px',
      height: '24px',
      border: '2px solid rgba(129, 140, 248, 0.1)',
      borderTopColor: '#818cf8',
      borderRadius: '50%',
      animation: 'spin 0.8s linear infinite',
    },
  })

  let 加载文字 = 创建元素('span', { textContent: '正在解析音频波形...' })
  波形加载遮罩.append(加载动画, 加载文字)

  let 全局样式 = 创建元素('style', {
    textContent: `
      .timeline-split-button { cursor: pointer; opacity: 0; pointer-events: none; transition: background-color 120ms; }
      .timeline-split-button[data-near-playhead='true'], .timeline-split-button:focus-visible { opacity: 1; pointer-events: auto; }
      .timeline-split-button:hover:enabled { background-color: var(--错误前景) !important; }
      .timeline-split-button:focus-visible { outline: 2px solid var(--文字颜色); outline-offset: 3px; }
      .timeline-split-button:disabled { cursor: default; }
      @media (hover: none) {
        .timeline-split-button { opacity: 1; pointer-events: auto; }
      }
      @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }

      ::-webkit-scrollbar {
        height: 10px;
        width: 10px;
      }
      ::-webkit-scrollbar-track {
        background: #0f1115;
        border-top: 1px solid #1f2228;
      }
      ::-webkit-scrollbar-thumb {
        background: #3a3f4a;
        border-radius: 5px;
        border: 2px solid #0f1115;
      }
      ::-webkit-scrollbar-thumb:hover {
        background: #4f5665;
      }
    `,
  })

  shadow.append(全局样式)

  let 预览窗 = 创建元素('div', {
    style: {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '182px',
      maxWidth: 'calc(100% - 16px)',
      display: 'none',
      flexDirection: 'column',
      alignItems: 'center',
      pointerEvents: 'none',
      zIndex: '1000',
      filter: 'drop-shadow(0 12px 24px rgba(0, 0, 0, 0.5))',
    },
  })

  let 预览框 = 创建元素('div', {
    style: {
      border: '1px solid rgba(255, 255, 255, 0.15)',
      borderRadius: '12px',
      overflow: 'hidden',
      backgroundColor: 'rgba(20, 23, 28, 0.8)',
      backdropFilter: 'blur(16px)',
      position: 'relative',
      width: '100%',
      boxSizing: 'border-box',
      aspectRatio: '180 / 101',
      maxHeight: 'calc(100dvh - 32px)',
      display: 'flex',
      flexDirection: 'column',
    },
  })

  let 预览画布 = 创建元素('canvas', {
    width: 180,
    height: 101,
    style: { width: '100%', height: '100%', display: 'block', backgroundColor: '#000' },
  })

  let 预览标签容器 = 创建元素('div', {
    style: {
      position: 'absolute',
      top: '0',
      left: '0',
      right: '0',
      bottom: '0',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '8px',
      background:
        'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, transparent 20%, transparent 80%, rgba(0,0,0,0.6) 100%)',
      pointerEvents: 'none',
    },
  })

  let 预览分贝标签 = 创建元素('div', {
    style: {
      alignSelf: 'center',
      backgroundColor: 'rgba(79, 70, 229, 0.85)',
      color: '#fff',
      padding: '3px 8px',
      borderRadius: '6px',
      fontSize: '11px',
      fontWeight: '600',
      fontFamily: "'JetBrains Mono', monospace",
      letterSpacing: '0.2px',
      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
    },
  })

  let 预览时间标签 = 创建元素('div', {
    style: {
      alignSelf: 'center',
      backgroundColor: 'rgba(15, 17, 21, 0.85)',
      color: '#fff',
      padding: '3px 10px',
      borderRadius: '20px',
      fontSize: '12px',
      fontWeight: '700',
      fontFamily: "'JetBrains Mono', monospace",
      letterSpacing: '0.5px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
    },
  })

  let 预览箭头 = 创建元素('div', {
    style: {
      width: '0',
      height: '0',
      borderLeft: '8px solid transparent',
      borderRight: '8px solid transparent',
      borderTop: '8px solid rgba(20, 23, 28, 0.8)',
      marginTop: '-1px',
      filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.2))',
    },
  })

  预览标签容器.append(预览分贝标签, 预览时间标签)
  预览框.append(预览画布, 预览标签容器)
  预览窗.append(预览框, 预览箭头)

  容器.append(轨道容器, 分割按钮, 波形加载遮罩, 预览窗)
  shadow.append(容器)

  return {
    容器,
    轨道容器,
    内容层,
    交互层,
    画布容器,
    刻度尺画布,
    波形画布,
    播放头元素,
    分割按钮,
    波形加载遮罩,
    预览窗,
    预览画布,
    预览时间标签,
    预览分贝标签,
  }
}
