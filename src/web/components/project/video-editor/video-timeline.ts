import { 音量调整, 音量调整列表Schema } from '../../../../model/video-editing/audio-normalization'
import { 组件基类 } from '../../../base/base'
import { 创建元素 } from '../../../global/tools/create-element'
import { 视频片段 } from './video-preview'
import { 绘制刻度尺, 绘制波形 } from './video-timeline-canvas'
import { 插入尾部占位 } from './video-timeline-insert-tail'
import { 构建时间轴UI } from './video-timeline-ui'
import { 定位预览窗, 格式化时间 } from './video-timeline-utils'
import { 计算显示峰值, 计算显示最大峰值 } from './video-timeline-waveform'

type 发出事件类型 = { 进度跳转: number; 区域切换: number; 分割: number }
type 监听事件类型 = {}

export class 视频时间轴组件 extends 组件基类<发出事件类型, 监听事件类型> {
  static {
    this.注册组件('lsby-video-timeline', this)
  }

  private 轨道容器: HTMLElement | null = null
  private 内容层: HTMLElement | null = null
  private 交互层: HTMLElement | null = null
  private 画布容器: HTMLElement | null = null
  private 刻度尺画布: HTMLCanvasElement | null = null
  private 波形画布: HTMLCanvasElement | null = null
  private 播放头元素: HTMLElement | null = null
  private 分割按钮: HTMLButtonElement | null = null
  private 波形加载遮罩: HTMLElement | null = null
  private 预览分贝标签: HTMLElement | null = null

  private 默认缩放: number = 20
  private 当前缩放: number = this.默认缩放
  private 是否正在拖拽进度: boolean = false
  private 峰值数据: number[] | null = null
  private 音量调整: 音量调整[] = []
  private 真实时长: number = 0
  private 当前时间: number = 0
  private 剪辑区域: { start: number; end: number; 保留: boolean }[] = []
  private 录制起点: number | null = null
  private 插入尾部 = new 插入尾部占位()
  private 鼠标位置: { x: number; y: number } | null = null
  private 指针操作: {
    id: number
    类型: '进度' | '平移'
    起始X: number
    起始Y: number
    起始滚动: number
    已拖动: boolean
  } | null = null
  private 隐藏预览窗 = (): void => {
    if (this.预览窗 !== null) this.预览窗.style.display = 'none'
  }
  private 窗口尺寸变化 = (): void => {
    this.隐藏预览窗()
    this.调整画布尺寸()
  }
  private 全局最大峰值: number = 0
  private 已处理实时峰值数: number = 0

  private 预览视频: HTMLVideoElement | null = null
  private 预览窗: HTMLElement | null = null
  private 预览画布: HTMLCanvasElement | null = null
  private 预览时间标签: HTMLElement | null = null
  private 播放列表: 视频片段[] = []
  private 是否正在寻求预览: boolean = false

  private 观察器: ResizeObserver | null = null
  private 动画请求: number | null = null

  protected override async 当加载时(): Promise<void> {
    this.获得宿主样式().display = 'block'
    this.获得宿主样式().width = '100%'

    let UI = 构建时间轴UI(this.shadow)
    this.轨道容器 = UI.轨道容器
    this.内容层 = UI.内容层
    this.交互层 = UI.交互层
    this.画布容器 = UI.画布容器
    this.刻度尺画布 = UI.刻度尺画布
    this.波形画布 = UI.波形画布
    this.播放头元素 = UI.播放头元素
    this.分割按钮 = UI.分割按钮
    UI.容器.onpointermove = (事件): void => {
      if (事件.pointerType !== 'mouse') return
      this.鼠标位置 = { x: 事件.clientX, y: 事件.clientY }
      this.更新播放头()
    }
    UI.容器.onpointerleave = (): void => {
      this.鼠标位置 = null
      this.更新播放头()
    }
    UI.分割按钮.onpointerdown = (事件): void => 事件.stopPropagation()
    UI.分割按钮.onpointerup = (事件): void => 事件.stopPropagation()
    UI.分割按钮.onmousemove = (事件): void => 事件.stopPropagation()
    UI.分割按钮.onclick = (事件): void => {
      事件.stopPropagation()
      this.派发事件('分割', this.当前时间)
    }
    this.波形加载遮罩 = UI.波形加载遮罩
    this.预览窗 = UI.预览窗
    this.预览画布 = UI.预览画布
    this.预览时间标签 = UI.预览时间标签
    this.预览分贝标签 = UI.预览分贝标签

    this.轨道容器.onmouseleave = (): void => {
      if (this.预览窗 !== null) this.预览窗.style.display = 'none'
    }

    let 获取当前时间 = (e: { clientX: number }): number => {
      if (this.轨道容器 === null) return 0
      let 容器矩形 = this.轨道容器.getBoundingClientRect()
      let 相对X = e.clientX - 容器矩形.left + this.轨道容器.scrollLeft
      let 时间 = 相对X / this.当前缩放
      return Math.max(0, Math.min(this.真实时长, 时间))
    }

    let 容器移动逻辑 = (e: MouseEvent): void => {
      if (this.播放列表.length === 0 || this.真实时长 <= 0) {
        if (this.预览窗 !== null) this.预览窗.style.display = 'none'
        return
      }
      if (this.预览窗 === null || this.轨道容器 === null || this.指针操作 !== null) return

      if (this.预览视频 === null) {
        this.预览视频 = 创建元素('video')
        this.预览视频.muted = true
        this.预览视频.onseeked = (): void => {
          if (this.预览画布 !== null && this.预览视频 !== null) {
            let 上下文 = this.预览画布.getContext('2d')
            if (上下文 !== null) {
              上下文.drawImage(this.预览视频, 0, 0, 180, 101)
            }
          }
          this.是否正在寻求预览 = false
        }
      }
      this.预览窗.style.display = 'flex'

      let 容器矩形 = this.轨道容器.getBoundingClientRect()
      let 时间 = 获取当前时间(e)

      定位预览窗(this.预览窗, e.clientX, 容器矩形)

      if (this.预览时间标签 !== null) this.预览时间标签.textContent = 格式化时间(时间)

      let 目标片段 = this.播放列表.find((s) => 时间 >= s.start && 时间 < s.start + s.duration)
      if (目标片段 !== undefined) {
        if (this.预览分贝标签 !== null && this.峰值数据 !== null && this.全局最大峰值 > 0) {
          let 窗口大小 = 0.1 // 100ms 窗口
          let 半窗口点数 = Math.floor((窗口大小 * 100) / 2)
          let 中心索引 = Math.floor(时间 * 100)
          let 起始索引 = Math.max(0, 中心索引 - 半窗口点数)
          let 结束索引 = Math.min(this.峰值数据.length, 中心索引 + 半窗口点数)

          let 窗口最大 = 0
          for (let i = 起始索引; i < 结束索引; i++) {
            let p = 计算显示峰值(this.峰值数据[i] ?? 0, i, this.音量调整, this.录制起点)
            if (p > 窗口最大) 窗口最大 = p
          }

          let 相对百分比 = (窗口最大 / this.全局最大峰值) * 100
          let 强度 = 窗口最大 > 0 ? Math.max(0, 100 + 20 * Math.log10(窗口最大 / this.全局最大峰值)) : 0
          this.预览分贝标签.textContent = `${相对百分比.toFixed(1)}% / ${强度.toFixed(1)} dB`
        }

        if (!this.是否正在寻求预览) {
          this.是否正在寻求预览 = true
          if (this.预览视频.src !== 目标片段.url) {
            this.预览视频.src = 目标片段.url
          }
          this.预览视频.currentTime = 时间 - 目标片段.start + 目标片段.源起点
        }
      } else {
        if (this.预览画布 !== null) {
          let 上下文 = this.预览画布.getContext('2d')
          if (上下文 !== null) {
            上下文.fillStyle = '#000'
            上下文.fillRect(0, 0, this.预览画布.width, this.预览画布.height)
          }
        }
        if (this.预览分贝标签 !== null) {
          this.预览分贝标签.textContent = '0.0% / 0.0 dB'
        }
      }
    }

    this.内容层.onmousemove = 容器移动逻辑
    this.轨道容器.onmousemove = 容器移动逻辑

    this.轨道容器.onpointerdown = (e: PointerEvent): void => {
      if (e.button !== 0 || this.轨道容器 === null || this.真实时长 <= 0 || this.指针操作 !== null) return
      let 矩形 = this.轨道容器.getBoundingClientRect()
      let x = e.clientX - 矩形.left
      let y = e.clientY - 矩形.top
      if (x < 0 || x >= this.轨道容器.clientWidth || y < 0 || y >= this.轨道容器.clientHeight) return
      let 类型: '进度' | '平移' = y < 32 ? '进度' : '平移'
      this.指针操作 = {
        id: e.pointerId,
        类型,
        起始X: e.clientX,
        起始Y: e.clientY,
        起始滚动: this.轨道容器.scrollLeft,
        已拖动: false,
      }
      this.轨道容器.setPointerCapture(e.pointerId)
      if (this.预览窗 !== null) this.预览窗.style.display = 'none'
      if (类型 === '进度') {
        this.是否正在拖拽进度 = true
        let 时间 = 获取当前时间(e)
        this.当前时间 = 时间
        this.更新播放头()
        this.派发事件('进度跳转', 时间)
      }
      e.preventDefault()
    }

    this.轨道容器.onpointermove = (e: PointerEvent): void => {
      let 操作 = this.指针操作
      if (操作 === null || 操作.id !== e.pointerId || this.轨道容器 === null) return
      if (操作.类型 === '进度') {
        let 时间 = 获取当前时间(e)
        this.当前时间 = 时间
        this.更新播放头()
        this.派发事件('进度跳转', 时间)
      } else {
        let 差值 = e.clientX - 操作.起始X
        if (Math.hypot(差值, e.clientY - 操作.起始Y) > 5) 操作.已拖动 = true
        if (操作.已拖动) {
          this.轨道容器.style.cursor = 'grabbing'
          this.轨道容器.scrollLeft = 操作.起始滚动 - 差值
        }
      }
    }

    this.轨道容器.onpointerup = (e: PointerEvent): void => {
      let 操作 = this.指针操作
      if (操作 === null || 操作.id !== e.pointerId || this.轨道容器 === null) return
      if (
        操作.类型 === '平移' &&
        操作.已拖动 === false &&
        Math.hypot(e.clientX - 操作.起始X, e.clientY - 操作.起始Y) <= 5
      ) {
        let 矩形 = this.轨道容器.getBoundingClientRect()
        let 时间 = (e.clientX - 矩形.left + this.轨道容器.scrollLeft) / this.当前缩放
        if (时间 >= 0 && 时间 < this.真实时长) this.派发事件('区域切换', 时间)
      }
      this.结束指针操作()
    }
    this.轨道容器.onpointercancel = (e: PointerEvent): void => {
      if (this.指针操作?.id === e.pointerId) this.结束指针操作()
    }
    this.轨道容器.onlostpointercapture = (e: PointerEvent): void => {
      if (this.指针操作?.id === e.pointerId) this.结束指针操作()
    }

    this.轨道容器.onwheel = (e: WheelEvent): void => {
      e.preventDefault()

      if (e.ctrlKey || e.metaKey || e.deltaY !== 0) {
        let 缩放因子 = e.deltaY > 0 ? 0.9 : 1.1
        let 新缩放 = this.当前缩放 * 缩放因子

        let 锚点时间 = 获取当前时间(e)
        if (this.轨道容器 === null) throw new Error('意外的空值')
        let 容器矩形 = this.轨道容器.getBoundingClientRect()
        let 锚点相对视口X = e.clientX - 容器矩形.left

        this.执行缩放(新缩放, 锚点时间, 锚点相对视口X)
      } else if (e.deltaX !== 0) {
        if (this.轨道容器 === null) throw new Error('意外的空值')
        this.轨道容器.scrollLeft += e.deltaX
      }
    }

    this.轨道容器.onscroll = (): void => {
      this.触发重绘()
    }

    this.轨道容器.oncontextmenu = (e: MouseEvent): void => {
      e.preventDefault()
    }

    this.观察器 = new ResizeObserver((): void => {
      this.调整画布尺寸()
    })
    this.观察器.observe(this.轨道容器)
    window.addEventListener('resize', this.窗口尺寸变化)
    window.addEventListener('scroll', this.隐藏预览窗, true)

    // 立即触发一次重绘，确保初始化时可见
    this.调整画布尺寸()
  }

  protected override async 当卸载时(): Promise<void> {
    if (this.观察器 !== null && this.轨道容器 !== null) {
      this.观察器.unobserve(this.轨道容器)
      this.观察器.disconnect()
    }
    this.结束指针操作()
    window.removeEventListener('resize', this.窗口尺寸变化)
    window.removeEventListener('scroll', this.隐藏预览窗, true)
    if (this.动画请求 !== null) {
      cancelAnimationFrame(this.动画请求)
      this.动画请求 = null
    }
    this.清理预览()
  }

  private 清理预览(): void {
    if (this.预览窗 !== null) this.预览窗.style.display = 'none'
    if (this.预览视频 !== null) {
      this.预览视频.onseeked = null
      this.预览视频.removeAttribute('src')
      this.预览视频.load()
      this.预览视频 = null
    }
    this.是否正在寻求预览 = false
    this.预览画布?.getContext('2d')?.clearRect(0, 0, this.预览画布.width, this.预览画布.height)
    if (this.预览时间标签 !== null) this.预览时间标签.textContent = ''
    if (this.预览分贝标签 !== null) this.预览分贝标签.textContent = ''
  }

  private 结束指针操作(): void {
    let 操作 = this.指针操作
    this.指针操作 = null
    this.是否正在拖拽进度 = false
    if (this.轨道容器 !== null) {
      this.轨道容器.style.cursor = 'default'
      if (操作 !== null && this.轨道容器.hasPointerCapture(操作.id)) this.轨道容器.releasePointerCapture(操作.id)
    }
  }

  private 调整画布尺寸(): void {
    if (this.画布容器 === null || this.刻度尺画布 === null || this.波形画布 === null) return
    let rect = this.画布容器.getBoundingClientRect()
    let dpr = (window.devicePixelRatio as number | undefined) ?? 1

    let newWidth = rect.width * dpr
    let newHeight = (rect.height - 32) * dpr
    if (this.波形画布.width !== newWidth || this.波形画布.height !== newHeight) {
      this.刻度尺画布.width = newWidth
      this.刻度尺画布.height = 32 * dpr
      this.波形画布.width = newWidth
      this.波形画布.height = newHeight
      this.触发重绘()
    }
  }

  private 触发重绘(): void {
    if (this.动画请求 !== null) {
      return
    }
    this.动画请求 = requestAnimationFrame((): void => {
      this.动画请求 = null
      let 参数 = {
        当前缩放: this.当前缩放,
        真实时长: this.真实时长,
        峰值数据: this.峰值数据,
        音量调整: this.音量调整,
        录制起点: this.录制起点,
        滚动距离: this.轨道容器?.scrollLeft ?? 0,
        视口宽度: this.轨道容器?.clientWidth ?? 0,
        像素比: (window.devicePixelRatio as number | undefined) ?? 1,
      }
      if (this.刻度尺画布 !== null) 绘制刻度尺(this.刻度尺画布, 参数)
      if (this.波形画布 !== null) 绘制波形(this.波形画布, 参数)
      this.更新播放头()
    })
  }

  public 设置排除片段(片段: { start: number; end: number }[]): void {
    this.设置剪辑区域(片段.map((项) => ({ ...项, 保留: false })))
  }

  public 设置剪辑区域(区域: { start: number; end: number; 保留: boolean }[]): void {
    this.剪辑区域 = 区域
    this.渲染剪辑区域()
    this.更新播放头()
  }

  /** 插入录制时传入插入点之后的内容时长, 时间轴在新录制末尾显示占位块. */
  public 设置录制起点(起点: number | null, 插入尾部时长: number | null = null): void {
    this.录制起点 = 起点
    this.插入尾部.设置时长(起点 === null ? null : 插入尾部时长)
    this.全局最大峰值 = 计算显示最大峰值(this.峰值数据, this.音量调整, 起点)
    this.触发重绘()
    this.渲染剪辑区域()
    this.更新播放头()
  }

  private 渲染剪辑区域(): void {
    if (this.交互层 === null) return
    this.交互层.replaceChildren()
    for (let 区域 of this.剪辑区域) {
      if (this.录制起点 !== null && 区域.start >= this.录制起点) continue
      let 结束 = this.录制起点 === null ? 区域.end : Math.min(区域.end, this.录制起点)
      let div = 创建元素('div', {
        style: {
          position: 'absolute',
          left: `${区域.start * this.当前缩放}px`,
          width: `${(结束 - 区域.start) * this.当前缩放}px`,
          top: '0',
          height: '100%',
          borderLeft: '1px solid rgba(239, 68, 68, 0.6)',
          borderRight: 结束 === 区域.end ? '1px solid rgba(239, 68, 68, 0.6)' : 'none',
          boxSizing: 'border-box',
          pointerEvents: 'none',
        },
      })
      if (区域.保留 === false) {
        div.style.background = `repeating-linear-gradient(
          45deg,
          rgba(239, 68, 68, 0.05),
          rgba(239, 68, 68, 0.05) 10px,
          rgba(239, 68, 68, 0.15) 10px,
          rgba(239, 68, 68, 0.15) 20px
        )`
      }
      this.交互层.append(div)
    }
    this.交互层.append(this.插入尾部.获得元素())
    this.插入尾部.定位(this.真实时长 * this.当前缩放)
  }

  private 执行缩放(值: number, 锚点时间?: number, 锚点偏移?: number): void {
    let 最大缩放 = 1000
    let 实际缩放 = Math.max(0.1, Math.min(值, 最大缩放))
    let 旧缩放 = this.当前缩放
    this.当前缩放 = 实际缩放

    let 额外宽度 = this.轨道容器?.clientWidth ?? 0
    let 总宽度 = Math.max(0, this.真实时长) * 实际缩放 + 额外宽度
    if (this.内容层 !== null) this.内容层.style.width = `${总宽度}px`
    if (this.交互层 !== null) this.交互层.style.width = `${总宽度}px`

    if (this.轨道容器 === null || this.真实时长 <= 0) {
      this.渲染剪辑区域()
      this.触发重绘()
      return
    }

    let 实际锚点时间 = 锚点时间 ?? this.当前时间
    let 实际锚点偏移 = 锚点偏移 ?? 实际锚点时间 * 旧缩放 - this.轨道容器.scrollLeft

    this.当前缩放 = 实际缩放

    总宽度 = this.真实时长 * 实际缩放 + 额外宽度
    if (this.内容层 !== null) this.内容层.style.width = `${总宽度}px`
    if (this.交互层 !== null) this.交互层.style.width = `${总宽度}px`

    this.轨道容器.scrollLeft = 实际锚点时间 * 实际缩放 - 实际锚点偏移

    this.渲染剪辑区域()
    this.触发重绘()
  }

  public 同步进度(时间: number): void {
    if (this.是否正在拖拽进度) return
    this.当前时间 = 时间
    this.更新播放头()

    if (this.轨道容器 !== null && this.指针操作 === null) {
      let x = 时间 * this.当前缩放
      let viewWidth = this.轨道容器.clientWidth
      let sl = this.轨道容器.scrollLeft
      if (x > sl + viewWidth * 0.8) {
        this.轨道容器.scrollLeft = x - viewWidth * 0.8
      } else if (x < sl) {
        this.轨道容器.scrollLeft = x
      }
    }
  }

  public 获取峰值数据(): number[] | null {
    return this.峰值数据
  }

  public 设置音量调整(调整: 音量调整[]): void {
    this.音量调整 = 音量调整列表Schema.parse(调整)
    this.全局最大峰值 = 计算显示最大峰值(this.峰值数据, this.音量调整, this.录制起点)
    this.隐藏预览窗()
    this.触发重绘()
  }

  public 获取当前时间(): number {
    return this.当前时间
  }

  public 设置峰值数据(数据: number[], 样本率: number = 100, 自动适应缩放: boolean = true): void {
    this.峰值数据 = 数据
    this.已处理实时峰值数 = 数据.length
    this.真实时长 = Math.max(数据.length / 样本率, ...this.播放列表.map((片段) => 片段.start + 片段.duration))
    this.全局最大峰值 = 计算显示最大峰值(this.峰值数据, this.音量调整, this.录制起点)
    if (this.真实时长 > 0) {
      if (自动适应缩放) {
        let 视口宽度 = this.轨道容器?.clientWidth ?? 1000
        this.当前缩放 = Math.max(this.默认缩放, 视口宽度 / this.真实时长)
      }
    }
    this.执行缩放(this.当前缩放)
  }

  public 更新实时峰值数据(数据: number[], 样本率: number): void {
    let 追加起点 = this.峰值数据 === 数据 && this.已处理实时峰值数 <= 数据.length ? this.已处理实时峰值数 : 0
    if (追加起点 === 0) this.全局最大峰值 = 0
    for (let i = 追加起点; i < 数据.length; i++) {
      let 峰值 = 计算显示峰值(数据[i] ?? 0, i, this.音量调整, this.录制起点)
      if (峰值 > this.全局最大峰值) this.全局最大峰值 = 峰值
    }
    this.峰值数据 = 数据
    this.已处理实时峰值数 = 数据.length
    this.真实时长 = 数据.length / 样本率
    this.插入尾部.定位(this.真实时长 * this.当前缩放)
    let 额外宽度 = this.轨道容器?.clientWidth ?? 0
    let 总宽度 = Math.max(0, this.真实时长) * this.当前缩放 + 额外宽度
    if (this.内容层 !== null) this.内容层.style.width = `${总宽度}px`
    if (this.交互层 !== null) this.交互层.style.width = `${总宽度}px`
    this.触发重绘()
  }

  public 设置播放列表(列表: 视频片段[]): void {
    this.清理预览()
    this.播放列表 = 列表
  }

  private 更新播放头(): void {
    if (this.播放头元素 === null) return
    let scrollLeft = this.轨道容器?.scrollLeft ?? 0
    let logicX = this.currentLogicX(scrollLeft)
    if (this.分割按钮 !== null) {
      this.分割按钮.disabled =
        this.录制起点 !== null ||
        this.剪辑区域.some((区域) => this.当前时间 > 区域.start && this.当前时间 < 区域.end) === false
      this.分割按钮.style.left = `${logicX}px`
      let 矩形 = this.轨道容器?.getBoundingClientRect()
      let 靠近 =
        this.鼠标位置 !== null &&
        矩形 !== undefined &&
        Math.abs(this.鼠标位置.x - 矩形.left - logicX) <= 24 &&
        this.鼠标位置.y >= 矩形.top &&
        this.鼠标位置.y <= 矩形.bottom
      this.分割按钮.dataset['nearPlayhead'] = String(靠近)
    }
    if (logicX < -10 || logicX > (this.轨道容器?.clientWidth ?? 0) + 10) {
      this.播放头元素.style.display = 'none'
      if (this.分割按钮 !== null) this.分割按钮.style.display = 'none'
    } else {
      this.播放头元素.style.display = 'block'
      if (this.分割按钮 !== null) this.分割按钮.style.display = 'flex'
      this.播放头元素.style.transform = `translateX(${logicX}px)`
    }
  }

  private currentLogicX(scrollLeft: number): number {
    return this.当前时间 * this.当前缩放 - scrollLeft
  }
}
