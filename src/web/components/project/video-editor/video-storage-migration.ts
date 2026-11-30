import { z } from 'zod'
import { 创建区域 } from '../../../../model/video-editing/video-regions'
import {
  会话清单Schema,
  录制会话清单,
  旧会话清单Schema,
  版本2会话清单Schema,
} from '../../../../model/video-editing/video-session'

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
  let 待迁移: {
    目录: FileSystemDirectoryHandle
    原文: string
    清单: 录制会话清单
    备份名: string
    存在备份: boolean
  }[] = []
  for await (let [名称, 句柄] of 根目录.entries()) {
    if (是目录句柄(句柄) === false) continue
    let 文件 = await (await 句柄.getFileHandle('manifest.json')).getFile()
    let 原文 = await 文件.text()
    let 数据 = z.union([会话清单Schema, 版本2会话清单Schema, 旧会话清单Schema]).parse(JSON.parse(原文))
    if (数据.会话ID !== 名称) throw new Error(`录制会话目录与清单ID不一致：${名称}`)
    let 备份名称 = new Set<string>()
    for await (let [文件名] of 句柄.entries()) {
      if (文件名 !== 'manifest-v1.json' && 文件名 !== 'manifest-v2.json') continue
      let 备份 = await (await 句柄.getFileHandle(文件名)).getFile()
      let 备份清单 =
        文件名 === 'manifest-v1.json'
          ? 旧会话清单Schema.parse(JSON.parse(await 备份.text()))
          : 版本2会话清单Schema.parse(JSON.parse(await 备份.text()))
      if (备份清单.会话ID !== 名称) throw new Error(`录制备份目录与清单ID不一致：${名称}`)
      备份名称.add(文件名)
    }
    switch (数据.版本) {
      case 1: {
        let 时长 = Math.max(0, ...数据.片段列表.map((片段) => 片段.start + 片段.duration))
        let 清单 = 会话清单Schema.parse({ ...数据, 版本: 3, 区域列表: 创建区域(时长), 音量调整: [] })
        结果.push(清单)
        待迁移.push({ 目录: 句柄, 原文, 清单, 备份名: 'manifest-v1.json', 存在备份: 备份名称.has('manifest-v1.json') })
        break
      }
      case 2: {
        let 清单 = 会话清单Schema.parse({ ...数据, 版本: 3, 音量调整: [] })
        结果.push(清单)
        待迁移.push({ 目录: 句柄, 原文, 清单, 备份名: 'manifest-v2.json', 存在备份: 备份名称.has('manifest-v2.json') })
        break
      }
      case 3:
        结果.push(数据)
        break
    }
  }
  for (let { 目录, 原文, 清单, 备份名, 存在备份 } of 待迁移) {
    if (存在备份 === false) await 写入清单文件(目录, 备份名, 原文)
    await 写入清单文件(目录, 'manifest.json', JSON.stringify(清单))
  }
  return 结果
}
