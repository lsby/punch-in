import { z } from 'zod'
import { 音量调整 } from './audio-normalization'

export type 时间轴片段 = { start: number; duration: number; 源起点: number }

let 非负时间Schema = z.number().finite().nonnegative()

export function 计算时间轴时长(片段列表: 时间轴片段[]): number {
  return 片段列表.reduce((结束, 片段) => Math.max(结束, 片段.start + 片段.duration), 0)
}

/**
 * 在插入点把所在片段切成前后两段, 新片段放在中间, 插入点之后的片段整体后移.
 * 切开的后半段沿用同一个录制文件, 通过源起点从切分位置继续投射.
 */
export function 插入时间轴片段<片段类型 extends 时间轴片段>(
  片段列表: 片段类型[],
  插入点: number,
  新片段: 片段类型,
): 片段类型[] {
  非负时间Schema.parse(插入点)
  if (插入点 > 计算时间轴时长(片段列表)) throw new Error('插入点超出视频时长')
  if (新片段.start !== 插入点) throw new Error('插入片段的起点必须等于插入点')
  let 后移 = 新片段.duration
  let 结果: 片段类型[] = []
  let 已插入 = false
  for (let 片段 of 片段列表) {
    let 结束 = 片段.start + 片段.duration
    if (结束 <= 插入点) {
      结果.push(片段)
      continue
    }
    if (已插入 === false && 片段.start >= 插入点) {
      结果.push(新片段)
      已插入 = true
    }
    if (片段.start >= 插入点) {
      结果.push({ ...片段, start: 片段.start + 后移 })
      continue
    }
    let 前段时长 = 插入点 - 片段.start
    结果.push({ ...片段, duration: 前段时长 })
    结果.push(新片段)
    已插入 = true
    结果.push({ ...片段, start: 插入点 + 后移, duration: 结束 - 插入点, 源起点: 片段.源起点 + 前段时长 })
  }
  if (已插入 === false) 结果.push(新片段)
  return 结果
}

export function 插入波形(波形: number[], 插入点: number, 新波形: number[], 采样率: number): number[] {
  非负时间Schema.parse(插入点)
  let 插入索引 = Math.floor(插入点 * 采样率)
  if (插入索引 > 波形.length) throw new Error('插入点超出波形长度')
  return [...波形.slice(0, 插入索引), ...新波形, ...波形.slice(插入索引)]
}

export function 插入时移音量调整(调整列表: 音量调整[], 插入点: number, 时长: number): 音量调整[] {
  非负时间Schema.parse(插入点)
  非负时间Schema.parse(时长)
  return 调整列表.flatMap((调整): 音量调整[] => {
    if (调整.end <= 插入点) return [调整]
    if (调整.start >= 插入点) return [{ ...调整, start: 调整.start + 时长, end: 调整.end + 时长 }]
    return [
      { ...调整, end: 插入点 },
      { ...调整, start: 插入点 + 时长, end: 调整.end + 时长 },
    ]
  })
}
