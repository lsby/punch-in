import { 视频滤镜状态, 视频编辑滤镜 } from '../../../../model/video-editing/video-filters'
import { 打开自动剪辑配置 } from './video-editor-rule-modal'
import { 控制栏按钮集合 } from './video-editor-ui'
import { 打开声音归一化 } from './video-normalize-dialog'

export function 绑定滤镜按钮(
  按钮集: Pick<控制栏按钮集合, '自动剪辑按钮' | '声音归一化按钮'>,
  获得状态: () => 视频滤镜状态,
  是否忙碌: () => boolean,
  修改命令: (修改: (滤镜: 视频编辑滤镜) => void, 更新进度?: (文本: string) => void) => Promise<void>,
): void {
  按钮集.声音归一化按钮.onclick = async (): Promise<void> => {
    if (是否忙碌()) return
    await 打开声音归一化(
      (): boolean => 获得状态().归一化开启,
      (开启, 更新进度): Promise<void> =>
        修改命令((滤镜): void => {
          if (开启) 滤镜.开启归一化()
          else 滤镜.取消归一化()
        }, 更新进度),
    )
  }
  按钮集.自动剪辑按钮.onclick = async (): Promise<void> => {
    if (是否忙碌()) return
    await 打开自动剪辑配置(
      () => ({ 配置: 获得状态().自动剪辑配置, 有手动操作: 获得状态().手动操作.length > 0 }),
      (配置): Promise<void> => 修改命令((滤镜): void => 滤镜.开启自动剪辑(配置)),
      (): Promise<void> => 修改命令((滤镜): void => 滤镜.取消自动剪辑()),
    )
  }
}
