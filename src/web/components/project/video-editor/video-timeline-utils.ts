export function 格式化时间(秒: number): string {
  let 时 = Math.floor(秒 / 3600)
  let 分 = Math.floor((秒 % 3600) / 60)
  let 剩余秒 = Math.floor(秒 % 60)
  if (时 > 0) {
    return `${时.toString().padStart(2, '0')}:${分.toString().padStart(2, '0')}:${剩余秒.toString().padStart(2, '0')}`
  }
  return `${分.toString().padStart(2, '0')}:${剩余秒.toString().padStart(2, '0')}`
}

export function 定位预览窗(预览窗: HTMLElement, 指针X: number, 轨道矩形: DOMRect): void {
  let 边距 = 8
  let 矩形 = 预览窗.getBoundingClientRect()
  let 左侧 = Math.max(边距, Math.min(指针X - 矩形.width / 2, document.documentElement.clientWidth - 矩形.width - 边距))
  let 顶部 = Math.max(
    边距,
    Math.min(轨道矩形.top - 矩形.height - 16, document.documentElement.clientHeight - 矩形.height - 边距),
  )
  预览窗.style.left = `${左侧}px`
  预览窗.style.top = `${顶部}px`
}
