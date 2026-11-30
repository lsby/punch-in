import { 获得平滑增益, 音量调整, 音量调整列表Schema } from '../../../../model/video-editing/audio-normalization'

export class 视频预览音频 {
  private 上下文: AudioContext | null = null
  private 增益节点: GainNode | null = null
  private 来源: MediaElementAudioSourceNode | null = null
  private 调整: 音量调整[] = []

  public 设置调整(调整: 音量调整[]): void {
    this.调整 = 音量调整列表Schema.parse(调整)
  }

  public 准备(播放器: HTMLVideoElement): AudioContext | null {
    if (this.上下文 !== null) return this.上下文
    if (this.调整.length === 0) return null
    if (typeof AudioContext === 'undefined') throw new Error('当前浏览器不支持音量调整预览')
    let 上下文 = new AudioContext()
    try {
      let 来源 = 上下文.createMediaElementSource(播放器)
      let 增益节点 = 上下文.createGain()
      来源.connect(增益节点)
      增益节点.connect(上下文.destination)
      this.上下文 = 上下文
      this.来源 = 来源
      this.增益节点 = 增益节点
      return 上下文
    } catch (错误) {
      void 上下文.close()
      throw 错误
    }
  }

  public 同步(时间: number, 播放中: boolean, 播放速度: number): void {
    let 上下文 = this.上下文
    let 增益节点 = this.增益节点
    if (上下文 === null || 增益节点 === null) return
    let 增益 = 增益节点.gain
    let 现在 = 上下文.currentTime
    增益.cancelScheduledValues(现在)
    增益.setValueAtTime(获得平滑增益(this.调整, 时间), 现在)
    if (播放中 === false || 播放速度 <= 0) return
    for (let [索引, 项] of this.调整.entries()) {
      if (项.end <= 时间) continue
      let 过渡 = Math.min(0.01, (项.end - 项.start) / 2)
      let 前 = this.调整[索引 - 1]
      let 后 = this.调整[索引 + 1]
      let 开头 = Math.min(项.增益, 前?.end === 项.start ? 前.增益 : 1)
      let 结尾 = Math.min(项.增益, 后?.start === 项.end ? 后.增益 : 1)
      let 安排 = (位置: number, 值: number, 渐变: boolean): void => {
        if (位置 <= 时间) return
        let 时刻 = 现在 + (位置 - 时间) / 播放速度
        if (渐变) 增益.linearRampToValueAtTime(值, 时刻)
        else 增益.setValueAtTime(值, 时刻)
      }
      安排(项.start, 开头, false)
      安排(项.start + 过渡, 项.增益, true)
      安排(项.end - 过渡, 项.增益, false)
      安排(项.end, 结尾, true)
      安排(项.end, 获得平滑增益(this.调整, 项.end), false)
    }
  }

  public async 关闭(): Promise<void> {
    this.来源?.disconnect()
    this.增益节点?.disconnect()
    let 上下文 = this.上下文
    this.来源 = null
    this.增益节点 = null
    this.上下文 = null
    if (上下文 !== null && 上下文.state !== 'closed') await 上下文.close()
  }
}
