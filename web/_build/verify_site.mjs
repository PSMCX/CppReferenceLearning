// 文档站自动校验：站内链接 + 搜索索引 + 选读标记一致性 + 移动端横向溢出 + 代码块复制按钮 + 中文加粗残留 + 公式残留
// 依赖 playwright-core（安装在站点 _build 目录）。
// 用法（在站点 _build 目录执行）：node verify_site.mjs [--strict]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '..');
const STRICT = process.argv.includes('--strict');

const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

const pages = fs.readdirSync(SITE).filter((f) => f.endsWith('.html'));
let failed = 0;
const fail = (msg) => { failed++; console.log('  ✗ ' + msg); };
const ok = (msg) => console.log('  ✓ ' + msg);
const skipBrowser = (why) => {
  console.log('  ⚠ 跳过浏览器校验：' + why);
  if (STRICT) fail('严格模式下不允许跳过浏览器校验');
};

// 1. 站内链接与资源引用
console.log('[1/7] 站内链接');
for (const f of pages) {
  const html = fs.readFileSync(path.join(SITE, f), 'utf8');
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const href = m[1];
    if (href.startsWith('#') || /^https?:/i.test(href) || href.startsWith('mailto:')) continue;
    const target = href.split('#')[0];
    if (target && !fs.existsSync(path.join(SITE, target))) fail(`${f} → 断链 ${href}`);
  }
  if (!html.includes('assets/style.css') || !html.includes('assets/app.js')) fail(`${f} 缺少样式或脚本引用`);
}
if (!failed) ok(`${pages.length} 个页面链接完整`);

// 2. 搜索索引
console.log('[2/7] 搜索索引');
try {
  const idx = JSON.parse(fs.readFileSync(path.join(SITE, 'search-index.json'), 'utf8'));
  const empty = idx.filter((e) => !e.t).length;
  if (!idx.length) fail('搜索索引为空');
  else if (empty) fail(`有 ${empty} 条索引正文为空`);
  else ok(`${idx.length} 条索引`);
} catch (e) {
  fail('search-index.json 读取失败：' + e.message);
}

// 6. 选读配置与源文档标题星号一致性（不依赖浏览器）
console.log('[3/7] 选读标记与源文档一致性');
{
  const cfgPath = path.join(SITE, 'site.config.json');
  if (!fs.existsSync(cfgPath)) {
    ok('跳过（历史站点无 site.config.json）');
  } else {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const src = path.resolve(SITE, cfg.sourceDir || '..');
    const pattern = new RegExp(cfg.sourcePattern || '^\\d{2}-.*\\.md$');
    const fromStars = new Set();
    const fromCfg = new Set(cfg.optionalNums || []);
    let sawStar = false;
    if (fs.existsSync(src)) {
      for (const f of fs.readdirSync(src).filter((x) => pattern.test(x))) {
        const h1 = fs.readFileSync(path.join(src, f), 'utf8').split('\n').find((l) => l.startsWith('# ')) || '';
        const m = /^#\s*\*\s*(\d+)/.exec(h1);
        if (m) { sawStar = true; fromStars.add(parseInt(m[1], 10)); }
      }
    }
    const eq = (a, b) => [...a].sort((x, y) => x - y).join(',') === [...b].sort((x, y) => x - y).join(',');
    if (!sawStar) ok('配置驱动（源文档标题无 * 标记）');
    else if (!eq(fromStars, fromCfg)) {
      fail(`optionalNums 与标题星号脱节：配置=[${[...fromCfg].sort((a,b)=>a-b)}] 源文档=[${[...fromStars].sort((a,b)=>a-b)}]；改 md 后请同步配置或清空 optionalNums`);
    } else ok(`${fromStars.size} 篇选读与源文档标题星号一致`);
  }
}

// 3~5. 浏览器检查
let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  skipBrowser('未安装 playwright-core（在 _build 执行 npm install playwright-core）');
  console.log(failed ? `\n校验未通过：${failed} 项` : '\n校验通过');
  process.exit(failed ? 1 : 0);
}
const exe = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
if (!exe) {
  skipBrowser('未找到 Edge/Chrome');
  console.log(failed ? `\n校验未通过：${failed} 项` : '\n校验通过');
  process.exit(failed ? 1 : 0);
}
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });

console.log('[4/7] 移动端横向溢出（375 / 320）');
for (const width of [375, 320]) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
  const bad = [];
  for (const f of pages) {
    await page.goto(pathToFileURL(path.join(SITE, f)).href);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > width) bad.push(`${f}=${sw}px`);
  }
  await page.close();
  bad.length ? fail(`${width}px 溢出：${bad.slice(0, 6).join(', ')}`) : ok(`${width}px 全部页面无横向溢出`);
}

console.log('[5/7] 代码块复制按钮（全部章节页）');
{
  const page = await browser.newPage({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });
  const chapters = pages.filter((f) => /^\d+\.html$/.test(f));
  let checked = 0;
  for (const f of chapters) {
    await page.goto(pathToFileURL(path.join(SITE, f)).href);
    const r = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll('.code-block')];
      if (!blocks.length) return { blocks: 0, missing: 0, moved: false };
      const missing = blocks.filter((b) => !b.querySelector('.code-bar .copy-btn')).length;
      const b = blocks.find((x) => { const p = x.querySelector('pre'); return p && p.scrollWidth > p.clientWidth + 10; }) || blocks[0];
      const pre = b.querySelector('pre');
      const btn = b.querySelector('.copy-btn');
      if (!btn) return { blocks: blocks.length, missing, moved: false };
      const rect = () => { const br = b.getBoundingClientRect(), rr = btn.getBoundingClientRect(); return [Math.round(rr.left - br.left), Math.round(rr.top - br.top)]; };
      const before = rect();
      pre.scrollLeft = Math.min(120, pre.scrollWidth);
      const after = rect();
      return { blocks: blocks.length, missing, moved: JSON.stringify(before) !== JSON.stringify(after) };
    });
    if (!r.blocks) continue;
    checked += r.blocks;
    if (r.missing) fail(`${f} 有 ${r.missing} 个代码块缺少复制按钮`);
    if (r.moved) fail(`${f} 复制按钮随代码横向滚动而移动`);
  }
  await page.close();
  if (checked) ok(`检查 ${chapters.length} 个章节页共 ${checked} 个代码块，按钮均固定在代码块右上角`);
}

console.log('[6/7] 正文中未解析的加粗星号（中文 flanking 回归）');
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const bad = [];
  for (const f of pages) {
    await page.goto(pathToFileURL(path.join(SITE, f)).href);
    const hits = await page.evaluate(() => {
      const root = document.querySelector('.article') || document.body;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const out = [];
      let n;
      while ((n = walker.nextNode())) {
        // 代码块里的 char**、// ******** 不是 Markdown 加粗
        if (n.parentElement && n.parentElement.closest('pre, code, script, style')) continue;
        if (n.nodeValue.includes('**')) out.push(n.nodeValue.trim().slice(0, 80));
      }
      return out;
    });
    if (hits.length) bad.push(`${f}: ${hits.slice(0, 2).join(' | ')}`);
  }
  await page.close();
  bad.length ? fail(`发现 ${bad.length} 个页面残留 **：${bad.slice(0, 3).join(' ; ')}`) : ok('全部页面正文无未解析的 **');
}

console.log('[7/7] 未渲染的数学公式（$…$ 残留）');
{
  const useKatex = fs.existsSync(path.join(SITE, 'assets', 'katex', 'katex.min.css'));
  if (!useKatex) {
    ok('跳过（站点未启用 KaTeX）');
  } else {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const bad = [];
    for (const f of pages) {
      await page.goto(pathToFileURL(path.join(SITE, f)).href);
      const hits = await page.evaluate(() => {
        const root = document.querySelector('.article') || document.body;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const out = [];
        let n;
        while ((n = walker.nextNode())) {
          if (n.parentElement && n.parentElement.closest('pre, code, script, style')) continue;
          const m = n.nodeValue.match(/\$[^$\n]{1,60}\$/g);
          if (!m) continue;
          for (const t of m) {
            const inner = t.slice(1, -1);
            // CMake 变量 ${...}、纯文本里的货币符号不算公式
            if (inner.includes('{') || inner.includes('}')) continue;
            if (!/[\^_]|\\[a-zA-Z]+|\d\s*[+\-*/=<>]/.test(inner)) continue;
            out.push(t);
          }
        }
        return out;
      });
      if (hits.length) bad.push(`${f}: ${hits.slice(0, 2).join(' | ')}`);
    }
    await page.close();
    bad.length ? fail(`发现未渲染的公式：${bad.slice(0, 3).join(' ; ')}`) : ok('正文公式均已渲染');
  }
}
await browser.close();
console.log(failed ? `\n校验未通过：${failed} 项` : '\n校验通过');
process.exit(failed ? 1 : 0);
