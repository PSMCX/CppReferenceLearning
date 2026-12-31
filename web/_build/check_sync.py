"""逐行核对源 Markdown 与生成 HTML 的正文是否一致（跳过围栏代码块）。

用法：python check_sync.py --root <项目根目录> [--web <站点目录>]
退出码：0 = 全部匹配；1 = 有未匹配行或缺少页面。
"""
import argparse, glob, html, json, os, re, sys
from html.parser import HTMLParser

ap = argparse.ArgumentParser()
ap.add_argument('--root', required=True, help='源 Markdown 所在的项目根目录')
ap.add_argument('--web', default=None, help='生成的站点目录，默认 <root>/web')
args = ap.parse_args()
ROOT = os.path.abspath(args.root)
WEB = os.path.abspath(args.web or os.path.join(ROOT, 'web'))


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.skip += 1
        if tag in ('p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'pre', 'blockquote', 'br'):
            self.parts.append('\n')

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip = max(0, self.skip - 1)
        if tag in ('p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'pre', 'blockquote'):
            self.parts.append('\n')

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def norm(s):
    return re.sub(r'\s+', '', html.unescape(s))


# 与 build.mjs 的 renderMath 保持一致：只有「明确像公式」的内容才渲染
MATH_FEATURE = re.compile(r'[\^_]|\\[a-zA-Z]+|\d\s*[+\-*/=<>]\s*\d|[+\-*/=<>^_]\s*\d')
K = '\u0001K\u0001'  # 公式占位符（md 与 html 两侧统一）


def is_math(tex: str) -> bool:
    t = tex.strip()
    if not t or '{' in t or '}' in t:
        return False
    return bool(MATH_FEATURE.search(t))


def md_math_to_placeholder(text: str) -> str:
    """行内公式 $...$ → 占位符（块公式由文档级函数处理）。"""
    def inline(m):
        if not is_math(m.group(1)):
            return m.group(0)
        before = m.string[:m.start()].replace(K, '')[-1:]
        after = m.string[m.end():][:1]
        if before and re.match(r'[A-Za-z0-9_]', before):
            return m.group(0)
        if after and re.match(r'[A-Za-z0-9]', after):
            return m.group(0)
        return K
    return re.sub(r'(?<!\\)\$([^$\n]+?)\$', inline, text)


def md_block_math_to_placeholder(text: str) -> str:
    """文档级：把跨行的块公式 $$...$$ 换成占位符（代码围栏内保持原样）。"""
    segs = []          # [(is_code, text)]
    in_fence = False
    fence_char = ''
    fence_len = 0
    cur = []
    for line in text.split('\n'):
        fm = re.match(r'^\s*(`{3,}|~{3,})', line)
        if in_fence:
            cur.append(line)
            if fm and fm[1][0] == fence_char and len(fm[1]) >= fence_len:
                in_fence = False
                segs.append((True, '\n'.join(cur)))
                cur = []
            continue
        if fm:
            if cur:
                segs.append((False, '\n'.join(cur)))
                cur = []
            in_fence = True
            fence_char = fm[1][0]
            fence_len = len(fm[1])
            cur.append(line)
            continue
        cur.append(line)
    if cur:
        segs.append((in_fence, '\n'.join(cur)))

    def render_segment(seg):
        return re.sub(r'\$\$([\s\S]+?)\$\$',
                      lambda m: K if is_math(m.group(1)) else m.group(0), seg)

    return '\n'.join(seg if is_code else render_segment(seg) for is_code, seg in segs)


def strip_katex(html_src: str) -> str:
    """把 KaTeX 渲染出的片段整体替换成占位符（display 优先）。"""
    out = []
    i = 0
    while True:
        d = html_src.find('<span class="katex-display">', i)
        k = html_src.find('<span class="katex">', i)
        if d == -1 and k == -1:
            out.append(html_src[i:])
            break
        if d != -1 and (k == -1 or d < k):
            start, tag = d, '<span class="katex-display">'
        else:
            start, tag = k, '<span class="katex">'
        depth = 0
        j = start
        while j < len(html_src):
            nxt_open = html_src.find('<span', j)
            nxt_close = html_src.find('</span>', j)
            if nxt_close == -1:
                j = len(html_src)
                break
            if nxt_open != -1 and nxt_open < nxt_close:
                depth += 1
                j = nxt_open + 5
                continue
            depth -= 1
            j = nxt_close + 7
            if depth == 0:
                break
        out.append(html_src[i:start])
        out.append(K)
        i = j
    return ''.join(out)


def md_line_norm(line):
    line = line.strip()
    if not line or re.match(r'^\|?[\s:|-]+\|?$', line):
        return ''
    stash = []
    line = re.sub(r'`+([^`\n]*)`+', lambda m: (stash.append(m.group(1)), f'\x00{len(stash)-1}\x00')[1], line)
    line = re.sub(r'^#{1,6}\s*', '', line)
    line = re.sub(r'^>\s?', '', line)
    line = re.sub(r'^\s*[-+*]\s+', '', line)
    line = re.sub(r'^\[[ xX]\]\s*', '', line)  # 任务列表复选框渲染为 <input>
    line = re.sub(r'!\[([^\]]*)\]\([^)]*\)', r'\1', line)
    line = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', line)
    line = line.replace('\\*', '*').replace('\\_', '_')
    line = re.sub(r'\*\*(.+?)\*\*', r'\1', line)
    line = line.replace('\\|', '\x01').replace('|', ' ').replace('\x01', '|')
    line = re.sub(r'^\s*\d+\.\s+', '', line)
    line = re.sub(r'\x00(\d+)\x00', lambda m: stash[int(m.group(1))], line)
    line = line.replace('\\|', '|')
    line = md_math_to_placeholder(line)
    return norm(line)


def html_text(path):
    s = open(path, encoding='utf-8').read()
    m = re.search(r'<article class="article">(.*?)</article>', s, re.S)
    if not m:
        return ''
    body = re.sub(r'<div class="article-meta">.*?</div>', '', m.group(1), count=1, flags=re.S)
    body = re.sub(r'<a class="heading-anchor"[^>]*>#</a>', '', body)
    body = strip_katex(body)
    p = TextExtractor()
    p.feed(body)
    return norm(''.join(p.parts))


def source_files():
    """优先按 site.config.json 的 sourcePattern 匹配，兼容无配置的历史站点。"""
    cfg_path = os.path.join(WEB, 'site.config.json')
    pattern_str = None
    if os.path.exists(cfg_path):
        try:
            pattern_str = json.loads(open(cfg_path, encoding='utf-8').read()).get('sourcePattern')
        except Exception:
            pass
    if pattern_str:
        try:
            rx = re.compile(pattern_str)
            return sorted(os.path.join(ROOT, f) for f in os.listdir(ROOT) if rx.search(f))
        except re.error as e:
            print(f'⚠  sourcePattern 无效：{pattern_str} ({e})，回退默认规则')
    return sorted(glob.glob(os.path.join(ROOT, '[0-9][0-9]-*.md')))


def out_name(md):
    base = os.path.basename(md)
    m = re.match(r'^(\d{2})-', base)
    return (m.group(1) if m else os.path.splitext(base)[0]) + '.html'


files = source_files()
total_lines = 0
total_missing = 0
for md in files:
    hp = os.path.join(WEB, out_name(md))
    if not os.path.exists(hp):
        print('MISSING HTML', hp)
        total_missing += 1
        continue
    ht = html_text(hp)
    missing = []
    in_fence = False
    raw = md_block_math_to_placeholder(open(md, encoding='utf-8').read())
    for i, line in enumerate(raw.split('\n'), 1):
        if re.match(r'^\s*(`{3,}|~{3,})', line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        n = md_line_norm(line)
        if len(n) < 6:
            continue
        total_lines += 1
        if n not in ht:
            missing.append((i, n[:110]))
    if missing:
        total_missing += len(missing)
        print(f'{os.path.basename(md)} -> {os.path.basename(hp)} : {len(missing)} 行未匹配 (html len={len(ht)})')
        for i, t in missing[:6]:
            print(f'   L{i}: {t}')

print(f'检查 {len(files)} 篇文档，{total_lines} 行正文，未匹配 {total_missing} 行')
sys.exit(1 if total_missing else 0)
