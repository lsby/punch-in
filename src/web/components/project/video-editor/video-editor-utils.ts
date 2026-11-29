export { 计算匹配片段 } from '../../../../model/video-editing/auto-cut'

export function 合并片段(
  目标: { start: number; end: number }[],
  要添加的: { start: number; end: number }[],
): { start: number; end: number }[] {
  let 所有片段 = [...目标, ...要添加的].sort((a, b) => a.start - b.start)
  if (所有片段.length === 0) return []
  let 元素0 = 所有片段[0]
  if (元素0 === undefined) throw new Error('意外的空值')
  let 结果 = [元素0]
  for (let i = 1; i < 所有片段.length; i++) {
    let 最后一个 = 结果[结果.length - 1]
    if (最后一个 === undefined) throw new Error('意外的空值')
    let 当前 = 所有片段[i]
    if (当前 === undefined) throw new Error('意外的空值')
    if (当前.start <= 最后一个.end) {
      最后一个.end = Math.max(最后一个.end, 当前.end)
    } else {
      结果.push(当前)
    }
  }
  return 结果
}

export function 减去片段(
  目标: { start: number; end: number }[],
  要减去的: { start: number; end: number }[],
): { start: number; end: number }[] {
  let 结果: { start: number; end: number }[] = []
  for (let 目标片段 of 目标) {
    let 当前拆分 = [目标片段]
    for (let 减片段 of 要减去的) {
      let 新拆分: { start: number; end: number }[] = []
      for (let 拆分片段 of 当前拆分) {
        if (减片段.end <= 拆分片段.start || 减片段.start >= 拆分片段.end) {
          新拆分.push(拆分片段)
        } else {
          if (拆分片段.start < 减片段.start) {
            新拆分.push({ start: 拆分片段.start, end: 减片段.start })
          }
          if (减片段.end < 拆分片段.end) {
            新拆分.push({ start: 减片段.end, end: 拆分片段.end })
          }
        }
      }
      当前拆分 = 新拆分
    }
    结果.push(...当前拆分)
  }
  return 结果
}
