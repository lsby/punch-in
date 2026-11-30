import { 视频录制器 } from './video-editor-recorder'
import { 视频本地存储 } from './video-storage'
import { 格式化字节数, 格式化时长, 计算可录制秒数 } from './video-storage-panel'

export class 视频存储状态 {
  private 正在执行空间保护 = false
  private 已提示空间不足 = false
  public constructor(
    private 本地存储: 视频本地存储,
    private 录制器: 视频录制器,
  ) {}

  public async 刷新(
    按钮: HTMLButtonElement | undefined,
    已选择屏幕: () => boolean,
    暂停后命令: () => void,
  ): Promise<void> {
    if (按钮 === undefined) return
    try {
      let 统计 = await this.本地存储.获得统计()
      if (已选择屏幕() === false) {
        按钮.textContent = `本地 ${格式化字节数(统计.录制字节数)} · 尚未选择屏幕`
        按钮.title = 按钮.textContent
        return
      }
      let 可录秒数 = 计算可录制秒数(统计, this.录制器.获得预计每秒字节数())
      按钮.textContent = `本地 ${格式化字节数(统计.录制字节数)} · 可录 ${格式化时长(可录秒数)}`
      按钮.title = 按钮.textContent
      if (this.录制器.是否正在录制() && 可录秒数 <= 120 && this.正在执行空间保护 === false) {
        this.正在执行空间保护 = true
        try {
          alert('本地存储空间预计不足 2 分钟，录制将安全暂停')
          await this.录制器.停止()
          暂停后命令()
        } finally {
          this.正在执行空间保护 = false
        }
      } else if (this.录制器.是否正在录制() && 可录秒数 <= 600 && this.已提示空间不足 === false) {
        this.已提示空间不足 = true
        alert('本地存储空间预计不足 10 分钟，请及时暂停并清理或导出录制')
      } else if (可录秒数 > 600) this.已提示空间不足 = false
    } catch (错误) {
      按钮.textContent = '本地存储状态不可用'
      console.error('读取本地存储状态失败', 错误)
    }
  }
}
