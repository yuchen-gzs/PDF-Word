const express = require('express');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const { Document, Packer, Paragraph, ImageRun } = require('docx');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');

const app = express();
const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: uploadDir });

app.use(cors());
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 静态页面
app.use(express.static(path.join(__dirname, 'public')));

// 上传并解析PDF为文本
app.post('/api/upload', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '未收到PDF文件' });
    }
    const dataBuffer = require('fs').readFileSync(req.file.path);
    const parsed = await pdfParse(dataBuffer);
    const text = parsed.text || '';
    // 简单清洗：去除多余空格
    const cleanText = text.replace(/\r/g, '').trim();
    res.json({ text: cleanText });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '解析PDF失败', details: String(err) });
  }
});

// 将编辑后的文本导出为DOCX（文本模式）
app.post('/api/export-docx', async (req, res) => {
  try {
    const { content, filename } = req.body || {};
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: '缺少可导出的文本内容' });
    }
    const paragraphs = content.split(/\n/).map(line => new Paragraph({ text: line }));
    const doc = new Document({ sections: [{ properties: {}, children: paragraphs }] });
    const buffer = await Packer.toBuffer(doc);
    const outName = (filename && String(filename).trim()) || 'converted.docx';

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${outName}"`);
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '生成DOCX失败', details: String(err) });
  }
});

// 保留版式：将每页PDF渲染为图片并嵌入DOCX
app.post('/api/export-docx-images', async (req, res) => {
  try {
    const { pages, filename } = req.body || {};
    if (!Array.isArray(pages) || pages.length === 0) {
      return res.status(400).json({ error: '缺少页面图片数据' });
    }

    const targetWidthPx = 700; // 目标宽度（像素），Word中将按页宽缩放显示

    const sections = pages.map((p) => {
      const { dataUrl, width, height } = p || {};
      if (!dataUrl || typeof dataUrl !== 'string') {
        return { properties: {}, children: [new Paragraph({ text: '' })] };
      }
      const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      const imgBuffer = Buffer.from(base64, 'base64');
      const w = Number(width) || targetWidthPx;
      const h = Number(height) || targetWidthPx;
      const scaledHeightPx = Math.max(1, Math.round(h * (targetWidthPx / w)));

      const para = new Paragraph({
        children: [
          new ImageRun({
            data: imgBuffer,
            transformation: {
              width: targetWidthPx,
              height: scaledHeightPx,
            },
          }),
        ],
      });

      return { properties: {}, children: [para] };
    });

    const doc = new Document({ sections });
    const buffer = await Packer.toBuffer(doc);
    const outName = (filename && String(filename).trim()) || 'pdf_layout.docx';

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${outName}"`);
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '生成保留版式DOCX失败', details: String(err) });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`PDF转Word服务已启动：http://localhost:${PORT}/`);
});