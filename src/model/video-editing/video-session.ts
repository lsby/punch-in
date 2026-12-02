import { z } from 'zod'
import { 音量调整列表Schema } from './audio-normalization'
import { 创建空滤镜状态, 滤镜状态Schema } from './video-filters'
import { 视频区域列表Schema } from './video-regions'

let 时间轴误差 = 0.000_001

let 持久视频片段Schema = z
  .object({
    id: z.string(),
    会话ID: z.string(),
    文件名: z.string(),
    start: z.number().finite().nonnegative(),
    duration: z.number().finite().nonnegative(),
    源起点: z.number().finite().nonnegative(),
    字节数: z.number().int().nonnegative(),
  })
  .strict()
let 进行中片段Schema = z
  .object({
    id: z.string(),
    文件名: z.string(),
    start: z.number().finite().nonnegative(),
    开始时间: z.number().finite(),
    模式: z.enum(['续录', '插入']),
  })
  .strict()
export let 会话清单Schema = z
  .object({
    版本: z.literal(5),
    会话ID: z.string(),
    创建时间: z.number().finite(),
    更新时间: z.number().finite(),
    已导出: z.boolean(),
    片段列表: z.array(持久视频片段Schema),
    实时波形数据: z.array(z.number().finite().nonnegative()),
    进行中片段: 进行中片段Schema.optional(),
    区域列表: 视频区域列表Schema,
    音量调整: 音量调整列表Schema,
    滤镜状态: 滤镜状态Schema,
  })
  .strict()
  .superRefine((清单, 上下文) => {
    let 时长 = Math.max(0, ...清单.片段列表.map((片段) => 片段.start + 片段.duration))
    let 上一结束 = 0
    for (let [索引, 片段] of 清单.片段列表.entries()) {
      if (Math.abs(片段.start - 上一结束) > 时间轴误差) {
        上下文.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['片段列表', 索引, 'start'],
          message: '视频片段必须在时间轴上首尾相接',
        })
      }
      上一结束 = 片段.start + 片段.duration
    }
    if ((清单.区域列表.at(-1)?.end ?? 0) !== 时长) {
      上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['区域列表'], message: '视频区域必须完整覆盖片段时长' })
    }
    if (清单.进行中片段 !== undefined && 清单.进行中片段.start > 时长) {
      上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['进行中片段', 'start'], message: '录制起点超出视频时长' })
    }
    if (清单.音量调整.some((调整) => 调整.end > 时长)) {
      上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['音量调整'], message: '音量调整超出视频时长' })
    }
    if (清单.滤镜状态.归一化开启 === false && 清单.音量调整.length > 0) {
      上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['音量调整'], message: '声音归一化关闭时不能保存音量调整' })
    }
    for (let [索引, 操作] of 清单.滤镜状态.手动操作.entries()) {
      let 结束: number
      switch (操作.类型) {
        case '分割':
          结束 = 操作.时间
          break
        case '显隐':
          结束 = 操作.end
          break
      }
      if (结束 > 时长) {
        上下文.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['滤镜状态', '手动操作', 索引],
          message: '手动剪辑操作超出视频时长',
        })
      }
    }
  })

export type 录制会话清单 = z.infer<typeof 会话清单Schema>

export function 创建空录制会话(会话ID: string, 时间: number): 录制会话清单 {
  return 会话清单Schema.parse({
    版本: 5,
    会话ID,
    创建时间: 时间,
    更新时间: 时间,
    已导出: false,
    片段列表: [],
    实时波形数据: [],
    区域列表: [],
    音量调整: [],
    滤镜状态: 创建空滤镜状态(),
  })
}
