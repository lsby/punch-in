import { describe, expect, it } from 'vitest'

import { 归一化统计, 计算归一化增益 } from '../../src/model/video-editing/audio-normalization'
import { 自动剪辑配置 } from '../../src/model/video-editing/auto-cut'
import { 创建空滤镜状态, 视频编辑滤镜 } from '../../src/model/video-editing/video-filters'
import { 插入时间轴片段, 插入波形, 时间轴片段 } from '../../src/model/video-editing/video-insert'
import { 会话清单Schema, 创建空录制会话 } from '../../src/model/video-editing/video-session'

// 逻辑层性能测试: 用宽松的绝对上限拦截明显失控, 用规模翻倍的耗时比例拦截复杂度退化.
let 采样率 = 100
let 绝对上限毫秒 = 3000
let 翻倍耗时比例上限 = 3
let 自动剪辑规则: 自动剪辑配置 = {
  低音量百分比: 10,
  低音量持续秒数: 0.5,
  缓冲秒数: 0.1,
  孤立间隔秒数: 0.3,
  孤立区域秒数: 0.1,
}

function 创建随机数(种子: number): () => number {
  let 状态 = 种子
  return (): number => {
    状态 = (状态 * 1_103_515_245 + 12_345) % 2_147_483_648
    return 状态 / 2_147_483_648
  }
}

/** 模拟讲解录音: 2 到 5 秒说话, 0.3 到 1.5 秒停顿交替出现. */
function 生成讲解波形(秒数: number): number[] {
  let 随机 = 创建随机数(42)
  let 结果: number[] = []
  let 总长度 = Math.floor(秒数 * 采样率)
  let 说话 = true
  while (结果.length < 总长度) {
    let 段长 = Math.floor((说话 ? 2 + 随机() * 3 : 0.3 + 随机() * 1.2) * 采样率)
    for (let i = 0; i < 段长 && 结果.length < 总长度; i++) {
      结果.push(说话 ? 0.3 + 随机() * 0.6 : 随机() * 0.01)
    }
    说话 = 说话 === false
  }
  return 结果
}

function 单片段(秒数: number): 时间轴片段[] {
  return [{ start: 0, duration: 秒数, 源起点: 0 }]
}

function 测量中位耗时(执行: () => void, 次数: number = 5): number {
  执行()
  let 耗时列表: number[] = []
  for (let i = 0; i < 次数; i++) {
    let 开始 = performance.now()
    执行()
    耗时列表.push(performance.now() - 开始)
  }
  耗时列表.sort((左, 右) => 左 - 右)
  let 中位 = 耗时列表[Math.floor(耗时列表.length / 2)]
  if (中位 === undefined) throw new Error('没有测量结果')
  return 中位
}

type 规模结果 = { 分钟: number; 毫秒: number }

function 按规模测量(名称: string, 分钟列表: number[], 执行: (秒数: number) => () => void): 规模结果[] {
  let 结果 = 分钟列表.map((分钟): 规模结果 => ({ 分钟, 毫秒: 测量中位耗时(执行(分钟 * 60)) }))
  console.log(`[性能] ${名称}: ${结果.map((项) => `${项.分钟}分钟 ${项.毫秒.toFixed(1)}ms`).join(' / ')}`)
  return 结果
}

function 断言近似线性(结果: 规模结果[]): void {
  for (let i = 1; i < 结果.length; i++) {
    let 前 = 结果[i - 1]
    let 后 = 结果[i]
    if (前 === undefined || 后 === undefined) throw new Error('规模结果越界')
    expect(后.毫秒).toBeLessThan(绝对上限毫秒)
    // 过小的耗时受计时精度影响, 不参与比例判断
    if (前.毫秒 < 5) continue
    expect(后.毫秒 / 前.毫秒).toBeLessThan(((后.分钟 / 前.分钟) * 翻倍耗时比例上限) / 2)
  }
}

function 计算自动剪辑区域(秒数: number, 波形: number[]): ReturnType<视频编辑滤镜['计算区域']> {
  let 滤镜 = new 视频编辑滤镜(创建空滤镜状态())
  滤镜.开启自动剪辑(自动剪辑规则)
  return 滤镜.计算区域(单片段(秒数), 波形)
}

function 创建清单(秒数: number, 片段数: number): unknown {
  let 波形 = 生成讲解波形(秒数)
  let 片段时长 = 秒数 / 片段数
  let 片段列表 = Array.from({ length: 片段数 }, (_, 索引) => ({
    id: `片段${索引}`,
    会话ID: '会话',
    文件名: `片段${索引}.mp4`,
    start: 索引 * 片段时长,
    duration: 片段时长,
    源起点: 0,
    字节数: 1_000_000,
  }))
  let 滤镜 = new 视频编辑滤镜(创建空滤镜状态())
  滤镜.开启自动剪辑(自动剪辑规则)
  滤镜.开启归一化()
  let 区域列表 = 滤镜.计算区域(片段列表, 波形)
  let 音量调整 = 区域列表.filter((区域) => 区域.保留).map((区域) => ({ start: 区域.start, end: 区域.end, 增益: 1.5 }))
  // 经过 JSON 往返, 与读取本地清单的真实路径一致
  return JSON.parse(
    JSON.stringify({
      ...创建空录制会话('会话', 0),
      片段列表,
      实时波形数据: 波形,
      区域列表,
      音量调整,
      滤镜状态: 滤镜.获得状态(),
    }),
  )
}

describe('视频编辑逻辑层性能', () => {
  it('清单校验随录制时长近似线性增长', () => {
    let 结果 = 按规模测量('清单校验', [30, 60, 120], (秒数) => {
      let 清单 = 创建清单(秒数, 40)
      return (): void => {
        会话清单Schema.parse(清单)
      }
    })
    断言近似线性(结果)
  })

  it('自动剪辑区域计算随录制时长近似线性增长', () => {
    let 结果 = 按规模测量('自动剪辑区域计算', [30, 60, 120], (秒数) => {
      let 波形 = 生成讲解波形(秒数)
      return (): void => {
        计算自动剪辑区域(秒数, 波形)
      }
    })
    断言近似线性(结果)
  })

  it('大量手动操作的区域计算耗时可控', () => {
    let 秒数 = 60 * 60
    let 波形 = 生成讲解波形(秒数)
    let 结果 = [100, 200, 400].map((操作数): 规模结果 => {
      let 滤镜 = new 视频编辑滤镜(创建空滤镜状态())
      for (let i = 0; i < 操作数; i++) {
        let 时间 = ((i + 1) * 秒数) / (操作数 + 1)
        if (i % 2 === 0) 滤镜.手动分割(时间)
        else 滤镜.手动设置显隐({ start: 时间, end: 时间 + 1 }, false)
      }
      return { 分钟: 操作数, 毫秒: 测量中位耗时(() => 滤镜.计算区域(单片段(秒数), 波形), 3) }
    })
    console.log(`[性能] 手动操作区域计算: ${结果.map((项) => `${项.分钟}条 ${项.毫秒.toFixed(1)}ms`).join(' / ')}`)
    断言近似线性(结果)
  })

  it('归一化增益计算随区域数量近似线性增长', () => {
    let 生成统计 = (数量: number): 归一化统计[] => {
      let 随机 = 创建随机数(7)
      return Array.from({ length: 数量 }, (_, 索引) => ({
        start: 索引 * 2,
        end: 索引 * 2 + 1.5,
        平方和: 100 + 随机() * 100,
        样本数: 72_000,
        峰值: 0.5 + 随机() * 0.4,
        响度分布: Array.from({ length: 40 }, (__, 档) => ({ 分贝: -60 + 档, 平方和: 随机(), 样本数: 1800 })),
      }))
    }
    let 结果 = [2000, 4000, 8000].map((数量): 规模结果 => {
      let 统计 = 生成统计(数量)
      return { 分钟: 数量, 毫秒: 测量中位耗时(() => 计算归一化增益(统计)) }
    })
    console.log(`[性能] 归一化增益计算: ${结果.map((项) => `${项.分钟}段 ${项.毫秒.toFixed(1)}ms`).join(' / ')}`)
    断言近似线性(结果)
  })

  it('多次插入后的片段切分耗时可控且片段首尾相接', () => {
    let 结果 = [200, 400, 800].map((插入次数): 规模结果 => {
      let 最终列表: 时间轴片段[] = []
      let 毫秒 = 测量中位耗时(() => {
        let 列表: 时间轴片段[] = [{ start: 0, duration: 3600, 源起点: 0 }]
        for (let i = 0; i < 插入次数; i++) {
          let 时长 = 列表.reduce((结束, 片段) => Math.max(结束, 片段.start + 片段.duration), 0)
          let 插入点 = (时长 * ((i * 37) % 100)) / 100
          列表 = 插入时间轴片段(列表, 插入点, { start: 插入点, duration: 5, 源起点: 0 })
        }
        最终列表 = 列表
      }, 3)
      let 上一结束 = 0
      for (let 片段 of 最终列表) {
        expect(Math.abs(片段.start - 上一结束)).toBeLessThan(0.000_001)
        上一结束 = 片段.start + 片段.duration
      }
      expect(上一结束).toBeCloseTo(3600 + 插入次数 * 5, 6)
      return { 分钟: 插入次数, 毫秒 }
    })
    console.log(`[性能] 多次插入片段切分: ${结果.map((项) => `${项.分钟}次 ${项.毫秒.toFixed(1)}ms`).join(' / ')}`)
    断言近似线性(结果)
  })

  it('插入波形随录制时长近似线性增长', () => {
    let 结果 = 按规模测量('插入波形', [30, 60, 120], (秒数) => {
      let 波形 = 生成讲解波形(秒数)
      let 新波形 = 生成讲解波形(30)
      return (): void => {
        插入波形(波形, 秒数 / 2, 新波形, 采样率)
      }
    })
    断言近似线性(结果)
  })

  it('插入后重算区域的完整流程耗时可控', () => {
    let 结果 = 按规模测量('插入后重算区域', [30, 60, 120], (秒数) => {
      let 波形 = 生成讲解波形(秒数)
      let 新波形 = 生成讲解波形(30)
      let 状态 = 创建空滤镜状态()
      let 准备滤镜 = new 视频编辑滤镜(状态)
      准备滤镜.开启自动剪辑(自动剪辑规则)
      for (let i = 1; i <= 100; i++) 准备滤镜.手动分割((秒数 * i) / 101)
      let 初始状态 = 准备滤镜.获得状态()
      let 原片段列表 = Array.from({ length: 40 }, (_, 索引) => ({
        start: (索引 * 秒数) / 40,
        duration: 秒数 / 40,
        源起点: 0,
      }))
      return (): void => {
        let 滤镜 = new 视频编辑滤镜(初始状态)
        滤镜.适应插入(秒数 / 2, 30)
        let 片段列表 = 插入时间轴片段(原片段列表, 秒数 / 2, { start: 秒数 / 2, duration: 30, 源起点: 0 })
        滤镜.计算区域(片段列表, 插入波形(波形, 秒数 / 2, 新波形, 采样率))
      }
    })
    断言近似线性(结果)
  })
})
