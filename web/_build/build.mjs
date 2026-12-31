import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js/lib/core';
import cpp from 'highlight.js/lib/languages/cpp';
import bash from 'highlight.js/lib/languages/bash';
import katex from 'katex';

hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('bash', bash);

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(BUILD_DIR, '..', '..');
const OUT = path.resolve(BUILD_DIR, '..');

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// KaTeX 资源本地化：CSS + 字体复制到站点 assets/katex，保证离线可读、无 CDN 依赖
const KATEX_DIST = path.join(BUILD_DIR, 'node_modules', 'katex', 'dist');
const hasKatex = fs.existsSync(KATEX_DIST);
if (hasKatex) {
  const outDir = path.join(OUT, 'assets', 'katex');
  fs.mkdirSync(path.join(outDir, 'fonts'), { recursive: true });
  fs.copyFileSync(path.join(KATEX_DIST, 'katex.min.css'), path.join(outDir, 'katex.min.css'));
  for (const f of fs.readdirSync(path.join(KATEX_DIST, 'fonts'))) {
    if (!f.endsWith('.woff2')) continue; // 现代浏览器只用 woff2，回退格式可省
    fs.copyFileSync(path.join(KATEX_DIST, 'fonts', f), path.join(outDir, 'fonts', f));
  }
}

// 数学公式渲染：只渲染「明确像公式」的内容，绝不碰 CMake ${...}、shell $ 提示符、gdb $1
// 规则：跳过围栏代码块与行内代码；内容不含 { } $；首尾非空白；且满足数学特征
//      （含上下标 ^ _、反斜杠命令，或数字+运算符）；KaTeX 解析失败则保留原文。
const MATH_FEATURE = /[\^_]|\\[a-zA-Z]+|\d\s*[+\-*/=<>]\s*\d|[+\-*/=<>^_]\s*\d/;
const looksLikeMath = (s) => MATH_FEATURE.test(s);
const renderMath = (raw) => {
  if (!hasKatex) return raw;
  const stash = [];
  const hold = (s) => { stash.push(s); return `\u0000${stash.length - 1}\u0000`; };
  const katexToHtml = (tex, displayMode) => {
    try {
      return katex.renderToString(tex, { displayMode, throwOnError: false, output: 'html' });
    } catch {
      return null;
    }
  };
  // 先按围栏切段：代码段原样保留，文本段才处理公式
  const segs = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let cur = [];
  for (const line of raw.split('\n')) {
    const fm = line.match(/^\s*(`{3,}|~{3,})/);
    if (inFence) {
      cur.push(line);
      if (fm && fm[1][0] === fenceChar && fm[1].length >= fenceLen) {
        inFence = false;
        segs.push({ code: true, lines: cur });
        cur = [];
      }
      continue;
    }
    if (fm) {
      if (cur.length) { segs.push({ code: false, lines: cur }); cur = []; }
      inFence = true;
      fenceChar = fm[1][0];
      fenceLen = fm[1].length;
      cur.push(line);
      continue;
    }
    cur.push(line);
  }
  if (cur.length) segs.push({ code: inFence, lines: cur });

  const out = [];
  for (const seg of segs) {
    if (seg.code) { out.push(seg.lines.join('\n')); continue; }
    let text = seg.lines.join('\n');
    // 块公式 $$...$$（可跨行）
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (m, tex) => {
      const t = tex.trim();
      if (!t || t.includes('{') || t.includes('}') || !looksLikeMath(t)) return m;
      return katexToHtml(t, true) || m;
    });
    // 行内公式 $...$（逐行，且行内代码先占位，避免反引号里的 $ 被当成公式）
    const rendered = text.split('\n').map((line) => {
      let l = line.replace(/`+[^`\n]*`+/g, (m) => hold(m));
      l = l.replace(/(?<!\\)\$([^$\n]+?)\$/g, (m, tex, offset, whole) => {
        const t = tex.trim();
        if (!t || t.includes('{') || t.includes('}') || !looksLikeMath(t)) return m;
        const before = whole.slice(0, offset).replace(/\u0000\d+\u0000/g, '').slice(-1);
        const after = whole.slice(offset + m.length).slice(0, 1);
        if (before && /[A-Za-z0-9_]/.test(before)) return m; // 如 $HOME 前有字母
        if (after && /[A-Za-z0-9]/.test(after)) return m;    // 如 $2^n$x
        return katexToHtml(t, false) || m;
      });
      return l;
    });
    out.push(rendered.join('\n'));
  }
  return out.join('\n').replace(/\u0000(\d+)\u0000/g, (_, i) => stash[Number(i)]);
};


const plain = (s = '') => String(s)
  .replace(/```[\s\S]*?```/g, ' ')
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/`/g, '')
  .replace(/[*_>#|]/g, ' ')
  .replace(/^\s*[-+]\s+/gm, '')
  .replace(/\s+/g, ' ')
  .trim();

// CommonMark 的强调边界规则在中文里会失效：
// 如「**变量（variable）**是…」右定界符前一个字符是标点「）」、后一个字符是汉字，
// 既不是右 flanking 也不是合法闭定界符，marked 会把 ** 原样输出。
// 构建前按行把配对 **...** 转成 <strong>，同时保护围栏代码块与行内代码。
const fixCjkBold = (raw) => {
  const stash = [];
  const hold = (s) => { stash.push(s); return `\u0000${stash.length - 1}\u0000`; };
  let out = '';
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  for (const line of raw.split('\n')) {
    const fm = line.match(/^\s*(`{3,}|~{3,})/);
    if (inFence) {
      if (fm && fm[1][0] === fenceChar && fm[1].length >= fenceLen) inFence = false;
      out += line + '\n';
      continue;
    }
    if (fm) {
      inFence = true;
      fenceChar = fm[1][0];
      fenceLen = fm[1].length;
      out += line + '\n';
      continue;
    }
    let l = line.replace(/`+[^`\n]*`+/g, (m) => hold(m));
    l = l.replace(/\*\*((?:\\.|[^*\n]|\*(?!\*))+?)\*\*/g, (m, inner) => {
      if (!inner.trim() || inner.endsWith('*')) return m;
      return `<strong>${inner}</strong>`;
    });
    l = l.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[Number(i)]);
    out += l + '\n';
  }
  return out;
};

const PARTS = [
  { label: '导览', from: 0, to: 0 },
  { label: '第一部分 · 入门基础', from: 1, to: 8 },
  { label: '第二部分 · 面向对象', from: 9, to: 13 },
  { label: '第三部分 · 泛型编程与标准库', from: 14, to: 18 },
  { label: '第四部分 · 语言机制', from: 19, to: 21 },
  { label: '第五部分 · 拓展与进阶', from: 22, to: 28 },
  { label: '附录', from: 29, to: 30 },
];

const files = fs.readdirSync(ROOT).filter((f) => /^\d{2}-.*\.md$/.test(f)).sort();
if (!files.length) throw new Error('未在上级目录找到章节 Markdown 文件');

const docs = [];
const searchIndex = [];

for (const file of files) {
  const raw = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const num = parseInt(file.slice(0, 2), 10);
  const outName = `${String(num).padStart(2, '0')}.html`;
  const h1 = raw.split('\n').find((l) => l.startsWith('# ')) || `# ${file}`;
  const title = plain(h1.replace(/^#\s+/, ''));
  // 「了解即可」完全以 Markdown 一级标题前的 * 为准，避免硬编码编号与文档脱节
  const isOptional = /^#\s*\*\s*\d/.test(h1);
  const firstPara = (() => {
    const lines = raw.split('\n');
    const start = lines.findIndex((l) => l.startsWith('# ')) + 1;
    for (let i = start; i < lines.length; i++) {
      const l = lines[i].trim();
      if (!l || l.startsWith('#') || l.startsWith('>') || l.startsWith('---') || l.startsWith('|')) continue;
      return plain(l).slice(0, 90);
    }
    return '';
  })();

  const headings = [];
  let counter = 0;
  const marked = new Marked({
    gfm: true,
    breaks: false,
  });
  marked.use(markedHighlight({
    langPrefix: 'language-',
    highlight(code, lang) {
      const language = hljs.getLanguage(lang) ? lang : 'cpp';
      try {
        return hljs.highlight(code, { language, ignoreIllegals: true }).value;
      } catch {
        return esc(code);
      }
    },
  }));
  marked.use({
    renderer: {
      heading(token) {
        const id = `h${++counter}`;
        const text = plain(token.text);
        headings.push({ depth: token.depth, text, id });
        const inner = this.parser.parseInline(token.tokens);
        return `<h${token.depth} id="${id}">${inner}<a class="heading-anchor" href="#${id}" aria-label="锚点">#</a></h${token.depth}>\n`;
      },
      link(token) {
        let href = token.href || '';
        if (/\.md(?:#[^)]*)?$/i.test(href)) {
          const chapter = href.match(/(\d{2})-[^/#]*\.md(?:#([^)]*))?/i);
          href = chapter
            ? `${chapter[1]}.html${chapter[2] ? '#' + chapter[2] : ''}`
            : href.replace(/\.md(?:#([^)]*))?$/i, '.html#$1').replace(/#$/, '');
        }
        const titleAttr = token.title ? ` title="${esc(token.title)}"` : '';
        const external = /^https?:\/\//i.test(href);
        const target = external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${esc(href)}"${titleAttr}${target}>${this.parser.parseInline(token.tokens)}</a>`;
      },
    },
  });

  const body = marked.parse(fixCjkBold(renderMath(raw)))
    .replace(/<table>/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, '</table></div>')
    .replace(/<pre>/g, '<div class="code-block"><pre>')
    .replace(/<\/pre>/g, '</pre></div>');
  const toc = headings.filter((h) => h.depth >= 2);

  // 搜索索引：按二级/三级标题切分章节
  let sectionOrdinal = 0;
  let current = { c: title, f: outName, s: '概览', id: '', t: '' };
  let inFence = false;
  const pushCurrent = () => {
    const text = plain(current.t);
    if (text) searchIndex.push({ c: current.c, f: current.f, s: current.s, id: current.id, t: text });
  };
  for (const line of raw.split('\n')) {
    if (/^```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    if (/^#{2,3}\s+/.test(line)) {
      pushCurrent();
      const h = toc[sectionOrdinal++];
      current = {
        c: title,
        f: outName,
        s: plain(line.replace(/^#{2,3}\s+/, '')),
        id: h ? h.id : '',
        t: '',
      };
    } else {
      current.t += `${line}\n`;
    }
  }
  pushCurrent();

  docs.push({ num, file: outName, title, isOptional, body, toc, firstPara });
}

const groupDocs = (part) => docs.filter((d) => d.num >= part.from && d.num <= part.to);
const navHtml = PARTS.map((part) => {
  const items = groupDocs(part).map((d) => `<a class="nav-link" href="${d.file}" data-file="${d.file}"><span class="nav-num">${String(d.num).padStart(2, '0')}</span><span class="nav-title">${esc(d.title.replace(/^\*\s*\d+\s*/, ''))}</span>${d.isOptional ? '<span class="nav-badge">了</span>' : ''}</a>`).join('');
  return `<div class="nav-group"><div class="nav-group-title">${esc(part.label)}</div>${items}</div>`;
}).join('');

function shell({ title, body, activeFile = '', showSidebar = true, tocHtml = '', prevNextHtml = '' }) {
  const tocPanel = showSidebar ? `<aside class="toc-panel"><div class="toc-title">本页目录</div><nav class="toc-list">${tocHtml || '<span class="toc-empty">无小节</span>'}</nav></aside>` : '';
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="C++ 学习手册在线阅读版：按顺序整理的语言基础、面向对象、泛型编程与标准库、语言机制及进阶主题。">
<title>${esc(title)} · C++ 学习手册</title>
<link rel="stylesheet" href="assets/style.css">
${hasKatex ? '<link rel="stylesheet" href="assets/katex/katex.min.css">' : ''}
<script>try{var t=localStorage.getItem('cpp-theme');document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){document.documentElement.dataset.theme='light'}</script>
<script>try{if(localStorage.getItem('cpp-sidebar-hidden')==='1')document.documentElement.classList.add('sidebar-hidden')}catch(e){}</script>
<script async src="https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-analytics@latest/lib/analytics.global.js"></script>
</head>
<body>
<div class="progress" id="progress"></div>
<header class="topbar">
  <div class="topbar-inner">
    <button class="icon-btn menu-btn" id="menuBtn" aria-label="打开目录">☰</button>
    <a class="brand" href="index.html"><span class="brand-mark">C++</span><span>学习手册</span></a>
    <div class="search-wrap">
      <span class="search-icon">⌕</span>
      <input id="searchInput" type="search" placeholder="搜索所有章节内容… 按 / 聚焦" autocomplete="off" spellcheck="false">
      <kbd>/</kbd>
      <div class="search-results" id="searchResults" hidden></div>
    </div>
    ${showSidebar ? '<button class="icon-btn sidebar-toggle" id="sidebarToggle" title="隐藏章节目录" aria-label="隐藏章节目录">隐藏目录</button>' : ''}
    <button class="icon-btn theme-btn" id="themeBtn" title="切换明暗主题" aria-label="切换明暗主题">◐</button>
  </div>
</header>
<div class="mobile-overlay" id="mobileOverlay"></div>
<div class="shell${showSidebar ? '' : ' shell-wide'}">
  ${showSidebar ? `<aside class="sidebar" id="sidebar"><div class="sidebar-head"><a class="sidebar-home" href="index.html">📚 总览与学习路线</a><button class="sidebar-collapse" id="sidebarCollapse" title="隐藏章节目录" aria-label="隐藏章节目录">«</button></div><nav class="nav-list">${navHtml}</nav><div class="sidebar-foot">C++ 学习手册 · 离线可用</div></aside>` : ''}
  <main class="content">${body}${prevNextHtml}</main>
  ${tocPanel}
</div>
<script src="assets/app.js"></script>
</body>
</html>`;
}

// 章节页
for (const d of docs) {
  const idx = docs.findIndex((x) => x.file === d.file);
  const prev = docs[idx - 1];
  const next = docs[idx + 1];
  const tocHtml = d.toc.map((h) => `<a href="#${h.id}" class="toc-item toc-depth-${h.depth}">${esc(h.text)}</a>`).join('');
  const prevNext = `<nav class="chapter-nav">${prev ? `<a class="chapter-nav-link prev" href="${prev.file}"><span>← 上一篇</span><strong>${esc(prev.title)}</strong></a>` : '<span></span>'}${next ? `<a class="chapter-nav-link next" href="${next.file}"><span>下一篇 →</span><strong>${esc(next.title)}</strong></a>` : '<span></span>'}</nav>`;
  const body = `<article class="article"><div class="article-meta"><a href="index.html">全部章节</a><span>/</span><span>${String(d.num).padStart(2, '0')}</span>${d.isOptional ? '<span class="meta-badge">了解即可</span>' : '<span class="meta-badge core">核心章节</span>'}</div>${d.body}</article>`;
  fs.writeFileSync(path.join(OUT, d.file), shell({ title: d.title, body, activeFile: d.file, tocHtml, prevNextHtml: prevNext }), 'utf8');
}

// 首页
const cards = PARTS.map((part) => {
  const items = groupDocs(part);
  if (!items.length) return '';
  const lis = items.map((d) => `<a class="card" href="${d.file}"><div class="card-top"><span class="card-num">${String(d.num).padStart(2, '0')}</span>${d.isOptional ? '<span class="card-tag">了解</span>' : '<span class="card-tag core">核心</span>'}</div><div class="card-title">${esc(d.title.replace(/^\*\s*\d+\s*/, ''))}</div><p class="card-desc">${esc(d.firstPara || '点击进入阅读')}</p><span class="card-arrow">→</span></a>`).join('');
  return `<section class="part"><h2 class="part-title">${esc(part.label)}<span class="part-count">${items.length} 篇</span></h2><div class="card-grid">${lis}</div></section>`;
}).join('');
const indexBody = `<div class="hero"><div class="hero-badge">基于 CppReference 体系整理 · 中文</div><h1>C++ 学习手册</h1><p>从第一个程序到现代 C++：31 篇按认知顺序编排的笔记，随时在线查阅。</p><div class="hero-stats"><span><strong>${docs.length}</strong> 篇文档</span><span><strong>${PARTS.length - 1}</strong> 个部分</span><span><strong>240+</strong> 段可编译示例</span></div><div class="hero-tip">💡 顶部搜索框可直接检索全文，支持按 <code>/</code> 快速聚焦。</div></div>${cards}`;
fs.writeFileSync(path.join(OUT, 'index.html'), shell({ title: '目录与学习路线', body: indexBody, showSidebar: false }), 'utf8');

fs.writeFileSync(path.join(OUT, 'search-index.json'), JSON.stringify(searchIndex), 'utf8');
console.log(`已生成 ${docs.length + 1} 个页面，搜索条目 ${searchIndex.length} 条，输出目录：${OUT}`);
