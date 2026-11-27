import { z } from 'zod'

export let 自动剪辑配置Schema = z.object({
  选择部分: z.object({
    音量阈值: z
      .object({
        是否启用: z.boolean(),
        类型: z.enum(['相对峰值百分比', '分贝强度']),
        最小值: z.number().finite().nonnegative(),
        最大值: z.number().finite().nonnegative(),
      })
      .superRefine((音量, 上下文) => {
        if (音量.最小值 > 音量.最大值) 上下文.addIssue({ code: 'custom', message: '音量最小值不能大于最大值' })
        let 上限 = 音量.类型 === '相对峰值百分比' ? 1 : 100
        if (音量.最大值 > 上限) 上下文.addIssue({ code: 'custom', message: `音量最大值不能超过${上限}` })
      }),
    持续时间: z.object({ 是否启用: z.boolean(), 符号: z.enum(['>', '<']), 值: z.number().finite().nonnegative() }),
  }),
  二次处理: z.object({
    区域微调: z.object({ 类型: z.enum(['外扩', '内缩', '不处理']), 值: z.number().finite().nonnegative() }),
    强制过滤时长: z.number().finite().nonnegative(),
  }),
  行为: z.enum(['保留', '去除']),
})

export type 自动剪辑配置 = z.infer<typeof 自动剪辑配置Schema>
