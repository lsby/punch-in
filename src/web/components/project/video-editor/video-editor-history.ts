import { 音量调整 } from '../../../../model/video-editing/audio-normalization'
import { 视频滤镜状态 } from '../../../../model/video-editing/video-filters'
import { 视频区域 } from '../../../../model/video-editing/video-regions'
import { 视频片段 } from './video-editor-media'

export type 编辑器状态 = {
  切片列表: 视频片段[]
  实时波形数据: number[]
  区域列表: 视频区域[]
  音量调整: 音量调整[]
  滤镜状态: 视频滤镜状态
  当前时间: number
}
export type 历史状态 = {
  切片列表: 视频片段[]
  实时波形数据: Float32Array<ArrayBuffer>
  区域列表: 视频区域[]
  音量调整: 音量调整[]
  滤镜状态: 视频滤镜状态
  当前时间: number
}

let 最大历史内存字节数 = 32 * 1024 * 1024

export function 限制历史内存(历史栈: 历史状态[], 重做栈: 历史状态[]): void {
  let 计算历史内存 = (): number => [...历史栈, ...重做栈].reduce((总数, 状态) => 总数 + 状态.实时波形数据.byteLength, 0)
  while (历史栈.length + 重做栈.length > 50 || 计算历史内存() > 最大历史内存字节数) {
    if (历史栈.length > 0) 历史栈.shift()
    else if (重做栈.length > 0) 重做栈.shift()
    else break
  }
}
