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
  return 按切点切分(区域, [时间])
}

export function 设置区域状态(区域列表: 视频区域[], 范围列表: 视频范围[], 保留: boolean): 视频区域[] {
  return 设置已校验区域状态(视频区域列表Schema.parse(区域列表), z.array(视频范围Schema).parse(范围列表), 保留)
}

export type 区域操作 = { 类型: '切分'; 时间: number } | { 类型: '设置状态'; 范围列表: 视频范围[]; 保留: boolean }

/** 依次应用区域操作, 区域列表只在开始和结束时整体校验, 避免操作数量增多时重复校验整个列表. */
export function 依次应用区域操作(区域列表: 视频区域[], 操作列表: 区域操作[]): 视频区域[] {
  let 区域 = 视频区域列表Schema.parse(区域列表)
  let 时长 = 区域.at(-1)?.end ?? 0
  for (let 操作 of 操作列表) {
    switch (操作.类型) {
      case '切分':
        区域 = 按切点切分(区域, [z.number().finite().nonnegative().max(时长).parse(操作.时间)])
        break
      case '设置状态':
        区域 = 设置已校验区域状态(区域, z.array(视频范围Schema).parse(操作.范围列表), 操作.保留)
        break
    }
  }
  return 视频区域列表Schema.parse(区域)
}

function 设置已校验区域状态(区域: 视频区域[], 范围: 视频范围[], 保留: boolean): 视频区域[] {
  let 时长 = 区域.at(-1)?.end ?? 0
  if (范围.some((项) => 项.end > 时长)) throw new Error('设置区域状态的范围超出视频时长')
  let 有序范围 = [...范围].sort((左, 右) => 左.start - 右.start)
  let 切分后 = 按切点切分(
    区域,
    有序范围.flatMap((项) => [项.start, 项.end]).sort((左, 右) => 左 - 右),
  )
  // 所有范围端点都已成为切点, 任一区域要么完全落在某个范围内, 要么与所有范围无交集, 因此可按并集单次扫描判断.
  let 并集: 视频范围[] = []
  for (let 项 of 有序范围) {
    let 上一项 = 并集.at(-1)
    if (上一项 !== undefined && 项.start <= 上一项.end) 上一项.end = Math.max(上一项.end, 项.end)
    else 并集.push({ start: 项.start, end: 项.end })
  }
  let 指针 = 0
  return 切分后.map((项) => {
    let 当前 = 并集[指针]
    while (当前 !== undefined && 当前.end <= 项.start) {
      指针 += 1
      当前 = 并集[指针]
    }
    return 当前 !== undefined && 项.start >= 当前.start && 项.end <= 当前.end ? { ...项, 保留 } : 项
  })
}

/** 按升序切点单次切分连续区域, 只在切点严格落在区域内部时切开. */
function 按切点切分(区域列表: 视频区域[], 有序切点: number[]): 视频区域[] {
  let 结果: 视频区域[] = []
  let 索引 = 0
  for (let 项 of 区域列表) {
    let 起点 = 项.start
    let 切点 = 有序切点[索引]
    while (切点 !== undefined && 切点 < 项.end) {
      if (切点 > 起点) {
        结果.push({ ...项, start: 起点, end: 切点 })
        起点 = 切点
      }
      索引 += 1
      切点 = 有序切点[索引]
    }
    结果.push({ ...项, start: 起点 })
  }
  return 结果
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
