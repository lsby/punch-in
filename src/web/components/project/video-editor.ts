import { 切分区域, 视频区域, 计算排除, 设置区域状态 } from '../../../model/video-editing/video-regions'
import { 组件基类 } from '../../base/base'
import { 视频混音器组件 } from './video-editor/video-audio-mixer'
import { 弹出Electron屏幕选择, 弹出浏览器采集设置 } from './video-editor/video-capture-dialog'
import { 视频音频分析器, 音频轨道来源 } from './video-editor/video-editor-audio'
import { 视频录制器 } from './video-editor/video-editor-recorder'
import { 打开自动剪辑配置 } from './video-editor/video-editor-rule-modal'
import { 创建历史快捷键监听器 } from './video-editor/video-editor-shortcuts'
import { 创建控制栏, 控制栏按钮集合, 构建编辑器主体 } from './video-editor/video-editor-ui'
import { 计算匹配片段 } from './video-editor/video-editor-utils'
import { 显示视频导出面板 } from './video-editor/video-export-dialog'
import { 视频片段, 视频预览组件 } from './video-editor/video-preview'
import { 视频本地存储 } from './video-editor/video-storage'
import { 显示存储管理面板, 格式化字节数, 格式化时长, 计算可录制秒数 } from './video-editor/video-storage-panel'
import { 视频时间轴组件 } from './video-editor/video-timeline'

type 发出事件类型 = {}
type 监听事件类型 = {}
type 编辑器状态 = { 切片列表: 视频片段[]; 实时波形数据: number[]; 区域列表: 视频区域[]; 当前时间: number }
type 历史状态 = {
  切片列表: 视频片段[]
  实时波形数据: Float32Array<ArrayBuffer>
  区域列表: 视频区域[]
  当前时间: number
}

let 最大历史内存字节数 = 32 * 1024 * 1024

export class 视频剪辑页面组件 extends 组件基类<发出事件类型, 监听事件类型> {
  static {
    this.注册组件('lsby-video-editor', this)
  }

  private 预览组件: 视频预览组件 | null = null
  private 时间轴组件: 视频时间轴组件 | null = null
  private 混音器组件: 视频混音器组件 | null = null

  private 当前媒体流: MediaStream | null = null
  private 当前音频轨道来源: 音频轨道来源 = { 桌面音频轨道: null, 麦克风轨道: null }
  private 是否录制麦克风 = false
  private 本地存储 = new 视频本地存储()
  private 录制器 = new 视频录制器(this.本地存储)
  private 音频分析器 = new 视频音频分析器()
  private 控制栏按钮: 控制栏按钮集合 | null = null
  private 存储刷新定时器: number | null = null
  private 正在执行空间保护 = false
  private 已提示空间不足 = false
  private 录制启动任务: Promise<void> | null = null
  private 是否已暂停录制 = false

  private 历史栈: 历史状态[] = []
  private 重做栈: 历史状态[] = []
  private 区域列表: 视频区域[] = []
  private 正在保存剪辑 = false
  private 当前排除片段: { start: number; end: number }[] = []
  private 历史快捷键监听器 = 创建历史快捷键监听器(
    (): boolean => this.是否忙碌(),
    (): Promise<void> => this.执行历史切换(this.历史栈, this.重做栈),
    (): Promise<void> => this.执行历史切换(this.重做栈, this.历史栈),
  )

  private 是否忙碌(): boolean {
    return this.录制器.是否忙碌() || this.正在保存剪辑 || this.录制启动任务 !== null
  }

  private 保存历史(状态: 历史状态): void {
    this.历史栈.push(状态)
    this.重做栈 = []
    this.限制历史内存()
  }

  private 创建历史状态(): 历史状态 {
    return {
      切片列表: structuredClone(this.录制器.切片列表),
      实时波形数据: Float32Array.from(this.录制器.实时波形数据),
      区域列表: structuredClone(this.区域列表),
      当前时间: this.时间轴组件?.获取当前时间() ?? 0,
    }
  }

  private 限制历史内存(): void {
    while (this.历史栈.length + this.重做栈.length > 50 || this.计算历史内存() > 最大历史内存字节数) {
      if (this.历史栈.length > 0) this.历史栈.shift()
      else if (this.重做栈.length > 0) this.重做栈.shift()
      else break
    }
  }

  private 计算历史内存(): number {
    return [...this.历史栈, ...this.重做栈].reduce((总数, 状态) => 总数 + 状态.实时波形数据.byteLength, 0)
  }

  private 应用状态(状态: 编辑器状态): void {
    this.预览组件?.暂停()
    this.区域列表 = structuredClone(状态.区域列表)
    this.录制器.切片列表 = 状态.切片列表
    this.录制器.实时波形数据 = 状态.实时波形数据
    this.预览组件?.设置播放列表(this.录制器.切片列表, 状态.当前时间)
    this.时间轴组件?.设置播放列表(this.录制器.切片列表)
    this.时间轴组件?.设置峰值数据(this.录制器.实时波形数据, 100, false)
    this.重新计算排除片段()

    this.时间轴组件?.同步进度(状态.当前时间)
  }

  private async 执行历史切换(来源: 历史状态[], 目标: 历史状态[]): Promise<void> {
    let 状态 = 来源.at(-1)
    if (状态 === undefined || this.是否忙碌()) return
    let 切换前状态 = this.创建历史状态()
    this.正在保存剪辑 = true
    try {
      let 波形 = Array.from(状态.实时波形数据)
      await this.本地存储.保存时间轴(状态.切片列表, 波形, 状态.区域列表)
      目标.push(切换前状态)
      来源.pop()
      this.应用状态({ ...状态, 实时波形数据: 波形 })
      this.限制历史内存()
    } catch (错误) {
      alert(`恢复编辑失败：${String(错误)}`)
    } finally {
      this.正在保存剪辑 = false
    }
  }

  private 重新计算排除片段(): void {
    this.当前排除片段 = 计算排除(this.区域列表)
    this.时间轴组件?.设置剪辑区域(this.区域列表)
    this.预览组件?.设置排除片段(this.当前排除片段)
  }

  private async 修改剪辑(新区域: 视频区域[]): Promise<void> {
    if (this.是否忙碌()) throw new Error('请等待录制或保存完成')
    if (JSON.stringify(新区域) === JSON.stringify(this.区域列表)) return
    let 修改前状态 = this.创建历史状态()
    this.正在保存剪辑 = true
    try {
      await this.本地存储.保存时间轴(this.录制器.切片列表, this.录制器.实时波形数据, 新区域)
      this.保存历史(修改前状态)
      this.区域列表 = 新区域
      this.重新计算排除片段()
    } finally {
      this.正在保存剪辑 = false
    }
  }

  protected override async 当加载时(): Promise<void> {
    this.获得宿主样式().display = 'block'
    this.获得宿主样式().width = '100%'
    this.获得宿主样式().height = '100vh'

    let 按钮集 = 创建控制栏(() => this.录制器.是否正在录制())
    this.控制栏按钮 = 按钮集
    this.预览组件 = new 视频预览组件()
    this.时间轴组件 = new 视频时间轴组件()
    this.混音器组件 = new 视频混音器组件()
    this.音频分析器.设置混音器(this.混音器组件)
    let { 容器, 混音器包装 } = 构建编辑器主体(按钮集.控制栏, this.预览组件, this.时间轴组件, this.混音器组件)
    this.shadow.append(容器)

    let 恢复状态 = await this.本地存储.初始化().catch((错误: unknown) => {
      alert(`本地录制存储初始化失败：${String(错误)}`)
      throw 错误
    })
    this.录制器.切片列表 = 恢复状态.片段列表
    this.录制器.实时波形数据 = 恢复状态.实时波形数据
    this.应用状态({
      切片列表: 恢复状态.片段列表,
      实时波形数据: 恢复状态.实时波形数据,
      区域列表: 恢复状态.区域列表,
      当前时间: 恢复状态.片段列表.reduce((结束, 片段) => Math.max(结束, 片段.start + 片段.duration), 0),
    })
    if (恢复状态.恢复提示 !== null) alert(恢复状态.恢复提示)
    await this.清理未引用片段()
    await this.刷新存储状态()
    this.存储刷新定时器 = window.setInterval((): void => {
      void this.刷新存储状态()
    }, 10_000)

    // ── 事件绑定 ──

    按钮集.切换混音器按钮.onclick = (): void => {
      if (混音器包装.style.display === 'none') {
        混音器包装.style.display = 'block'
      } else {
        混音器包装.style.display = 'none'
      }
    }

    this.时间轴组件.监听发出事件('分割', async (事件): Promise<void> => {
      try {
        await this.修改剪辑(切分区域(this.区域列表, 事件.detail))
      } catch (错误) {
        alert(`分割失败：${String(错误)}`)
      }
    })
    按钮集.自动剪辑按钮.onclick = async (): Promise<void> => {
      if (this.是否忙碌()) return
      await 打开自动剪辑配置(async (配置): Promise<void> => {
        let 峰值 = this.录制器.实时波形数据
        let 时长 = this.区域列表.at(-1)?.end ?? 0
        let 匹配 = 计算匹配片段(时长, 峰值, 100, 配置)
        await this.修改剪辑(设置区域状态(this.区域列表, 匹配, 配置.行为 === '保留'))
      })
    }

    按钮集.导出按钮.onclick = async (): Promise<void> => {
      if (this.是否忙碌()) {
        alert('请等待当前录制暂停收尾')
        return
      }
      await this.弹出导出设置()
    }

    按钮集.存储按钮.onclick = async (): Promise<void> => {
      await 显示存储管理面板(this.本地存储, {
        是否允许删除: (): boolean => this.是否忙碌() === false,
        当前会话已删除: async (): Promise<void> => {
          this.历史栈 = []
          this.重做栈 = []
          this.录制器.切片列表 = []
          this.录制器.实时波形数据 = []
          this.录制器.重置视频码率()
          this.应用状态({ 切片列表: [], 实时波形数据: [], 区域列表: [], 当前时间: 0 })
          await this.刷新存储状态()
        },
      })
    }

    按钮集.撤销按钮.onclick = async (): Promise<void> => {
      if (this.是否忙碌()) return
      await this.执行历史切换(this.历史栈, this.重做栈)
    }

    按钮集.重做按钮.onclick = async (): Promise<void> => {
      if (this.是否忙碌()) return
      await this.执行历史切换(this.重做栈, this.历史栈)
    }

    按钮集.选择屏幕按钮.onclick = async (): Promise<void> => {
      if (this.是否忙碌()) {
        alert('请先暂停当前录制')
        return
      }
      if (this.当前媒体流 !== null) {
        await this.停止媒体采集()
        return
      }
      try {
        let stream: MediaStream
        let 桌面音频轨道: MediaStreamTrack | null = null
        if (window.electronAPI?.获取屏幕列表 !== undefined) {
          let 结果 = await 弹出Electron屏幕选择(this.录制器.获得视频码率(), this.录制器.视频码率是否已锁定())
          if (结果 === null) return
          this.录制器.设置视频码率(结果.视频码率)
          let constraints: any = {
            audio: 结果.录制系统音频 ? { mandatory: { chromeMediaSource: 'desktop' } } : false,
            video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: 结果.屏幕ID } },
          }
          stream = await navigator.mediaDevices.getUserMedia(constraints)
          桌面音频轨道 = stream.getAudioTracks()[0] ?? null
          this.是否录制麦克风 = 结果.录制麦克风
        } else {
          let 设置 = await 弹出浏览器采集设置(this.录制器.获得视频码率(), this.录制器.视频码率是否已锁定())
          if (设置 === null) return
          this.录制器.设置视频码率(设置.视频码率)
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
          桌面音频轨道 = stream.getAudioTracks()[0] ?? null
          this.是否录制麦克风 = 设置.录制麦克风
        }
        this.当前媒体流 = stream
        this.是否已暂停录制 = false
        this.当前音频轨道来源 = { 桌面音频轨道, 麦克风轨道: null }
        let 视频轨道 = stream.getVideoTracks()[0]
        if (视频轨道 !== undefined) {
          视频轨道.onended = (): void => {
            void this.停止媒体采集()
          }
        }
        按钮集.选择屏幕按钮.textContent = '停止屏幕采集'
        按钮集.选择屏幕按钮.style.backgroundColor = '#059669'
        按钮集.选择屏幕按钮.style.color = '#fff'
        await this.音频分析器.启动(this.当前音频轨道来源)
        this.预览组件?.设置视频流(stream)
        await this.刷新存储状态()
      } catch (err) {
        console.error('获取屏幕失败', err)
        await this.停止媒体采集()
        alert(`获取屏幕失败: ${String(err)}`)
      }
    }

    按钮集.录制按钮.onclick = async (): Promise<void> => {
      if (this.录制器.是否正在录制()) {
        按钮集.录制按钮.disabled = true
        按钮集.录制按钮.textContent = '正在暂停'
        try {
          await this.录制器.停止()
        } catch (错误) {
          alert(`暂停录制失败: ${String(错误)}`)
        } finally {
          this.设置录制按钮状态(false)
          await this.刷新存储状态()
        }
        return
      }
      if (this.是否忙碌()) return
      if (this.当前媒体流 === null) {
        alert('请先选择屏幕')
        return
      }
      let 启动任务 = this.开始当前录制(按钮集)
      this.录制启动任务 = 启动任务
      try {
        await 启动任务
      } finally {
        if (this.录制启动任务 === 启动任务) this.录制启动任务 = null
      }
    }

    this.时间轴组件.监听发出事件('区域切换', async (e): Promise<void> => {
      if (this.是否忙碌()) return
      let 区域 = this.区域列表.find((项) => e.detail >= 项.start && e.detail < 项.end)
      if (区域 === undefined) return
      try {
        await this.修改剪辑(设置区域状态(this.区域列表, [{ start: 区域.start, end: 区域.end }], 区域.保留 === false))
      } catch (错误) {
        alert(`切换区域失败：${String(错误)}`)
      }
    })

    // 事件联动
    this.预览组件.监听发出事件('进度变化', async (e): Promise<void> => {
      if (this.正在保存剪辑 || this.录制器.获得阶段() !== '空闲') return
      this.时间轴组件?.同步进度(e.detail)
    })

    this.时间轴组件.监听发出事件('进度跳转', async (e): Promise<void> => {
      this.预览组件?.跳转(e.detail)
    })
    window.addEventListener('keydown', this.历史快捷键监听器)
  }

  protected override async 当卸载时(): Promise<void> {
    window.removeEventListener('keydown', this.历史快捷键监听器)
    if (this.存储刷新定时器 !== null) clearInterval(this.存储刷新定时器)
    this.存储刷新定时器 = null
    try {
      await this.停止媒体采集()
    } finally {
      await this.本地存储.关闭()
    }
  }

  private async 开始当前录制(按钮集: 控制栏按钮集合): Promise<void> {
    let 录制起点 = this.时间轴组件?.获取当前时间() ?? 0
    let 录制前状态 = { ...this.创建历史状态(), 当前时间: 录制起点 }
    按钮集.录制按钮.disabled = true
    按钮集.录制按钮.textContent = '正在启动'
    try {
      await this.启动麦克风采集()
      await this.音频分析器.等待音频就绪()
      let 当前媒体流 = this.当前媒体流
      if (当前媒体流 === null) throw new Error('屏幕采集已结束')
      let 混音流 = this.音频分析器.获得混音后的流(当前媒体流)
      this.预览组件?.设置视频流(当前媒体流)
      this.时间轴组件?.同步进度(录制起点)
      await this.录制器.开始录制(混音流, {
        获取当前时间: (): number => 录制起点,
        提取波形样本: (): number[] => this.音频分析器.提取波形样本(),
        同步时间轴: (波形数据, 采样率, 当前时间): void => {
          this.时间轴组件?.更新实时峰值数据(波形数据, 采样率)
          this.时间轴组件?.同步进度(当前时间)
        },
        录制完成: async (新切片列表, 波形数据, 结束时间): Promise<void> => {
          this.时间轴组件?.设置录制起点(null)
          this.是否已暂停录制 = true
          this.预览组件?.设置视频流(null)
          this.预览组件?.设置播放列表(新切片列表)
          this.时间轴组件?.设置播放列表(新切片列表)
          this.时间轴组件?.设置峰值数据(波形数据, 100, false)
          this.区域列表 = this.本地存储.获得剪辑区域()
          this.重新计算排除片段()
          this.时间轴组件?.同步进度(结束时间)
          this.预览组件?.跳转(结束时间)
          await this.清理未引用片段()
        },
        录制错误: (错误): void => {
          this.时间轴组件?.设置录制起点(null)
          this.设置录制按钮状态(false)
          alert(`录制失败: ${错误.message}`)
        },
      })
      this.时间轴组件?.设置录制起点(录制起点)
      this.历史栈.push(录制前状态)
      this.重做栈 = []
      this.限制历史内存()
      this.设置录制按钮状态(true)
    } catch (错误) {
      if (this.当前媒体流 !== null) this.预览组件?.设置视频流(this.当前媒体流)
      this.设置录制按钮状态(false)
      alert(`开始录制失败: ${String(错误)}`)
    }
  }

  private async 获取麦克风轨道(): Promise<MediaStreamTrack> {
    try {
      let 麦克风流 = await navigator.mediaDevices.getUserMedia({ audio: true })
      let 麦克风轨道 = 麦克风流.getAudioTracks()[0]
      if (麦克风轨道 === undefined) throw new Error('没有可用的麦克风音轨')
      return 麦克风轨道
    } catch (错误) {
      throw new Error(`获取麦克风失败或未授权: ${String(错误)}`)
    }
  }

  private async 启动麦克风采集(): Promise<void> {
    if (this.是否录制麦克风 === false || this.当前媒体流 === null || this.当前音频轨道来源.麦克风轨道 !== null) return
    let 麦克风轨道 = await this.获取麦克风轨道()
    this.当前媒体流.addTrack(麦克风轨道)
    this.当前音频轨道来源 = { ...this.当前音频轨道来源, 麦克风轨道 }
    try {
      await this.音频分析器.启动(this.当前音频轨道来源)
    } catch (错误) {
      this.当前媒体流.removeTrack(麦克风轨道)
      麦克风轨道.stop()
      this.当前音频轨道来源 = { ...this.当前音频轨道来源, 麦克风轨道: null }
      throw 错误
    }
  }

  private async 停止媒体采集(): Promise<void> {
    let 启动任务 = this.录制启动任务
    if (启动任务 !== null) await 启动任务
    switch (this.录制器.获得阶段()) {
      case '空闲':
        break
      case '启动中':
        await this.录制器.取消()
        break
      case '录制中':
      case '收尾中':
        try {
          await this.录制器.停止()
        } catch (错误) {
          console.error('采集结束时保存录制失败', 错误)
        }
        break
    }
    await this.释放媒体采集()
  }

  private async 释放媒体采集(): Promise<void> {
    let stream = this.当前媒体流
    this.当前媒体流 = null
    this.是否录制麦克风 = false
    this.是否已暂停录制 = false
    this.当前音频轨道来源 = { 桌面音频轨道: null, 麦克风轨道: null }
    if (stream !== null) {
      for (let track of stream.getTracks()) {
        track.onended = null
        track.stop()
      }
    }
    await this.音频分析器.停止()
    this.预览组件?.设置视频流(null)
    this.设置录制按钮状态(false)
    if (this.录制器.切片列表.length > 0) this.预览组件?.设置播放列表(this.录制器.切片列表)
    let 按钮 = this.控制栏按钮?.选择屏幕按钮
    if (按钮 !== undefined) {
      按钮.textContent = '选择录制屏幕'
      按钮.style.backgroundColor = '#2d333b'
      按钮.style.color = '#adbac7'
    }
    await this.刷新存储状态()
  }

  private 设置录制按钮状态(正在录制: boolean): void {
    let 按钮 = this.控制栏按钮?.录制按钮
    if (按钮 === undefined) return
    按钮.disabled = false
    按钮.textContent = 正在录制 ? '暂停录制' : this.是否已暂停录制 && this.当前媒体流 !== null ? '继续录制' : '开始录制'
    按钮.style.backgroundColor = 正在录制 ? '#4b5563' : '#dc2626'
    按钮.style.borderColor = 正在录制 ? '#6b7280' : '#ef4444'
    按钮.style.animation = 正在录制 ? 'pulse 1.5s infinite' : 'none'
    按钮.style.boxShadow = 正在录制 ? 'none' : '0 2px 4px rgba(0,0,0,0.2)'
  }

  private async 刷新存储状态(): Promise<void> {
    let 按钮 = this.控制栏按钮?.存储按钮
    if (按钮 === undefined) return
    try {
      let 统计 = await this.本地存储.获得统计()
      if (this.当前媒体流 === null) {
        按钮.textContent = `本地 ${格式化字节数(统计.录制字节数)} · 尚未选择屏幕`
        按钮.title = 按钮.textContent
        return
      }
      let 可录秒数 = 计算可录制秒数(统计, this.录制器.获得预计每秒字节数())
      按钮.textContent = `本地 ${格式化字节数(统计.录制字节数)} · 可录 ${格式化时长(可录秒数)}`
      按钮.title = 按钮.textContent
      if (this.录制器.是否正在录制() && 可录秒数 <= 120 && this.正在执行空间保护 === false) {
        this.正在执行空间保护 = true
        try {
          alert('本地存储空间预计不足 2 分钟，录制将安全暂停')
          await this.录制器.停止()
          this.设置录制按钮状态(false)
        } finally {
          this.正在执行空间保护 = false
        }
      } else if (this.录制器.是否正在录制() && 可录秒数 <= 600 && this.已提示空间不足 === false) {
        this.已提示空间不足 = true
        alert('本地存储空间预计不足 10 分钟，请及时暂停并清理或导出录制')
      } else if (可录秒数 > 600) this.已提示空间不足 = false
    } catch (错误) {
      按钮.textContent = '本地存储状态不可用'
      console.error('读取本地存储状态失败', 错误)
    }
  }

  private async 清理未引用片段(): Promise<void> {
    let 保留片段 = [
      ...this.录制器.切片列表,
      ...this.历史栈.flatMap((状态) => 状态.切片列表),
      ...this.重做栈.flatMap((状态) => 状态.切片列表),
    ]
    await this.本地存储.清理未引用片段(保留片段)
  }

  private async 弹出导出设置(): Promise<void> {
    await 显示视频导出面板(async (配置): Promise<void> => {
      this.重新计算排除片段()
      await this.录制器.导出MP4(this.当前排除片段, 配置)
      await this.刷新存储状态()
    })
  }
}
