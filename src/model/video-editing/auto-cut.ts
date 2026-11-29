import { z } from 'zod'
import { 视频范围 } from './video-regions'

export let 自动剪辑配置Schema = z
  .object({
    低音量百分比: z.number().finite().min(0, '音量百分比不能小于 0').max(100, '音量百分比不能超过 100'),
    低音量持续秒数: z.number().finite().nonnegative('低音量持续时间不能小于 0'),
    缓冲秒数: z.number().finite().nonnegative('缓冲时间不能小于 0'),
    孤立间隔秒数: z.number().finite().nonnegative('孤立间隔不能小于 0'),
    孤立区域秒数: z.number().finite().nonnegative('孤立区域时长不能小于 0'),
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
  type 样本区域 = { start: number; end: number; 低音: boolean }
  // 使用样本索引比较时长，避免时间相减的浮点误差改变阈值判断。
  let 区域列表: 样本区域[] = []
  for (let [索引, 音量] of 峰值.entries()) {
    // 全静音录制在正阈值下全部视为低音区；阈值为零时不匹配。
    let 低音 = 规则.低音量百分比 > 0 && (最大音量 === 0 || 音量 < 音量阈值)
    let 上一区域 = 区域列表.at(-1)
    if (上一区域 !== undefined && 上一区域.低音 === 低音) {
      上一区域.end = 索引 + 1
    } else {
      区域列表.push({ start: 索引, end: 索引 + 1, 低音 })
    }
  }

  type 待去除区域 = { start: number; end: number; 开头缓冲样本数: number; 结尾缓冲样本数: number }
  let 待去除列表: 待去除区域[] = []
  for (let [索引, 区域] of 区域列表.entries()) {
    let 前一区域 = 区域列表[索引 - 1]
    let 后一区域 = 区域列表[索引 + 1]
    // 孤立与否始终按原始区域判断，录制边界缺少邻居时不视为孤立。
    let 孤立 =
      规则.孤立区域秒数 > 0 &&
      (区域.end - 区域.start) / 样本率 < 规则.孤立区域秒数 &&
      前一区域 !== undefined &&
      后一区域 !== undefined &&
      (前一区域.end - 前一区域.start) / 样本率 >= 规则.孤立间隔秒数 &&
      (后一区域.end - 后一区域.start) / 样本率 >= 规则.孤立间隔秒数
    let 去除 = 区域.低音 ? 孤立 === false && (区域.end - 区域.start) / 样本率 > 规则.低音量持续秒数 : 孤立
    if (去除 === false) continue
    let 上一去除区域 = 待去除列表.at(-1)
    if (上一去除区域 !== undefined && 上一去除区域.end === 区域.start) {
      上一去除区域.end = 区域.end
      上一去除区域.结尾缓冲样本数 = 区域.低音 ? 区域.end - 区域.start : 0
    } else {
      待去除列表.push({
        start: 区域.start,
        end: 区域.end,
        开头缓冲样本数: 区域.低音 ? 区域.end - 区域.start : 0,
        结尾缓冲样本数: 区域.低音 ? 区域.end - 区域.start : 0,
      })
    }
  }

  let 去除区域: 视频范围[] = []
  for (let 区域 of 待去除列表) {
    let 开始时间 = Math.min(时长, 区域.start / 样本率)
    let 结束时间 = 区域.end === 峰值.length ? 时长 : Math.min(时长, 区域.end / 样本率)
    // 合并相邻的去除区域后，仅在低音切口留缓冲，并限制在低音区内，避免保留已判定去除的声音。
    let start = 开始时间 > 0 ? 开始时间 + Math.min(规则.缓冲秒数, 区域.开头缓冲样本数 / 样本率) : 开始时间
    let end = 结束时间 < 时长 ? 结束时间 - Math.min(规则.缓冲秒数, 区域.结尾缓冲样本数 / 样本率) : 结束时间
    if (start < end) 去除区域.push({ start, end })
  }
  return 去除区域
}
