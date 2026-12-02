import { z } from 'zod'
import { 自动剪辑配置, 自动剪辑配置Schema, 计算匹配片段 } from './auto-cut'
import { 时间轴片段, 计算时间轴时长 } from './video-insert'
import { 依次应用区域操作, 创建区域, 区域操作, 视频区域 } from './video-regions'

let 手动剪辑操作Schema = z
  .discriminatedUnion('类型', [
    z.object({ 类型: z.literal('分割'), 时间: z.number().finite().nonnegative() }).strict(),
    z
      .object({
        类型: z.literal('显隐'),
        start: z.number().finite().nonnegative(),
        end: z.number().finite().positive(),
        保留: z.boolean(),
      })
      .strict(),
  ])
  .refine((操作) => 操作.类型 === '分割' || 操作.end > 操作.start, '显隐范围结束时间必须大于开始时间')

export let 滤镜状态Schema = z
  .object({
    自动剪辑配置: 自动剪辑配置Schema.nullable(),
    归一化开启: z.boolean(),
    手动操作: z.array(手动剪辑操作Schema),
  })
  .strict()

export type 手动剪辑操作 = z.infer<typeof 手动剪辑操作Schema>
export type 视频滤镜状态 = z.infer<typeof 滤镜状态Schema>

export function 创建空滤镜状态(): 视频滤镜状态 {
  return { 自动剪辑配置: null, 归一化开启: false, 手动操作: [] }
}

/**
 * 视频编辑滤镜记录一段录制当前启用的自动处理和有序的手动剪辑。
 * 它维护滤镜的开关及手动操作，在原始波形变化或补录后重新计算时间轴区域。
 */
export class 视频编辑滤镜 {
  private 状态: 视频滤镜状态

  public constructor(状态: 视频滤镜状态) {
    this.状态 = 滤镜状态Schema.parse(状态)
  }

  public 获得状态(): 视频滤镜状态 {
    return 滤镜状态Schema.parse(this.状态)
  }

  public 开启自动剪辑(配置: 自动剪辑配置): void {
    if (this.状态.自动剪辑配置 !== null) throw new Error('自动剪辑已经开启')
    this.状态.自动剪辑配置 = 自动剪辑配置Schema.parse(配置)
    this.状态.手动操作 = []
  }

  public 取消自动剪辑(): void {
    if (this.状态.自动剪辑配置 === null) throw new Error('自动剪辑尚未开启')
    this.状态.自动剪辑配置 = null
    this.状态.手动操作 = []
  }

  public 开启归一化(): void {
    if (this.状态.归一化开启 === true) throw new Error('声音归一化已经开启')
    this.状态.归一化开启 = true
  }

  public 取消归一化(): void {
    if (this.状态.归一化开启 === false) throw new Error('声音归一化尚未开启')
    this.状态.归一化开启 = false
  }

  public 手动分割(时间: number): void {
    this.状态.手动操作.push(手动剪辑操作Schema.parse({ 类型: '分割', 时间 }))
  }

  public 手动设置显隐(范围: { start: number; end: number }, 保留: boolean): void {
    this.状态.手动操作.push(手动剪辑操作Schema.parse({ 类型: '显隐', ...范围, 保留 }))
  }

  public 适应补录(起点: number): void {
    z.number().finite().nonnegative().parse(起点)
    this.状态.手动操作 = this.状态.手动操作.flatMap((操作): 手动剪辑操作[] => {
      switch (操作.类型) {
        case '分割':
          return 操作.时间 < 起点 ? [操作] : []
        case '显隐':
          return 操作.start < 起点 ? [{ ...操作, end: Math.min(操作.end, 起点) }] : []
      }
    })
  }

  public 适应插入(插入点: number, 时长: number): void {
    z.number().finite().nonnegative().parse(插入点)
    z.number().finite().nonnegative().parse(时长)
    this.状态.手动操作 = this.状态.手动操作.flatMap((操作): 手动剪辑操作[] => {
      switch (操作.类型) {
        case '分割':
          return 操作.时间 < 插入点 ? [操作] : [{ ...操作, 时间: 操作.时间 + 时长 }]
        case '显隐':
          if (操作.end <= 插入点) return [操作]
          if (操作.start >= 插入点) return [{ ...操作, start: 操作.start + 时长, end: 操作.end + 时长 }]
          return [
            { ...操作, end: 插入点 },
            { ...操作, start: 插入点 + 时长, end: 操作.end + 时长 },
          ]
      }
    })
  }

  /** 每段录制的起点都是分割线, 之后依次应用自动剪辑和手动操作. */
  public 计算区域(片段列表: 时间轴片段[], 原始波形: number[]): 视频区域[] {
    z.array(z.number().finite().nonnegative()).parse(原始波形)
    let 时长 = 计算时间轴时长(片段列表)
    let 操作列表: 区域操作[] = 片段列表
      .filter((片段) => 片段.start > 0)
      .map((片段): 区域操作 => ({ 类型: '切分', 时间: 片段.start }))
    if (this.状态.自动剪辑配置 !== null) {
      操作列表.push({
        类型: '设置状态',
        范围列表: 计算匹配片段(时长, 原始波形, 100, this.状态.自动剪辑配置),
        保留: false,
      })
    }
    for (let 操作 of this.状态.手动操作) {
      switch (操作.类型) {
        case '分割':
          操作列表.push({ 类型: '切分', 时间: 操作.时间 })
          break
        case '显隐':
          操作列表.push({ 类型: '设置状态', 范围列表: [{ start: 操作.start, end: 操作.end }], 保留: 操作.保留 })
          break
      }
    }
    return 依次应用区域操作(创建区域(时长), 操作列表)
  }
}
