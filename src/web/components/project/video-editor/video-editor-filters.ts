import { 视频编辑滤镜 } from '../../../../model/video-editing/video-filters'
import { 显示编辑处理 } from './video-editor-feedback'
import { 编辑器状态 } from './video-editor-history'
import { 分析归一化 } from './video-normalize-audio'
import { 视频本地存储 } from './video-storage'

export async function 计算并保存滤镜(
  存储: 视频本地存储,
  状态: 编辑器状态,
  更新进度?: (文本: string) => void,
): Promise<编辑器状态> {
  return await 显示编辑处理(
    状态.滤镜状态.归一化开启 ? '正在更新剪辑与声音归一化…' : '正在更新剪辑…',
    async (报告进度): Promise<编辑器状态> => {
      let 滤镜 = new 视频编辑滤镜(状态.滤镜状态)
      let 时长 = 状态.切片列表.reduce((结束, 片段) => Math.max(结束, 片段.start + 片段.duration), 0)
      let 区域列表 = 滤镜.计算区域(时长, 状态.实时波形数据)
      let 音量调整 = 状态.滤镜状态.归一化开启 ? await 分析归一化(状态.切片列表, 区域列表, 报告进度) : []
      await 存储.保存时间轴(状态.切片列表, 状态.实时波形数据, 区域列表, 音量调整, 状态.滤镜状态)
      return { ...状态, 区域列表, 音量调整 }
    },
    更新进度,
  )
}

// 串行提交完整的区域与增益结果，避免旧分析覆盖后续编辑。
export class 视频滤镜计算 {
  private 任务: Promise<void> | null = null

  public 正在运行(): boolean {
    return this.任务 !== null
  }

  public async 运行(命令: () => Promise<void>): Promise<void> {
    if (this.任务 !== null) throw new Error('请等待当前滤镜计算完成')
    let 任务 = Promise.resolve().then(命令)
    this.任务 = 任务
    try {
      await 任务
    } finally {
      if (this.任务 === 任务) this.任务 = null
    }
  }

  public async 等待(): Promise<void> {
    if (this.任务 !== null) await this.任务
  }
}
