import { z } from 'zod'

export let 视频范围Schema = z
  .object({ start: z.number().finite().nonnegative(), end: z.number().finite().nonnegative() })
  .strict()
  .refine((范围) => 范围.end > 范围.start, '区域结束时间必须大于开始时间')
export let 视频区域Schema = z
  .object({ start: z.number().finite().nonnegative(), end: z.number().finite().nonnegative(), 保留: z.boolean() })
  .strict()
  .refine((区域) => 区域.end > 区域.start, '区域结束时间必须大于开始时间')
export let 视频区域列表Schema = z.array(视频区域Schema).superRefine((区域列表, 上下文) => {
  let 上个结束时间 = 0
  for (let [索引, 区域] of 区域列表.entries()) {
    if (区域.start !== 上个结束时间) {
      上下文.addIssue({ code: z.ZodIssueCode.custom, path: [索引, 'start'], message: '视频区域必须从零开始连续覆盖' })
    }
    上个结束时间 = 区域.end
  }
})

export type 视频范围 = z.infer<typeof 视频范围Schema>
export type 视频区域 = z.infer<typeof 视频区域Schema>

export function 创建区域(时长: number): 视频区域[] {
  z.number().finite().nonnegative().parse(时长)
  return 时长 === 0 ? [] : [{ start: 0, end: 时长, 保留: true }]
}

export function 切分区域(区域列表: 视频区域[], 时间: number): 视频区域[] {
  let 区域 = 视频区域列表Schema.parse(区域列表)
  z.number()
    .finite()
    .nonnegative()
    .max(区域.at(-1)?.end ?? 0)
    .parse(时间)
  return 区域.flatMap((项) =>
    时间 > 项.start && 时间 < 项.end
      ? [
          { ...项, end: 时间 },
          { ...项, start: 时间 },
        ]
      : [项],
  )
}

export function 设置区域状态(区域列表: 视频区域[], 范围列表: 视频范围[], 保留: boolean): 视频区域[] {
  let 区域 = 视频区域列表Schema.parse(区域列表)
  let 范围 = z.array(视频范围Schema).parse(范围列表)
  let 时长 = 区域.at(-1)?.end ?? 0
  for (let 项 of 范围) {
    if (项.end > 时长) throw new Error('设置区域状态的范围超出视频时长')
    区域 = 切分区域(切分区域(区域, 项.start), 项.end)
  }
  return 区域.map((项) =>
    范围.some((范围项) => 项.start >= 范围项.start && 项.end <= 范围项.end) ? { ...项, 保留 } : 项,
  )
}

export function 按新录制截断追加(区域列表: 视频区域[], 起点: number, 结束: number): 视频区域[] {
  let 区域 = 视频区域列表Schema.parse(区域列表)
  z.number()
    .finite()
    .nonnegative()
    .max(区域.at(-1)?.end ?? 0)
    .parse(起点)
  z.number().finite().min(起点).parse(结束)
  let 结果 = 区域.filter((项) => 项.start < 起点).map((项) => ({ ...项, end: Math.min(项.end, 起点) }))
  if (结束 > 起点) 结果.push({ start: 起点, end: 结束, 保留: true })
  return 结果
}

export function 计算排除(区域列表: 视频区域[]): 视频范围[] {
  let 区域 = 视频区域列表Schema.parse(区域列表)
  let 结果: 视频范围[] = []
  for (let 项 of 区域) {
    if (项.保留 === true) continue
    let 上一项 = 结果.at(-1)
    if (上一项?.end === 项.start) 上一项.end = 项.end
    else 结果.push({ start: 项.start, end: 项.end })
  }
  return 结果
}
