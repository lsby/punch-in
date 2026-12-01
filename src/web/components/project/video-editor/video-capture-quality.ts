export async function 设置屏幕原画采集(媒体流: MediaStream): Promise<void> {
  try {
    let 视频轨道 = 媒体流.getVideoTracks()[0]
    if (视频轨道 === undefined) throw new Error('没有可采集的屏幕视频轨道')
    let 能力 = 视频轨道.getCapabilities()
    let 约束: MediaTrackConstraints & { resizeMode: string } = {
      resizeMode: 'none',
      frameRate: { ideal: 30, max: 60 },
      ...(能力.width?.max === undefined ? {} : { width: { ideal: 能力.width.max } }),
      ...(能力.height?.max === undefined ? {} : { height: { ideal: 能力.height.max } }),
    }
    await 视频轨道.applyConstraints(约束)
    视频轨道.contentHint = 'detail'
  } catch (错误) {
    for (let 轨道 of 媒体流.getTracks()) 轨道.stop()
    throw 错误
  }
}
