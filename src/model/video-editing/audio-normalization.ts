import { z } from 'zod'

export let 音量调整Schema = z
  .object({
    start: z.number().finite().nonnegative(),
    end: z.number().finite().positive(),
    增益: z
      .number()
      .finite()
      .positive()
      .max(10 ** (12 / 20)),
  })
  .strict()
  .refine((项) => 项.end > 项.start, '音量调整结束时间必须大于开始时间')

export let 音量调整列表Schema = z.array(音量调整Schema).superRefine((列表, 上下文) => {
  let 结束 = 0
  for (let [索引, 项] of 列表.entries()) {
    if (项.start < 结束)
      上下文.addIssue({
        code: z.ZodIssueCode.custom,
        path: [索引, 'start'],
        message: '音量调整必须按时间排序且不能重叠',
      })
    结束 = 项.end
  }
})

export type 音量调整 = z.infer<typeof 音量调整Schema>

export type 归一化统计 = {
  start: number
  end: number
  平方和: number
  样本数: number
  峰值: number
  响度分布: { 分贝: number; 平方和: number; 样本数: number }[]
}

export function 计算归一化增益(统计: 归一化统计[]): 音量调整[] {
  let 有效统计 = 统计.map((项) => {
    let 门限 = Math.max(-50, 项.样本数 > 0 && 项.平方和 > 0 ? 10 * Math.log10(项.平方和 / 项.样本数) - 20 : -50)
    let 平方和 = 0
    let 样本数 = 0
    for (let 档 of 项.响度分布) {
      if (档.分贝 < 门限) continue
      平方和 += 档.平方和
      样本数 += 档.样本数
    }
    return { 平方和, 样本数 }
  })
  let 结果 = 统计.map((项, 索引): 音量调整 => {
    let 有效 = 有效统计[索引]
    if (有效 === undefined) throw new Error('缺少片段响度统计')
    if (有效.样本数 === 0 || 有效.平方和 === 0 || 项.峰值 === 0) return { start: 项.start, end: 项.end, 增益: 1 }
    let 平方和 = 有效.平方和
    let 样本数 = 有效.样本数
    if (项.end - 项.start < 0.4) {
      for (let 邻居索引 of [索引 - 1, 索引 + 1]) {
        let 邻居 = 统计[邻居索引]
        let 邻居有效 = 有效统计[邻居索引]
        if (邻居 === undefined || 邻居有效 === undefined) continue
        if (Math.max(0, 项.start - 邻居.end, 邻居.start - 项.end) > 1) continue
        平方和 += 邻居有效.平方和
        样本数 += 邻居有效.样本数
      }
    }
    return {
      start: 项.start,
      end: 项.end,
      增益: Math.min(0.1 / Math.sqrt(平方和 / 样本数), 10 ** (12 / 20), 10 ** (-1 / 20) / 项.峰值),
    }
  })
  return 音量调整列表Schema.parse(结果)
}

// 过渡仅降低边界增益，保持每段分析时确定的峰值上限。
export function 获得平滑增益(调整: 音量调整[], 时间: number): number {
  let 左 = 0
  let 右 = 调整.length - 1
  while (左 <= 右) {
    let 中 = Math.floor((左 + 右) / 2)
    let 项 = 调整[中]
    if (项 === undefined) throw new Error('音量调整索引越界')
    if (时间 < 项.start) 右 = 中 - 1
    else if (时间 >= 项.end) 左 = 中 + 1
    else {
      let 前 = 调整[中 - 1]
      let 后 = 调整[中 + 1]
      let 过渡 = Math.min(0.01, (项.end - 项.start) / 2)
      let 开头 = Math.min(项.增益, 前?.end === 项.start ? 前.增益 : 1)
      let 结尾 = Math.min(项.增益, 后?.start === 项.end ? 后.增益 : 1)
      if (时间 < 项.start + 过渡) return 开头 + (项.增益 - 开头) * ((时间 - 项.start) / 过渡)
      if (时间 > 项.end - 过渡) return 结尾 + (项.增益 - 结尾) * ((项.end - 时间) / 过渡)
      return 项.增益
    }
  }
  return 1
}
