import { 获得平滑增益, 音量调整 } from '../../../../model/video-editing/audio-normalization'

export function 计算显示峰值(峰值: number, 索引: number, 调整: 音量调整[], 录制起点: number | null): number {
  let 时间 = (索引 + 0.5) / 100
  let 增益 = 录制起点 !== null && 时间 >= 录制起点 ? 1 : 获得平滑增益(调整, 时间)
  return Math.min(1, 峰值 * 增益)
}

export function 计算显示最大峰值(峰值: number[] | null, 调整: 音量调整[], 录制起点: number | null): number {
  let 最大 = 0
  for (let [索引, 值] of (峰值 ?? []).entries()) 最大 = Math.max(最大, 计算显示峰值(值, 索引, 调整, 录制起点))
  return 最大
}
