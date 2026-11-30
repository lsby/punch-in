import {
  AudioSample,
  AudioSampleSink,
  AudioSampleSource,
  EncodedAudioPacketSource,
  EncodedPacket,
  EncodedPacketSink,
} from 'mediabunny'
import { 获得平滑增益, 音量调整 } from '../../../../model/video-editing/audio-normalization'

export async function 写入音频包范围(
  sink: EncodedPacketSink,
  source: EncodedAudioPacketSource,
  起点: number,
  终点: number,
  输出起点: number,
  配置: AudioDecoderConfig | null,
  已发送配置: boolean,
): Promise<boolean> {
  let 起始包 = await sink.getPacket(起点)
  if (起始包 === null) 起始包 = await sink.getFirstPacket()
  if (起始包 === null) return false
  let 发送了配置 = false
  for await (let 包 of sink.packets(起始包)) {
    if (包.timestamp >= 终点) break
    if (包.timestamp < 起点 - 0.000_001 || 包.timestamp + 包.duration > 终点 + 0.000_001) continue
    let 新包 = new EncodedPacket(包.data, 包.type, 输出起点 + 包.timestamp - 起点, 包.duration)
    let meta = 已发送配置 || 发送了配置 || 配置 === null ? undefined : { decoderConfig: 配置 }
    await source.add(新包, meta)
    if (meta !== undefined) 发送了配置 = true
  }
  return 发送了配置
}

export async function 写入归一化音频范围(
  sink: AudioSampleSink | null,
  source: AudioSampleSource,
  范围: { start: number; end: number; 输出起点: number; 时间轴起点: number },
  配置: AudioDecoderConfig,
  调整列表: 音量调整[],
): Promise<boolean> {
  let 采样率 = 配置.sampleRate
  let 通道数 = 配置.numberOfChannels
  let 输出首帧 = Math.round(范围.输出起点 * 采样率)
  let 总帧数 = Math.round((范围.输出起点 + 范围.end - 范围.start) * 采样率) - 输出首帧
  let 已写帧数 = 0
  let 写入静音至 = async (结束帧: number): Promise<void> => {
    while (已写帧数 < 结束帧) {
      let 帧数 = Math.min(4096, 结束帧 - 已写帧数)
      await 写入样本(source, new Float32Array(帧数 * 通道数), 配置, (输出首帧 + 已写帧数) / 采样率)
      已写帧数 += 帧数
    }
  }
  if (sink !== null) {
    for await (let 样本 of sink.samples(范围.start, 范围.end)) {
      try {
        if (样本.sampleRate !== 采样率 || 样本.numberOfChannels !== 通道数) {
          throw new Error('归一化导出的音频采样配置发生变化')
        }
        let 样本首帧 = Math.round((样本.timestamp - 范围.start) * 采样率)
        let 起始帧 = Math.max(0, 已写帧数 - 样本首帧, -样本首帧)
        let 结束帧 = Math.min(样本.numberOfFrames, 总帧数 - 样本首帧)
        if (结束帧 <= 起始帧) continue
        await 写入静音至(Math.min(总帧数, 样本首帧 + 起始帧))
        let 数据 = new Float32Array((结束帧 - 起始帧) * 通道数)
        样本.copyTo(数据, { format: 'f32', planeIndex: 0, frameOffset: 起始帧, frameCount: 结束帧 - 起始帧 })
        for (let 帧 = 0; 帧 < 结束帧 - 起始帧; 帧++) {
          let 时间 = 范围.时间轴起点 + 样本.timestamp + (起始帧 + 帧) / 采样率
          let 增益 = 获得平滑增益(调整列表, 时间)
          for (let 通道 = 0; 通道 < 通道数; 通道++) {
            let 索引 = 帧 * 通道数 + 通道
            let 值 = 数据[索引]
            if (值 === undefined || Number.isFinite(值) === false) throw new Error('音频样本数据不完整或包含无效样本')
            数据[索引] = 值 * 增益
          }
        }
        await 写入样本(source, 数据, 配置, (输出首帧 + 已写帧数) / 采样率)
        已写帧数 += 结束帧 - 起始帧
      } finally {
        样本.close()
      }
    }
  }
  await 写入静音至(总帧数)
  return false
}

async function 写入样本(
  source: AudioSampleSource,
  数据: Float32Array<ArrayBuffer>,
  配置: AudioDecoderConfig,
  时间: number,
): Promise<void> {
  let 样本 = new AudioSample({
    data: 数据,
    format: 'f32',
    numberOfChannels: 配置.numberOfChannels,
    sampleRate: 配置.sampleRate,
    timestamp: 时间,
  })
  try {
    await source.add(样本)
  } finally {
    样本.close()
  }
}
