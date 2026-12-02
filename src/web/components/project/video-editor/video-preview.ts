import { 音量调整 } from '../../../../model/video-editing/audio-normalization'
import { 组件基类 } from '../../../base/base'
import { 创建元素 } from '../../../global/tools/create-element'
import { 视频片段 } from './video-editor-media'
import { 视频预览音频 } from './video-preview-audio'

export type { 视频片段 } from './video-editor-media'

type 发出事件类型 = { 播放状态变化: boolean; 进度变化: number }
type 监听事件类型 = {}

function 计算局部跳转时间(播放器: HTMLVideoElement, 片段: 视频片段, 全局时间: number): number {
  let 片段终点 = 片段.源起点 + 片段.duration
  let 终点 = Number.isFinite(播放器.duration) ? Math.min(片段终点, 播放器.duration) : 片段终点
  return Math.max(片段.源起点, Math.min(终点, 全局时间 - 片段.start + 片段.源起点))
}

function 局部转全局时间(片段: 视频片段, 局部时间: number): number {
  return 片段.start + 局部时间 - 片段.源起点
}

export class 视频预览组件 extends 组件基类<发出事件类型, 监听事件类型> {
  static {
    this.注册组件('lsby-video-preview', this)
  }

  private 音频 = new 视频预览音频()
  private 允许播放 = true
  private 禁用提示 = '滤镜计算中'
  private 播放器: HTMLVideoElement | null = null
  private 进度循环ID: number | null = null
  private 状态标签: HTMLDivElement | null = null
  private 中心图标容器: HTMLDivElement | null = null
  private 反馈动画定时器ID: any = null
  private 排除片段: { start: number; end: number }[] = []
  private 上一个跳越的片段: { start: number; end: number } | null = null

  private 播放列表: 视频片段[] = []
  private 当前播放索引: number = -1
  private 当前全局时间: number = 0
  private 待跳转时间: number | null = null

  private 键盘监听器: (e: KeyboardEvent) => void = (e) => {
    if (e.code === 'Space') {
      e.preventDefault()
      this.切换播放状态()
    }
  }

  protected override async 当加载时(): Promise<void> {
    this.获得宿主样式().display = 'flex'
    this.获得宿主样式().flex = '1'
    this.获得宿主样式().minHeight = '0'
    this.获得宿主样式().width = '100%'

    let 容器 = 创建元素('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        backgroundColor: '#000',
        borderRadius: '16px',
        overflow: 'hidden',
        boxShadow: '0 12px 48px rgba(0,0,0,0.5)',
        position: 'relative',
        border: '1px solid #333',
      },
    })

    // 创建播放器
    let video = 创建元素('video', {
      style: {
        position: 'absolute',
        top: '0',
        left: '0',
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        backgroundColor: '#000',
        cursor: 'pointer',
        opacity: '1',
        zIndex: '1',
        pointerEvents: 'auto',
      },
    })

    video.onclick = (): void => {
      this.切换播放状态()
    }

    video.onplay = (): void => {
      if (video.srcObject === null) {
        this.开始进度循环()
        this.同步音量()
      }
    }

    video.onpause = (): void => {
      // 如果是因为播放结束而暂停，并且不是最后一个片段，那么交给 onended 处理，不要打断状态
      if (video.ended && this.当前播放索引 < this.播放列表.length - 1) {
        return
      }
      this.停止进度循环()
      this.同步音量(false)
      this.更新状态标签(false)
    }

    video.onplaying = (): void => {
      if (video.srcObject === null) {
        this.同步音量()
        this.更新状态标签(true)
      } else this.更新状态标签(false, '屏幕已就绪')
    }

    video.onwaiting = (): void => {
      this.同步音量(false)
      this.更新状态标签(true, '正在缓冲...')
    }

    video.onended = (): void => {
      if (this.当前播放索引 < this.播放列表.length - 1) {
        let 当前片段 = this.播放列表[this.当前播放索引]
        let 下一个片段 = this.播放列表[this.当前播放索引 + 1]
        if (当前片段 !== undefined && 下一个片段 !== undefined) {
          let 全局时间 = 局部转全局时间(当前片段, video.currentTime)
          this.当前播放索引++
          video.src = 下一个片段.url
          video.currentTime = 计算局部跳转时间(video, 下一个片段, 全局时间)
          void video.play().catch(() => {})
          this.开始进度循环()
          return
        }
      }
      this.停止进度循环()
      this.更新状态标签(false)
      this.派发事件('播放状态变化', false)
    }

    video.onloadedmetadata = (): void => {
      let 目标时间 = this.待跳转时间
      let 片段 = this.播放列表[this.当前播放索引]
      if (目标时间 !== null && 片段 !== undefined) video.currentTime = 计算局部跳转时间(video, 片段, 目标时间)
    }

    video.onseeking = (): void => {
      this.同步音量(false)
    }

    video.onratechange = (): void => {
      this.同步音量()
    }

    video.onseeked = (): void => {
      this.同步音量()
      let 目标时间 = this.待跳转时间
      let 片段 = this.播放列表[this.当前播放索引]
      if (目标时间 === null || 片段 === undefined || video.readyState < 1 || video.seeking) return
      let 局部时间 = 计算局部跳转时间(video, 片段, 目标时间)
      if (Math.abs(video.currentTime - 局部时间) > 0.05) return
      this.待跳转时间 = null
      this.派发事件('进度变化', 目标时间)
    }

    video.ontimeupdate = (): void => {
      if (this.待跳转时间 !== null || video.seeking) return
      if (video.paused && video.srcObject === null) {
        let 当前片段 = this.播放列表[this.当前播放索引]
        if (当前片段 !== undefined) {
          this.当前全局时间 = 局部转全局时间(当前片段, video.currentTime)
          this.派发事件('进度变化', this.当前全局时间)
        }
      }
    }

    this.播放器 = video
    容器.append(video)

    // 状态标签 (右上角)
    this.状态标签 = 创建元素('div', {
      style: {
        position: 'absolute',
        top: '16px',
        right: '16px',
        padding: '6px 12px',
        borderRadius: '20px',
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.2)',
        color: '#fff',
        fontSize: '12px',
        fontWeight: '500',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        pointerEvents: 'none',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        opacity: '0.8',
        boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
        zIndex: '10',
      },
    })
    this.更新状态标签(false)
    容器.append(this.状态标签)

    // 中心图标容器 (用于切换时的反馈)
    this.中心图标容器 = 创建元素('div', {
      style: {
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%) scale(0.8)',
        width: '80px',
        height: '80px',
        borderRadius: '50%',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: '0',
        transition: 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        zIndex: '11',
      },
    })
    容器.append(this.中心图标容器)

    this.shadow.append(容器)

    // 键盘监听
    window.addEventListener('keydown', this.键盘监听器)
  }

  protected override async 当卸载时(): Promise<void> {
    this.停止进度循环()
    window.removeEventListener('keydown', this.键盘监听器)
    if (this.播放器 !== null) {
      this.播放器.pause()
      this.播放器.src = ''
      this.播放器.load()
    }
    await this.音频.关闭()
  }

  private 开始进度循环(): void {
    if (this.进度循环ID !== null) return
    let 循环 = (): void => {
      let video = this.播放器
      if (video !== null && !video.paused) {
        if (video.srcObject !== null) {
          this.进度循环ID = null
          return
        }
        if (this.待跳转时间 !== null || video.seeking) {
          this.进度循环ID = requestAnimationFrame(循环)
          return
        }
        let 当前片段 = this.播放列表[this.当前播放索引]
        if (当前片段 === undefined) {
          this.进度循环ID = requestAnimationFrame(循环)
          return
        }

        let 局部时间 = video.currentTime
        let 全局时间 = 局部转全局时间(当前片段, 局部时间)
        let 片段终点 = 当前片段.源起点 + 当前片段.duration

        if (局部时间 >= 片段终点 && this.当前播放索引 < this.播放列表.length - 1) {
          let 下一个片段 = this.播放列表[this.当前播放索引 + 1]
          if (下一个片段 !== undefined) {
            this.当前播放索引++
            // 切开的同一录制文件只需跳转, 不重新加载
            if (video.src !== 下一个片段.url) {
              video.src = 下一个片段.url
              video.currentTime = Math.max(下一个片段.源起点, 全局时间 - 下一个片段.start + 下一个片段.源起点)
              void video.play().catch(() => {})
            } else {
              video.currentTime = 计算局部跳转时间(video, 下一个片段, 全局时间)
            }
            this.进度循环ID = requestAnimationFrame(循环)
            return
          }
        } else if (局部时间 >= 片段终点 && this.当前播放索引 === this.播放列表.length - 1) {
          video.pause()
          this.更新状态标签(false)
          this.派发事件('播放状态变化', false)
        }

        this.当前全局时间 = 全局时间

        let 命中的片段 = this.排除片段.find((s) => 全局时间 >= s.start && 全局时间 < s.end)

        if (命中的片段 !== undefined) {
          // 如果刚刚已经对这个片段发出过跳越指令，由于视频关键帧或浮点数问题可能还没完全爬出这个区间
          // 我们就不再重复发跳越指令，让播放器自然播放完这最后一点点误差时间
          if (this.上一个跳越的片段 !== 命中的片段) {
            this.上一个跳越的片段 = 命中的片段
            this.跳转(命中的片段.end)
          }
        } else {
          this.上一个跳越的片段 = null
          this.派发事件('进度变化', 全局时间)
        }
        this.进度循环ID = requestAnimationFrame(循环)
      } else {
        this.进度循环ID = null
      }
    }
    this.进度循环ID = requestAnimationFrame(循环)
  }

  private 停止进度循环(): void {
    if (this.进度循环ID !== null) {
      cancelAnimationFrame(this.进度循环ID)
      this.进度循环ID = null
    }
  }

  private 同步音量(播放中?: boolean): void {
    let video = this.播放器
    if (video === null || video.srcObject !== null) return
    let 片段 = this.播放列表[this.当前播放索引]
    if (片段 === undefined) return
    this.音频.同步(
      局部转全局时间(片段, video.currentTime),
      播放中 ?? (video.paused === false && video.seeking === false),
      video.playbackRate,
    )
  }

  private 准备音频(): boolean {
    let video = this.播放器
    if (video === null || video.srcObject !== null) return true
    let 上下文: AudioContext | null
    try {
      上下文 = this.音频.准备(video)
    } catch (错误) {
      video.pause()
      this.更新状态标签(false, '音频预览不可用')
      throw 错误
    }
    this.同步音量()
    if (上下文 !== null && 上下文.state !== 'running') {
      video.pause()
      this.更新状态标签(false, '点击画面启用音频')
      void 上下文
        .resume()
        .then(() => {
          this.同步音量(false)
          this.更新状态标签(false, '音频已就绪，请点击播放')
        })
        .catch((错误: Error) => {
          this.更新状态标签(false, `音频启动失败：${错误.message}`)
        })
      return false
    }
    return true
  }

  public 设置音量调整(调整: 音量调整[]): void {
    this.音频.设置调整(调整)
    if (this.播放器 !== null && this.播放器.paused === false && this.播放器.srcObject === null) this.准备音频()
    this.同步音量()
  }

  public 设置排除片段(片段: { start: number; end: number }[]): void {
    this.排除片段 = 片段
    this.上一个跳越的片段 = null
  }

  public 获取视频时长(): number {
    if (this.播放列表.length === 0) return 0
    let last = this.播放列表[this.播放列表.length - 1]
    return last !== undefined ? last.start + last.duration : 0
  }

  public 设置播放列表(列表: 视频片段[], 当前时间: number = this.当前全局时间): void {
    this.播放列表 = 列表
    this.跳转(当前时间)
  }

  public 暂停(): void {
    this.播放器?.pause()
    this.停止进度循环()
  }

  public 设置允许播放(允许: boolean, 提示: string = '滤镜计算中'): void {
    this.允许播放 = 允许
    this.禁用提示 = 提示
    if (允许 === false) this.暂停()
    this.更新状态标签(false)
  }

  public 设置视频流(流: MediaStream | null): void {
    void this.log.info('设置视频流')
    if (this.播放器 === null) return
    this.待跳转时间 = null
    this.停止进度循环()
    this.播放器.pause()
    this.同步音量(false)
    this.播放器.srcObject = 流
    this.播放器.src = ''
    if (流 !== null) {
      this.播放器.muted = true // 录制时避免回音
      void this.播放器.play().catch(() => {})
    }
  }

  public 切换播放状态(): void {
    if (this.允许播放 === false) return
    if (this.播放器 === null) return
    if (this.播放列表.length === 0 && this.播放器.srcObject === null) return

    if (this.播放器.paused) {
      if (this.播放列表.length > 0) {
        let lastSegment = this.播放列表[this.播放列表.length - 1]
        if (lastSegment !== undefined) {
          let endTime = lastSegment.start + lastSegment.duration
          let isEnded = this.当前播放索引 === this.播放列表.length - 1 && this.播放器.ended
          if (isEnded || this.当前全局时间 >= endTime - 0.1) {
            this.跳转(0)
          }
        }
      }

      if (this.准备音频() === false) return
      void this.播放器.play()
      this.派发事件('播放状态变化', true)
      this.执行状态反馈(true)
    } else {
      this.播放器.pause()
      this.派发事件('播放状态变化', false)
      this.执行状态反馈(false)
    }
  }

  private 更新状态标签(正在播放: boolean, 额外文本?: string): void {
    if (this.允许播放 === false) 额外文本 = this.禁用提示
    if (this.状态标签 === null) return
    let 文本 = 额外文本 ?? (正在播放 ? '正在播放' : '已暂停')
    let 颜色 = 正在播放 ? '#4caf50' : '#ff9800'

    if (额外文本 !== undefined) 颜色 = '#2196f3'

    this.状态标签.innerHTML = `
      <div style="width: 8px; height: 8px; border-radius: 50%; background-color: ${颜色}; box-shadow: 0 0 8px ${颜色};"></div>
      <span>${文本}</span>
    `
    this.状态标签.style.borderColor =
      额外文本 !== undefined
        ? 'rgba(33, 150, 243, 0.4)'
        : 正在播放
          ? 'rgba(76, 175, 80, 0.4)'
          : 'rgba(255, 152, 0, 0.4)'
  }

  private 执行状态反馈(正在播放: boolean): void {
    if (this.中心图标容器 === null) return

    if (this.反馈动画定时器ID !== null) {
      clearTimeout(this.反馈动画定时器ID)
      this.反馈动画定时器ID = null
    }

    let 图标 = 正在播放
      ? '<svg viewBox="0 0 24 24" width="40" height="40" fill="white"><path d="M8 5v14l11-7z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="40" height="40" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'

    this.中心图标容器.innerHTML = 图标

    this.中心图标容器.style.opacity = '1'
    this.中心图标容器.style.transform = 'translate(-50%, -50%) scale(1)'

    this.反馈动画定时器ID = setTimeout(() => {
      if (this.中心图标容器 !== null) {
        this.中心图标容器.style.opacity = '0'
        this.中心图标容器.style.transform = 'translate(-50%, -50%) scale(1.5)'
        this.反馈动画定时器ID = setTimeout(() => {
          if (this.中心图标容器 !== null && this.中心图标容器.style.opacity === '0') {
            this.中心图标容器.style.transform = 'translate(-50%, -50%) scale(0.8)'
          }
          this.反馈动画定时器ID = null
        }, 400)
      }
    }, 600)
  }

  public 跳转(全局时间: number): void {
    this.当前全局时间 = 全局时间
    if (this.播放器 !== null) {
      if (this.播放列表.length === 0) {
        this.待跳转时间 = null
        this.当前播放索引 = -1
        this.播放器.src = ''
        this.播放器.load()
        this.更新状态标签(false)
        return
      }

      let 目标索引 = this.播放列表.findIndex((p) => 全局时间 >= p.start && 全局时间 < p.start + p.duration)
      if (目标索引 === -1) {
        let 最后一个 = this.播放列表[this.播放列表.length - 1]
        if (最后一个 !== undefined && 全局时间 >= 最后一个.start + 最后一个.duration) {
          目标索引 = this.播放列表.length - 1
        }
      }

      if (目标索引 !== -1) {
        let 目标片段 = this.播放列表[目标索引]
        if (目标片段 !== undefined) {
          this.待跳转时间 = 全局时间
          this.音频.同步(全局时间, false, this.播放器.playbackRate)
          let 原本在播放 = !this.播放器.paused

          if (this.播放器.src !== 目标片段.url) {
            this.播放器.src = 目标片段.url
            this.播放器.muted = false
          }
          this.当前播放索引 = 目标索引

          let 局部时间 = 计算局部跳转时间(this.播放器, 目标片段, 全局时间)
          if (this.播放器.readyState >= 1) this.播放器.currentTime = 局部时间

          this.更新状态标签(原本在播放)
          if (原本在播放) {
            void this.播放器.play().catch(() => {})
          }
        }
      }
    }
  }
}
