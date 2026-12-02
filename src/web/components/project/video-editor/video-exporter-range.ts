import { ALL_FORMATS, BlobSource, EncodedPacket, EncodedPacketSink, Input } from 'mediabunny'
import { 视频片段 } from './video-editor-media'
import type { 时间范围 } from './video-exporter'

export type 可封装范围 = 时间范围 & { 起始视频包: EncodedPacket }

export async function 对齐并合并保留范围(
  片段: 视频片段,
  保留范围列表: 时间范围[],
  视频Sink: EncodedPacketSink,
  音频Sink: EncodedPacketSink | null,
): Promise<可封装范围[]> {
  let 结果: 可封装范围[] = []
  for (let 保留范围 of 保留范围列表) {
    let 期望起点 = Math.max(片段.源起点, 保留范围.start - 片段.start + 片段.源起点)
    let 期望终点 = Math.min(片段.源起点 + 片段.duration, 保留范围.end - 片段.start + 片段.源起点)
    if (期望终点 <= 期望起点) continue
    // 期望起点早于文件首个关键帧时, 从文件首包开始封装
    let 起始关键帧 =
      (await 视频Sink.getKeyPacket(期望起点, { verifyKeyPackets: true })) ?? (await 视频Sink.getFirstPacket())
    if (起始关键帧 === null) continue
    let 实际起点 = 起始关键帧.timestamp
    let 实际终点 = 期望终点
    if (音频Sink !== null) {
      let 音频起始包 = await 音频Sink.getPacket(实际起点)
      if (音频起始包 !== null && 音频起始包.timestamp + 音频起始包.duration > 实际起点 - 0.000_001) {
        实际起点 = Math.min(实际起点, 音频起始包.timestamp)
      }
      let 音频结束包 = await 音频Sink.getPacket(Math.max(期望起点, 期望终点 - 0.000_001))
      if (音频结束包 !== null && 音频结束包.timestamp < 期望终点) {
        实际终点 = Math.max(实际终点, 音频结束包.timestamp + 音频结束包.duration)
      }
    }
    let 最后范围 = 结果[结果.length - 1]
    if (最后范围 !== undefined && 实际起点 <= 最后范围.end + 0.000_001) {
      最后范围.end = Math.max(最后范围.end, 实际终点)
    } else {
      结果.push({ start: 实际起点, end: 实际终点, 起始视频包: 起始关键帧 })
    }
  }
  return 结果
}

/**
 * 把时间轴上的插入点对齐到所在片段最近的视频关键帧, 让切开的前后两段都能从关键帧无损封装.
 */
export async function 对齐插入点到关键帧(
  片段列表: 视频片段[],
  插入点: number,
  获得文件: (片段: 视频片段) => Promise<File>,
): Promise<number> {
  let 片段 = 片段列表.find((项) => 插入点 > 项.start && 插入点 < 项.start + 项.duration)
  if (片段 === undefined) return 插入点
  let 输入 = new Input({ formats: ALL_FORMATS, source: new BlobSource(await 获得文件(片段)) })
  try {
    let 视频轨道 = await 输入.getPrimaryVideoTrack()
    if (视频轨道 === null) throw new Error('录制片段没有视频轨道，无法定位插入点')
    let sink = new EncodedPacketSink(视频轨道)
    let 局部时间 = 插入点 - 片段.start + 片段.源起点
    let 前关键帧 = await sink.getKeyPacket(局部时间, { verifyKeyPackets: true })
    let 后关键帧 =
      前关键帧 === null
        ? await sink.getFirstPacket()
        : await sink.getNextKeyPacket(前关键帧, { verifyKeyPackets: true })
    let 下限 = 片段.源起点
    let 上限 = 片段.源起点 + 片段.duration
    let 候选列表 = [下限, 上限, 前关键帧?.timestamp, 后关键帧?.timestamp].filter(
      (时间): 时间 is number => 时间 !== undefined && 时间 >= 下限 && 时间 <= 上限,
    )
    let 最近 = 候选列表.reduce((左, 右) => (Math.abs(右 - 局部时间) < Math.abs(左 - 局部时间) ? 右 : 左))
    return 片段.start + 最近 - 片段.源起点
  } finally {
    输入.dispose()
  }
}
