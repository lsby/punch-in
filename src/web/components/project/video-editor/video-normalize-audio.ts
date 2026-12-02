import { ALL_FORMATS, AudioSampleSink, Input, UrlSource } from 'mediabunny'
import { 归一化统计, 计算归一化增益, 音量调整 } from '../../../../model/video-editing/audio-normalization'
import { 视频区域, 视频区域列表Schema } from '../../../../model/video-editing/video-regions'
import { 视频片段 } from './video-editor-media'

let 统计缓存 = new Map<string, 归一化统计>()
let 缓存上限 = 128

export async function 分析归一化(
  片段列表: 视频片段[],
  区域列表: 视频区域[],
  进度命令: (文本: string) => void,
): Promise<音量调整[]> {
  let 区域 = 视频区域列表Schema.parse(区域列表)
  let 统计列表: 归一化统计[] = []
  for (let [索引, 片段] of 片段列表.entries()) {
    if (片段.duration <= 0) continue
    let 范围列表 = 区域
      .filter((项) => 项.保留 && 项.end > 片段.start && 项.start < 片段.start + 片段.duration)
      .map((项) => ({ start: Math.max(项.start, 片段.start), end: Math.min(项.end, 片段.start + 片段.duration) }))
    if (范围列表.length === 0) continue
    进度命令(`正在分析原始音频 ${索引 + 1}/${片段列表.length}`)
    let 输入: Input | undefined
    let sink: AudioSampleSink | null | undefined
    try {
      for (let 范围 of 范围列表) {
        let 起点 = 范围.start - 片段.start + 片段.源起点
        let 终点 = 范围.end - 片段.start + 片段.源起点
        let 键 = JSON.stringify([片段.url, 片段.duration, 起点, 终点])
        let 统计 = 统计缓存.get(键)
        if (统计 !== undefined) {
          统计缓存.delete(键)
          统计缓存.set(键, 统计)
        } else {
          if (sink === undefined) {
            输入 = new Input({ formats: ALL_FORMATS, source: new UrlSource(片段.url) })
            let 轨道 = await 输入.getPrimaryAudioTrack()
            if (轨道 === null) sink = null
            else {
              if ((await 轨道.canDecode()) === false) throw new Error('当前浏览器无法解码录制音频，无法归一化')
              sink = new AudioSampleSink(轨道)
            }
          }
          if (sink === null) continue
          统计 = await 分析范围(sink, 起点, 终点)
          统计缓存.set(键, 统计)
          if (统计缓存.size > 缓存上限) {
            let 最早键 = 统计缓存.keys().next().value
            if (最早键 === undefined) throw new Error('归一化统计缓存状态异常')
            统计缓存.delete(最早键)
          }
        }
        统计列表.push({ ...统计, start: 范围.start, end: 范围.end })
      }
    } finally {
      输入?.dispose()
    }
  }
  统计列表.sort((左, 右) => 左.start - 右.start)
  return 计算归一化增益(统计列表)
}

async function 分析范围(sink: AudioSampleSink, start: number, end: number): Promise<归一化统计> {
  let 统计: 归一化统计 = { start, end, 平方和: 0, 样本数: 0, 峰值: 0, 响度分布: [] }
  let 分布 = new Map<number, { 分贝: number; 平方和: number; 样本数: number }>()
  let 窗平方和 = 0
  let 窗样本数 = 0
  let 窗帧数 = 0
  let 保存窗口 = (): void => {
    if (窗样本数 === 0) return
    let 分贝 = Math.max(-120, Math.min(12, Math.floor(10 * Math.log10(Math.max(1e-12, 窗平方和 / 窗样本数)) * 2) / 2))
    let 分档 = 分布.get(分贝)
    if (分档 === undefined) {
      分布.set(分贝, { 分贝, 平方和: 窗平方和, 样本数: 窗样本数 })
    } else {
      分档.平方和 += 窗平方和
      分档.样本数 += 窗样本数
    }
    统计.平方和 += 窗平方和
    统计.样本数 += 窗样本数
    窗平方和 = 0
    窗样本数 = 0
    窗帧数 = 0
  }
  for await (let 样本 of sink.samples(start, end)) {
    try {
      let 起始帧 = Math.max(0, Math.ceil((start - 样本.timestamp) * 样本.sampleRate - 0.000_001))
      let 结束帧 = Math.min(样本.numberOfFrames, Math.ceil((end - 样本.timestamp) * 样本.sampleRate - 0.000_001))
      if (结束帧 <= 起始帧) continue
      let 数据 = new Float32Array((结束帧 - 起始帧) * 样本.numberOfChannels)
      样本.copyTo(数据, { format: 'f32', planeIndex: 0, frameOffset: 起始帧, frameCount: 结束帧 - 起始帧 })
      for (let 帧 = 0; 帧 < 结束帧 - 起始帧; 帧++) {
        for (let 通道 = 0; 通道 < 样本.numberOfChannels; 通道++) {
          let 值 = 数据[帧 * 样本.numberOfChannels + 通道]
          if (值 === undefined || Number.isFinite(值) === false) throw new Error('原始音频包含无效样本')
          窗平方和 += 值 * 值
          窗样本数 += 1
          统计.峰值 = Math.max(统计.峰值, Math.abs(值))
        }
        窗帧数 += 1
        if (窗帧数 >= Math.round(样本.sampleRate * 0.02)) 保存窗口()
      }
    } finally {
      样本.close()
    }
  }
  保存窗口()
  统计.响度分布 = [...分布.values()]
  return 统计
}
