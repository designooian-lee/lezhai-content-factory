# Lezhai Content Factory

乐宅.Life 内容工厂是一个本地运行的内容运营工具，用于管理门窗案例、素材、热点、草稿、审核和发布复盘。前端使用原生 HTML/CSS/JavaScript，后端使用 Node.js 内置 `http` 模块代理模型接口和处理本地上传文件。

## 功能

- 案例、素材、模板、关键词、草稿和发布数据管理
- 本地模拟生成和 API 内容生成
- 图片上传、案例图片分析、封面版式生成
- 发布链接识别和数据复盘
- 本地 JSON 数据备份与导入

## 运行环境

- Node.js 18 或更新版本
- 可选：智谱 BigModel、OpenAI、DeepSeek、通义千问、豆包或 Kimi API Key

## 快速开始

```powershell
copy .env.example .env.local
notepad .env.local
node server.js
```

然后打开：

```text
http://127.0.0.1:4326/
```

Windows 用户也可以双击 `start-lezhai-content-factory.bat` 启动。

## 配置

`.env.local` 用来保存本地 API Key，不应提交到仓库。可用环境变量包括：

- `BIGMODEL_API_KEY`
- `OPENAI_API_KEY`
- `DEEPSEEK_API_KEY`
- `DASHSCOPE_API_KEY`
- `ARK_API_KEY`
- `MOONSHOT_API_KEY`

仓库只提交 `.env.example`，不要提交真实密钥。

## 常用命令

```powershell
npm start
npm run check
```

`npm run check` 会检查前后端 JavaScript 语法。

## 数据和上传文件

- 表格数据保存在浏览器本地存储中。
- 上传文件保存在 `uploads/`，该目录已被 `.gitignore` 排除。
- 日志文件、真实密钥和本地上传素材不会上传到 GitHub。

## 安全说明

服务端只允许访问首页、前端脚本、样式文件和 `uploads/` 下的上传预览文件。`.env.local` 等本地配置文件不会作为静态文件暴露。
