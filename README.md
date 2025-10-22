# 屿宸网络科技工作室 · PDF 转 Word（可编辑/保留版式）

一个前后端一体的轻量应用，用于将 PDF 转换为可编辑的 Word（.docx），并提供“保留版式”的导出（将每页以高清图片嵌入 DOCX）。支持基础 OCR（Tesseract.js）以处理扫描类 PDF，并提供深浅色主题切换的美观界面。

## 功能概述
- 解析 PDF 文本并导出为可编辑 `.docx`（文本模式）。
- 保留原版式导出 `.docx`（每页图片嵌入，忠实版式）。
- OCR 识别作为回退：当 PDF 无可提取文本时，自动使用 Tesseract.js 进行识别。
- 动态加载第三方库：`docx` 和 `tesseract.js` 支持多 CDN 源加载，增强可用性。
- UI 主题：支持深色/浅色切换，统一按钮、输入、卡片样式，状态提示更清晰。

## 目录结构
```
├── package.json
├── package-lock.json
├── server.js                # 后端服务（Express）
├── public/
│   ├── index.html           # 前端页面结构与资源引入
│   ├── style.css            # 主题化样式与UI美化
│   └── script.js            # 解析、OCR、DOCX导出与交互逻辑
└── node_modules/            # 依赖
```

## 运行要求
- Node.js ≥ 18（`body-parser@2` 与部分依赖要求较新的 Node）
- 网络可访问 CDN（如需离线使用，可将 `docx` 与 `tesseract.js` UMD 文件放入 `public` 并在前端改为本地引用）

## 安装依赖
```
npm install
```

## 启动方式
- 启动前端静态服务（端口 3000）：
```
npx http-server public -p 3000 -c-1
```
访问 `http://127.0.0.1:3000/`

- 启动后端服务（端口 3001）：
```
node server.js
```
后端地址：`http://localhost:3001/`

> 程序当前也通过后端 `express.static` 暴露了 `public/` 静态页面，不过为避免端口冲突，建议前端和后端分别运行在 3000/3001。

## 前端使用说明
- 上传 PDF 后点击“上传并转换”。
- 解析成功后，可在“可编辑内容”中查看与编辑文本。
- 导出选项：
  - “下载为 Word（文本，.docx）”：导出可编辑文本（版式简化）。
  - “下载为 Word（保留版式，.docx）”：每页以高清图片嵌入 DOCX，忠实原版式但不可编辑。
- 主题切换：右上角按钮在“深色/浅色”之间切换（自动记忆到本地）。

## 后端接口
后端位于 `server.js`（默认端口 3001）：

- `POST /api/upload`
  - 用途：上传 PDF 并解析文本。
  - 请求：`multipart/form-data`，字段名 `pdf`。
  - 响应：`{ text: string }`。

- `POST /api/export-docx`
  - 用途：将文本内容生成 DOCX 文件（文本模式）。
  - 请求：`application/json`
    ```json
    {
      "content": "多行文本...",
      "filename": "converted.docx"
    }
    ```
  - 响应：二进制 DOCX（`Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document`）。

- `POST /api/export-docx-images`
  - 用途：将每页图片嵌入 DOCX（保留版式）。
  - 请求：`application/json`
    ```json
    {
      "filename": "pdf_layout.docx",
      "pages": [
        {
          "dataUrl": "data:image/png;base64,...",
          "width": 1024,
          "height": 1448
        }
      ]
    }
    ```
  - 响应：二进制 DOCX（同上）。

## 关键实现与技术细节
- PDF 解析：前端使用 `PDF.js` 提取文本；当 worker 启动失败时自动降级为非 worker 模式。
- OCR 识别：通过 `Tesseract.js` 对渲染到 Canvas 的页面进行识别，进度以状态提示显示。
- Detached ArrayBuffer 修复：对 `ArrayBuffer` 使用 `slice(0)` 深拷贝，避免重试/OCR过程中产生的 detached 错误。
- DOCX 导出：
  - 文本模式：按行生成 `Paragraph` 并写入 DOCX。
  - 保留版式：将每页以高清图片（默认渲染 `scale ≈ 2.4`）嵌入 DOCX，按页宽缩放（目标宽度约 700px）。
- 动态库加载：`docx` 与 `tesseract.js` 通过多个 CDN 源动态加载，减少单点故障。
- UI 主题：`style.css` 实现暗/明主题变量、统一组件样式与卡片阴影，`script.js` 管理主题状态与切换。

## 依赖
来自 `package.json`：
- `express`、`cors`、`multer`、`morgan`：后端与日志、上传、中间件。
- `pdf-parse`：后端解析 PDF 文本的备用方案（可根据需要使用）。
- `http-server`：本地静态服务（前端调试）。
- `docx`：在后端与前端生成 DOCX。

## 常见问题与说明
- 保留版式的 DOCX 文件不可编辑（图片嵌入），但能最大化保留原版式。若需要“可编辑且高保真版式”的 DOCX，建议：
  - 后端集成 `pdf2docx`（Python）或相关付费 API；
  - 或在前端做高级版式重构（复杂度高， fidelity 有限）。
- CDN 加载失败：可将 `docx` 与 `tesseract.min.js` 的 UMD 文件拷贝到 `public/`，并在 `index.html` 或 `script.js` 中改为本地脚本路径。
- Node 版本：建议使用 Node ≥ 18。

## 开发建议与后续计划
- 将前端的库加载改为本地静态资源，提升离线可用性与首屏稳定性。
- 为 DOCX 文本模式增加基本样式（标题/段落/列表、页边距、页眉页脚）。
- 保留版式模式支持自定义页宽、DPI 与边距配置。
- 增加导出 Markdown（.md）功能与对应按钮（若需要）。
- 若引入 Python 后端，新增 `/api/export-docx-preserve`（pdf2docx）以生成可编辑且保留原版式的 DOCX。

## 版权与许可
- 版权所有 © 屿宸网络科技工作室。保留所有权利。
- License：ISC（见 `package.json`）。
- 使用须知：如需使用本项目或其修改版本，必须在产品页面、关于页或文档中清晰展示以下版权信息：“屿宸网络科技工作室 · PDF 转 Word（可编辑/保留版式）”。
- 再分发或商用时，请保留版权标识，不得删除或隐藏。