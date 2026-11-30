export async function 生成文件波形(文件: File, duration: number, 每秒采样数: number): Promise<number[]> {
  let { ALL_FORMATS, AudioBufferSink, BlobSource, Input } = await import('mediabunny')
  let 输入 = new Input({ formats: ALL_FORMATS, source: new BlobSource(文件) })
  let 目标长度 = Math.floor(duration * 每秒采样数)
  let 结果 = new Array<number>(目标长度).fill(0)
  try {
    let 音频轨道 = await 输入.getPrimaryAudioTrack()
    if (音频轨道 === null) return 结果
    let sink = new AudioBufferSink(音频轨道)
    for await (let 包装音频 of sink.buffers(0, duration)) {
      let buffer = 包装音频.buffer
      for (let 声道 = 0; 声道 < buffer.numberOfChannels; 声道++) {
        let 数据 = buffer.getChannelData(声道)
        for (let i = 0; i < 数据.length; i++) {
          let 索引 = Math.floor((包装音频.timestamp + i / buffer.sampleRate) * 每秒采样数)
          if (索引 < 0 || 索引 >= 结果.length) continue
          let 音量 = Math.abs(数据[i] ?? 0)
          if (音量 > (结果[索引] ?? 0)) 结果[索引] = 音量
        }
      }
    }
    return 结果
  } finally {
    输入.dispose()
  }
}
