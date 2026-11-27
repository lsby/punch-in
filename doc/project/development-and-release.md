# 补录录开发与网站发布

## 本地开发

安装依赖后，使用完整的纯前端开发任务监听源码和派生文件：

```bash
pnpm install
npm run task -- dev:pure-frontend
```

纯前端生产配置为 `.env/.env.production.pure-frontend`。录屏素材保存在浏览器本地，不随网站发布上传。

## 发布新版本

```bash
npm run task -- release:all -- --release patch
```

任务更新版本、验证、提交并推送本次版本标签。`.github/workflows/deploy-pages.yml` 在普通提交或 PR 时仅运行检查，在推送与 `package.json` 版本一致的 `v*` 标签后构建一次，依次同步阿里云 OSS 与 GitHub Pages。也可选择版本标签手动重跑工作流。两个服务独立更新，失败后查看 Actions 对应步骤。

本项目两站都使用 `/punch-in/` 公共路径，OSS 配置中的 `OSS_PREFIX` 必须与仓库名一致。线上地址为：

- https://hbybyyang.cn/punch-in/
- https://lsby.github.io/punch-in/

本项目 OSS 配置在 `.env/.env.oss-aliyun` 中加密入库，GitHub Actions 仅保存 `PROJECT_CONFIG_KEY_FILE` 项目密钥 Secret。密钥文件和配置明文不进入网站产物。通用工具也支持明文配置，由各项目自行选择 `CONFIG_ENCRYPTION`。

GitHub Pages 设置应使用 `Deploy from a branch`，分支为 `gh-pages`、目录为 `/ (root)`。

本地构建、同步参数和配置编辑说明见 [OSS 网站发布](../framework/oss-publishing.md)。
