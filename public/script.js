const uploadForm = document.getElementById('uploadForm');
const pdfFileInput = document.getElementById('pdfFile');
const statusEl = document.getElementById('status');
const editorEl = document.getElementById('editor');
const downloadBtn = document.getElementById('downloadBtn');
const docxNameInput = document.getElementById('docxName');
const downloadLayoutBtn = document.getElementById('downloadLayoutBtn');
const themeToggle = document.getElementById('themeToggle');

function setStatus(msg, type = 'info') {
  statusEl.textContent = msg;
  statusEl.className = `status ${type}`;
}

// 主题切换
(function initTheme() {
  const saved = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  themeToggle.textContent = saved === 'dark' ? '浅色' : '深色';
  themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    themeToggle.textContent = next === 'dark' ? '浅色' : '深色';
  });
})();

// 统一获取 pdfjsLib 并设置 workerSrc
const pdfjsLib = window.pdfjsLib || window['pdfjs-dist/build/pdf'];
if (!pdfjsLib) {
  setStatus('PDF.js 未加载，请检查网络或稍后重试', 'error');
}
if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.10.111/pdf.worker.min.js';
}

// 将 ArrayBuffer 安全复制为 Uint8Array，避免 detached 错误
function toUint8(ab) {
  try {
    return new Uint8Array(ab.slice(0)); // 深拷贝
  } catch (_) {
    return new Uint8Array(ab); // 回退（仍可能共享底层缓冲区）
  }
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve(true);
    s.onerror = () => reject(new Error('加载失败: ' + src));
    document.head.appendChild(s);
  });
}

async function ensureOCRLib() {
  if (window.Tesseract) return true;
  const cdnList = [
    'https://cdn.jsdelivr.net/npm/tesseract.js@v5.0.3/dist/tesseract.min.js',
    'https://unpkg.com/tesseract.js@v5.0.3/dist/tesseract.min.js'
  ];
  for (const src of cdnList) {
    try {
      await loadScript(src);
      if (window.Tesseract) return true;
    } catch (e) {
      console.warn('OCR库加载失败，尝试下一个源', src, e);
    }
  }
  return false;
}

// 动态加载 docx 浏览器版本
async function ensureDocxLib() {
  if (window.docx && window.docx.Document && window.docx.Packer) return true;
  const sources = [
    'https://unpkg.com/docx@9.5.1/dist/index.iife.js',
    'https://cdn.jsdelivr.net/npm/docx@9.5.1/dist/index.iife.js'
  ];
  for (const src of sources) {
    try {
      await loadScript(src);
      if (window.docx && window.docx.Document) return true;
    } catch (e) {
      console.warn('docx库加载失败，尝试下一个源', src, e);
    }
  }
  return false;
}

function base64ToUint8(base64) {
  const s = atob(base64);
  const arr = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) arr[i] = s.charCodeAt(i);
  return arr;
}

async function ocrPdf(file, lang) {
  const ok = await ensureOCRLib();
  if (!ok) {
    setStatus('OCR库未加载，无法进行识别，请检查网络。', 'error');
    return '';
  }
  const ab = await file.arrayBuffer();
  const data = toUint8(ab);
  const pdf = await pdfjsLib.getDocument({ data, useWorker: false }).promise;
  const container = document.createElement('div');
  container.style.display = 'none';
  document.body.appendChild(container);
  let text = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    setStatus(`OCR识别中：第 ${i}/${pdf.numPages} 页`);
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;
    container.appendChild(canvas);

    const { data: result } = await window.Tesseract.recognize(canvas, lang || 'chi_sim+eng', {
      logger: (m) => {
        if (m.status && m.progress != null) {
          setStatus(`OCR识别中：第 ${i}/${pdf.numPages} 页 - ${m.status} ${(m.progress * 100).toFixed(0)}%`);
        }
      },
    });
    text += result.text + '\n\n';
  }

  document.body.removeChild(container);
  return text.replace(/\r/g, '').trim();
}

uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = pdfFileInput.files[0];
  const ocrLang = document.getElementById('ocrLang')?.value || 'chi_sim+eng';
  if (!file) {
    setStatus('请先选择PDF文件', 'error');
    return;
  }
  setStatus('正在解析PDF，请稍候...');
  downloadBtn.disabled = true;
  downloadLayoutBtn.disabled = true;

  try {
    const ab1 = await file.arrayBuffer();
    const data1 = toUint8(ab1);

    if (!pdfjsLib || !pdfjsLib.getDocument) {
      throw new Error('PDF.js 不可用');
    }

    let pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: data1 }).promise;
    } catch (workerErr) {
      console.warn('PDF.js worker 启动失败，改为无 worker 模式重试', workerErr);
      const ab2 = await file.arrayBuffer();
      const data2 = toUint8(ab2);
      pdf = await pdfjsLib.getDocument({ data: data2, useWorker: false }).promise;
    }

    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      let pageText = '';
      for (const item of textContent.items) {
        pageText += item.str;
        pageText += item.hasEOL ? '\n' : ' ';
      }
      fullText += pageText + '\n\n';
    }

    fullText = fullText.replace(/\s+\n/g, '\n').trim();
    if (!fullText.length) {
      setStatus('未提取到文本，尝试OCR识别（耗时较长）...');
      fullText = await ocrPdf(file, ocrLang);
    }

    if (!fullText.length) {
      setStatus('仍未识别到文本，可能是复杂图片或低分辨率扫描。', 'error');
      editorEl.textContent = '';
      downloadBtn.disabled = true;
      downloadLayoutBtn.disabled = true;
      return;
    }

    editorEl.textContent = fullText;
    setStatus(`转换完成，共 ${fullText.length} 字符。`, 'success');
    downloadBtn.disabled = false;
    downloadLayoutBtn.disabled = false;
  } catch (err) {
    console.error(err);
    setStatus(`解析失败：${err.message}`, 'error');
  }
});

async function downloadDocxText() {
  const ok = await ensureDocxLib();
  if (!ok) {
    setStatus('docx库未能加载，请检查网络或稍后重试。', 'error');
    return;
  }
  const content = editorEl.textContent || '';
  if (!content.trim()) {
    setStatus('没有可导出的内容', 'error');
    return;
  }
  let filename = (docxNameInput.value || '').trim() || 'converted.docx';
  if (!/\.docx$/i.test(filename)) filename = filename + '.docx';

  try {
    setStatus('正在生成DOCX（文本模式）...');
    const { Document, Packer, Paragraph } = window.docx;
    const paragraphs = content.split(/\n/).map(line => new Paragraph({ text: line }));
    const doc = new Document({ sections: [{ properties: {}, children: paragraphs }] });
    const blob = await Packer.toBlob(doc);

    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    setStatus('DOCX已生成（文本模式）', 'success');
  } catch (err) {
    console.error(err);
    setStatus(`生成失败：${err.message}`, 'error');
  }
}

async function downloadDocxLayout() {
  const ok = await ensureDocxLib();
  if (!ok) {
    setStatus('docx库未能加载，请检查网络或稍后重试。', 'error');
    return;
  }
  const file = pdfFileInput.files[0];
  if (!file) {
    setStatus('请先选择PDF文件', 'error');
    return;
  }
  let filename = (docxNameInput.value || '').trim() || 'pdf_layout.docx';
  if (!/\.docx$/i.test(filename)) filename = filename + '.docx';

  try {
    setStatus('正在生成DOCX（保留版式）...');
    const ab = await file.arrayBuffer();
    const data = toUint8(ab);
    const pdf = await pdfjsLib.getDocument({ data, useWorker: false }).promise;

    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2.4 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;
      const dataUrl = canvas.toDataURL('image/png');
      pages.push({ dataUrl, width: canvas.width, height: canvas.height });
    }

    const { Document, Packer, Paragraph, ImageRun } = window.docx;
    const targetWidthPx = 700; // 在Word中按页宽显示
    const sections = pages.map(p => {
      const base64 = p.dataUrl.replace(/^data:image\/\w+;base64,/, '');
      const img = base64ToUint8(base64);
      const scaledHeightPx = Math.max(1, Math.round(p.height * (targetWidthPx / p.width)));
      const para = new Paragraph({
        children: [
          new ImageRun({
            data: img,
            transformation: { width: targetWidthPx, height: scaledHeightPx },
          }),
        ],
      });
      return { properties: {}, children: [para] };
    });
    const doc = new Document({ sections });
    const blob = await Packer.toBlob(doc);

    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    setStatus('DOCX已生成（保留版式）', 'success');
  } catch (err) {
    console.error(err);
    setStatus(`生成失败：${err.message}`, 'error');
  }
}

// 事件绑定
downloadBtn.addEventListener('click', downloadDocxText);
downloadLayoutBtn.addEventListener('click', downloadDocxLayout);