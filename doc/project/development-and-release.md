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
npm run release:all -- --release patch --unit-tests=false
```

上面的命令跳过单元测试，仍执行静态检查和构建；需要运行全部单元测试时，使用 `--unit-tests=true --unit-test-filter=".*"`。任务更新版本、验证、提交并推送本次版本标签。`.github/workflows/deploy-pages.yml` 在普通提交或 PR 时仅运行检查，在推送与 `package.json` 版本一致的 `v*` 标签后构建网站，由两个独立任务分别同步阿里云 OSS 与 GitHub Pages。也可选择已推送的分支或版本标签手动运行工作流，并选择发布平台。两个服务独立更新，失败后查看 Actions 对应任务。

本项目两站都使用 `/punch-in/` 公共路径，OSS 配置中的 `OSS_PREFIX` 必须与仓库名一致。线上地址为：

- https://hbybyyang.cn/punch-in/
- https://lsby.github.io/punch-in/

本项目 OSS 配置在 `.env/.env.oss-aliyun` 中加密入库，GitHub Actions 仅保存 `PROJECT_CONFIG_KEY_FILE` 项目密钥 Secret。密钥文件和配置明文不进入网站产物。通用工具也支持明文配置，由各项目自行选择 `CONFIG_ENCRYPTION`。

GitHub Pages 的发布来源设为 `GitHub Actions`，`github-pages` 环境允许 `v*` 标签部署。

## 手动发布

运行 `npm run task`，在菜单中选择 `public:web:oss` 或 `public:web:github-pages`，按提示确认发布。也可直接执行：

```bash
npm run task -- public:web:oss -- --yes
npm run task -- public:web:github-pages -- --yes
```

OSS 任务在本机构建并上传当前提交。Pages 任务通过已登录的 GitHub CLI，启动当前已推送分支的 Pages 构建与部署。手动发布要求工作区干净，两个任务分别只更新所选平台。

本地构建、同步参数和配置编辑说明见 [OSS 网站发布](../framework/oss-publishing.md)。
