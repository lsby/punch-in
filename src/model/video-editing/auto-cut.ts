import { z } from 'zod'
import { 视频范围 } from './video-regions'

export let 自动剪辑配置Schema = z
  .object({
    低音量百分比: z.number().finite().min(0, '音量百分比不能小于 0').max(100, '音量百分比不能超过 100'),
    低音量持续秒数: z.number().finite().nonnegative('低音量持续时间不能小于 0'),
    缓冲秒数: z.number().finite().nonnegative('缓冲时间不能小于 0'),
    短声音前后低音量秒数: z.number().finite().nonnegative('前后低音量时间不能小于 0'),
    短声音秒数: z.number().finite().nonnegative('短声音时间不能小于 0'),
  })
  .strict()

export type 自动剪辑配置 = z.infer<typeof 自动剪辑配置Schema>

export function 计算匹配片段(时长: number, 峰值: number[], 样本率: number, 配置: 自动剪辑配置): 视频范围[] {
  z.number().finite().nonnegative().parse(时长)
  z.number().finite().positive().parse(样本率)
  z.array(z.number().finite().nonnegative()).parse(峰值)
  let 规则 = 自动剪辑配置Schema.parse(配置)
  if (时长 === 0 || 峰值.length === 0) return []

  let 最大音量 = 0
  for (let 音量 of 峰值) 最大音量 = Math.max(最大音量, 音量)
  let 音量阈值 = (最大音量 * 规则.低音量百分比) / 100
  let 低音量区域: { start: number; end: number }[] = []
  let 开始索引: number | null = null
  for (let [索引, 音量] of 峰值.entries()) {
    // 全静音录制在正阈值下全部视为低音量；阈值为零时不匹配。
    let 是否低音量 = 规则.低音量百分比 > 0 && (最大音量 === 0 || 音量 < 音量阈值)
    if (是否低音量) {
      if (开始索引 === null) 开始索引 = 索引
    } else if (开始索引 !== null) {
      低音量区域.push({ start: 开始索引, end: 索引 })
      开始索引 = null
    }
  }
  if (开始索引 !== null) 低音量区域.push({ start: 开始索引, end: 峰值.length })
  // 区域边界保留为样本索引，避免时间相减的浮点误差改变阈值判断。

  let 合并后区域: 视频范围[] = []
  for (let [索引, 区域] of 低音量区域.entries()) {
    let 前一区域 = 低音量区域[索引 - 1]
    let 上一合并区域 = 合并后区域.at(-1)
    // 用原始的连续低音量长度判断两侧，避免多次合并把短间隔累积成长间隔。
    if (
      规则.短声音秒数 > 0 &&
      前一区域 !== undefined &&
      上一合并区域 !== undefined &&
      (区域.start - 前一区域.end) / 样本率 < 规则.短声音秒数 &&
      (前一区域.end - 前一区域.start) / 样本率 >= 规则.短声音前后低音量秒数 &&
      (区域.end - 区域.start) / 样本率 >= 规则.短声音前后低音量秒数
    ) {
      上一合并区域.end = 区域.end
    } else {
      合并后区域.push({ ...区域 })
    }
  }

  let 去除区域: 视频范围[] = []
  for (let 区域 of 合并后区域) {
    let 开始时间 = Math.min(时长, 区域.start / 样本率)
    let 结束时间 = 区域.end === 峰值.length ? 时长 : Math.min(时长, 区域.end / 样本率)
    if ((区域.end - 区域.start) / 样本率 <= 规则.低音量持续秒数) continue
    // 只有衔接声音的位置需要缓冲，视频起点和终点直接去除至边界。
    let start = 开始时间 === 0 ? 0 : 开始时间 + 规则.缓冲秒数
    let end = 结束时间 === 时长 ? 时长 : 结束时间 - 规则.缓冲秒数
    if (start < end) 去除区域.push({ start, end })
  }
  return 去除区域
}
