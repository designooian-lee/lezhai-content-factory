# Lezhai Content Factory

乐宅.Life 内容工厂是一个本地运行的内容运营工具，用于管理门窗案例、实拍素材、爆款模板、关键词热点、内容草稿、审核流程和发布复盘。

项目使用原生 HTML/CSS/JavaScript 构建前端，后端使用 Node.js 内置 `http` 模块提供静态页面、文件上传、模型接口代理和本地 API Key 保存能力。

## 功能

- 案例、模板、关键词、草稿和发布复盘数据管理
- 本地模拟生成和模型 API 内容生成
- 实拍图片上传、整套案例图片分析、封面版式建议
- 爆款模板采集、发布链接识别和数据复盘
- 浏览器本地数据备份与导入
- 多模型配置：智谱 BigModel、OpenAI、DeepSeek、通义千问、豆包、Kimi

## 运行环境

- Node.js 18 或更新版本
- 可选：模型服务 API Key

## 快速开始

```powershell
copy .env.example .env.local
notepad .env.local
npm start
```

启动后打开：

```text
http://127.0.0.1:4326/
```

Windows 用户也可以双击 `start-lezhai-content-factory.bat` 启动。

## 配置

`.env.local` 用于保存本地 API Key，不要提交到仓库。可用环境变量包括：

- `BIGMODEL_API_KEY`
- `OPENAI_API_KEY`
- `DEEPSEEK_API_KEY`
- `DASHSCOPE_API_KEY`
- `ARK_API_KEY`
- `MOONSHOT_API_KEY`

仓库只保留 `.env.example`，真实密钥应只存在于本机环境或 `.env.local`。

## 常用命令

```powershell
npm start
npm run check
```

`npm run check` 会检查前后端 JavaScript 语法。

## 数据说明

- 业务表格数据保存在浏览器 `localStorage` 中。
- 上传文件保存在本地 `uploads/` 目录。
- `.env.local`、日志文件、上传素材和 `node_modules/` 已通过 `.gitignore` 排除，不会上传到 GitHub。

## 安全边界

- 服务默认只监听 `127.0.0.1`，适合本机使用。
- 静态文件只允许访问首页、前端脚本、样式文件和 `uploads/` 下的预览文件。
- 带 `Origin` 的写入请求只接受来自本地应用页面的请求，降低外部网页误触本地接口的风险。
- API Key 保存时会校验环境变量名称和密钥格式，真实密钥不会作为静态文件暴露。

## 发布前检查

提交或发布前建议运行：

```powershell
npm run check
git status --short
```
