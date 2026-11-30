import { z } from 'zod'
import { 会话清单Schema, 录制会话清单 } from '../../../../model/video-editing/video-session'

function 是目录句柄(句柄: FileSystemHandle): 句柄 is FileSystemDirectoryHandle {
  return 句柄.kind === 'directory'
}

export async function 写入清单文件(目录: FileSystemDirectoryHandle, 文件名: string, 内容: string): Promise<void> {
  let 可写流 = await (await 目录.getFileHandle(文件名, { create: true })).createWritable()
  try {
    await 可写流.write(内容)
    await 可写流.close()
  } catch (错误) {
    try {
      await 可写流.abort()
    } catch (_中止错误) {}
    throw 错误
  }
}

export async function 读取录制清单(根目录: FileSystemDirectoryHandle): Promise<录制会话清单[]> {
  let 结果: 录制会话清单[] = []
  for await (let [名称, 句柄] of 根目录.entries()) {
    if (是目录句柄(句柄) === false) continue
    let 文件 = await (await 句柄.getFileHandle('manifest.json')).getFile()
    let 原文 = await 文件.text()
    let 数据 = z.object({ 版本: z.number() }).passthrough().parse(JSON.parse(原文))
    if (数据.版本 !== 4) throw new Error('本地录制格式已更新，请手动清理此站点的数据（包括旧录制）后重试。')
    let 清单 = 会话清单Schema.parse(数据)
    if (清单.会话ID !== 名称) throw new Error(`录制会话目录与清单ID不一致：${名称}`)
    结果.push(清单)
  }
  return 结果
}
