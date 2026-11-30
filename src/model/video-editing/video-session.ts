import { z } from 'zod'
import { 音量调整列表Schema } from './audio-normalization'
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
let 版本2清单基础Schema = 旧会话清单Schema.extend({ 版本: z.literal(2), 区域列表: 视频区域列表Schema }).strict()
let 版本3清单基础Schema = 版本2清单基础Schema.extend({ 版本: z.literal(3), 音量调整: 音量调整列表Schema })

function 校验清单时长(
  清单: z.infer<typeof 版本2清单基础Schema> | z.infer<typeof 版本3清单基础Schema>,
  上下文: z.RefinementCtx,
): void {
  let 时长 = Math.max(0, ...清单.片段列表.map((片段) => 片段.start + 片段.duration))
  if ((清单.区域列表.at(-1)?.end ?? 0) !== 时长) {
    上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['区域列表'], message: '视频区域必须完整覆盖片段时长' })
  }
  if (清单.进行中片段 !== undefined && 清单.进行中片段.start > 时长) {
    上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['进行中片段', 'start'], message: '录制起点超出视频时长' })
  }
  if (清单.版本 === 3 && 清单.音量调整.some((调整) => 调整.end > 时长)) {
    上下文.addIssue({ code: z.ZodIssueCode.custom, path: ['音量调整'], message: '音量调整超出视频时长' })
  }
}

export let 版本2会话清单Schema = 版本2清单基础Schema.superRefine(校验清单时长)
export let 会话清单Schema = 版本3清单基础Schema.superRefine(校验清单时长)

export type 录制会话清单 = z.infer<typeof 会话清单Schema>

export function 创建空录制会话(会话ID: string, 时间: number): 录制会话清单 {
  return {
    版本: 3,
    会话ID,
    创建时间: 时间,
    更新时间: 时间,
    已导出: false,
    片段列表: [],
    实时波形数据: [],
    区域列表: [],
    音量调整: [],
  }
}
