import { 视频范围 } from '../../../../model/video-editing/video-regions'
import { 控制栏按钮集合 } from './video-editor-ui'
import { 视频预览组件 } from './video-preview'

export class 视频剪辑试听 {
  private 试听完整版 = false
  private 排除片段: 视频范围[] = []
  private 预览: 视频预览组件 | null = null

  public constructor(
    private 按钮: Pick<控制栏按钮集合, '恢复剪辑按钮' | '剪辑试听按钮'>,
    是否忙碌: () => boolean,
    恢复剪辑命令: () => Promise<void>,
  ) {
    按钮.恢复剪辑按钮.onclick = async (): Promise<void> => {
      if (是否忙碌()) return
      try {
        await 恢复剪辑命令()
      } catch (错误) {
        alert(`恢复剪辑失败：${String(错误)}`)
      }
    }
    按钮.剪辑试听按钮.onclick = (): void => {
      if (是否忙碌()) return
      this.试听完整版 = this.试听完整版 === false
      this.应用试听()
    }
  }

  public 同步(排除片段: 视频范围[], 预览: 视频预览组件 | null): void {
    this.排除片段 = 排除片段
    this.预览 = 预览
    if (排除片段.length === 0) this.试听完整版 = false
    this.按钮.恢复剪辑按钮.disabled = 排除片段.length === 0
    this.按钮.剪辑试听按钮.hidden = 排除片段.length === 0
    this.应用试听()
  }

  private 应用试听(): void {
    this.预览?.设置排除片段(this.试听完整版 ? [] : this.排除片段)
    this.按钮.剪辑试听按钮.textContent = this.试听完整版 ? '试听剪辑版' : '试听完整版'
    this.按钮.剪辑试听按钮.setAttribute('aria-pressed', String(this.试听完整版))
  }
}
