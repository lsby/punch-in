import { 已审阅的any } from '../../../../tools/types'
import { 弹出Electron屏幕选择, 弹出浏览器采集设置, 设置屏幕原画采集 } from './video-capture-dialog'
import { 视频录制器 } from './video-editor-recorder'

export type 屏幕采集结果 = { stream: MediaStream; 桌面音频轨道: MediaStreamTrack | null; 录制麦克风: boolean }

/** 弹出采集设置并获取屏幕流, 用户取消时返回 null. */
export async function 选择并采集屏幕(录制器: 视频录制器): Promise<屏幕采集结果 | null> {
  let 结果: 屏幕采集结果
  if (window.electronAPI?.获取屏幕列表 !== undefined) {
    let 选择 = await 弹出Electron屏幕选择(录制器.获得视频码率(), 录制器.视频码率是否已锁定())
    if (选择 === null) return null
    录制器.设置视频码率(选择.视频码率)
    let constraints: 已审阅的any = {
      audio: 选择.录制系统音频 ? { mandatory: { chromeMediaSource: 'desktop' } } : false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: 选择.屏幕ID } },
    }
    let stream = await navigator.mediaDevices.getUserMedia(constraints)
    结果 = { stream, 桌面音频轨道: stream.getAudioTracks()[0] ?? null, 录制麦克风: 选择.录制麦克风 }
  } else {
    let 设置 = await 弹出浏览器采集设置(录制器.获得视频码率(), 录制器.视频码率是否已锁定())
    if (设置 === null) return null
    录制器.设置视频码率(设置.视频码率)
    let stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    结果 = { stream, 桌面音频轨道: stream.getAudioTracks()[0] ?? null, 录制麦克风: 设置.录制麦克风 }
  }
  await 设置屏幕原画采集(结果.stream)
  return 结果
}

export async function 获取麦克风轨道(): Promise<MediaStreamTrack> {
  try {
    let 麦克风流 = await navigator.mediaDevices.getUserMedia({ audio: true })
    let 麦克风轨道 = 麦克风流.getAudioTracks()[0]
    if (麦克风轨道 === undefined) throw new Error('没有可用的麦克风音轨')
    return 麦克风轨道
  } catch (错误) {
    throw new Error(`获取麦克风失败或未授权: ${String(错误)}`)
  }
}
