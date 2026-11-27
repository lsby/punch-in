import { z } from 'zod'
import { 视频区域列表Schema } from './video-regions'

let 持久视频片段Schema = z.object({
  id: z.string(),
  会话ID: z.string(),
  文件名: z.string(),
  start: z.number().finite().nonnegative(),
  duration: z.number().finite().nonnegative(),
  字节数: z.number().int().nonnegative(),
})
let 进行中片段Schema = z.object({
  id: z.string(),
  文件名: z.string(),
  start: z.number().finite().nonnegative(),
  开始时间: z.number(),
})
export let 旧会话清单Schema = z.object({
  版本: z.literal(1),
  会话ID: z.string(),
  创建时间: z.number(),
  更新时间: z.number(),
  已导出: z.boolean(),
  片段列表: z.array(持久视频片段Schema),
  实时波形数据: z.array(z.number().finite().nonnegative()),
  进行中片段: 进行中片段Schema.optional(),
})
export let 会话清单Schema = 旧会话清单Schema
  .extend({ 版本: z.literal(2), 区域列表: 视频区域列表Schema })
  .strict()
  .superRefine((清单, 上下文) => {
    let 时长 = Math.max(0, ...清单.片段列表.map((片段) => 片段.start + 片段.duration))
    if ((清单.区域列表.at(-1)?.end ?? 0) !== 时长) {
      上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['区域列表'], message: '视频区域必须完整覆盖片段时长' })
    }
    if (清单.进行中片段 !== undefined && 清单.进行中片段.start > 时长) {
      上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['进行中片段', 'start'], message: '录制起点超出视频时长' })
    }
  })

export type 录制会话清单 = z.infer<typeof 会话清单Schema>

export function 创建空录制会话(会话ID: string, 时间: number): 录制会话清单 {
  return {
    版本: 2,
    会话ID,
    创建时间: 时间,
    更新时间: 时间,
    已导出: false,
    片段列表: [],
    实时波形数据: [],
    区域列表: [],
  }
}
