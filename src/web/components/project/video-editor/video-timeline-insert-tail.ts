import { 创建元素 } from '../../../global/tools/create-element'
import { 格式化时间 } from './video-timeline-utils'

/**
 * 插入录制期间, 时间轴只绘制插入点之前的内容和新录制.
 * 这个占位块跟在新录制末尾, 提示插入点之后的内容仍然保留, 停止录制后会接回.
 */
export class 插入尾部占位 {
  private 元素 = 创建元素('div', {
    style: {
      position: 'absolute',
      top: '8px',
      bottom: '8px',
      width: '168px',
      display: 'none',
      flexDirection: 'column',
      justifyContent: 'center',
      gap: '4px',
      padding: '0 12px',
      boxSizing: 'border-box',
      border: '1px dashed #768390',
      borderRadius: '8px',
      backgroundColor: 'rgba(118, 131, 144, 0.15)',
      color: '#adbac7',
      fontSize: '12px',
      lineHeight: '1.4',
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
    },
  })
  private 时长标签 = 创建元素('div', { style: { fontWeight: 'bold', color: '#cdd9e5' } })
  private 时长: number | null = null

  public constructor() {
    this.元素.append(this.时长标签, 创建元素('div', { textContent: '停止录制后接回' }))
  }

  public 获得元素(): HTMLElement {
    return this.元素
  }

  public 设置时长(时长: number | null): void {
    this.时长 = 时长
    this.时长标签.textContent = 时长 === null ? '' : `后续内容 ${格式化时间(时长)}`
    this.元素.style.display = 时长 === null ? 'none' : 'flex'
  }

  public 定位(左边距: number): void {
    if (this.时长 === null) return
    this.元素.style.left = `${左边距 + 8}px`
  }
}
