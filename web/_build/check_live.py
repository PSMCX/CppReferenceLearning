#!/usr/bin/env python3
"""发布后核对线上版本，快速判断「改了没生效」是旧链接、旧内容还是缓存。

用法：
  python check_live.py "https://xxx.app.workbuddy.host/02.html?sharecode=..." \
      --marker "<strong>变量（variable）</strong>"
"""
import argparse
import re
import sys
import urllib.request

UA = "Mozilla/5.0 (compatible; docs-site-builder-check/1.0)"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("--marker", default="", help="本次改动的特征字符串，检查是否已上线")
    ap.add_argument("--timeout", type=float, default=20)
    args = ap.parse_args()

    req = urllib.request.Request(args.url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=args.timeout) as resp:
        status = resp.status
        final_url = resp.geturl()
        body = resp.read().decode("utf-8", "replace")

    title = re.search(r"<title>(.*?)</title>", body, re.S | re.I)
    print(f"HTTP {status}  {final_url}")
    print("标题：" + (title.group(1).strip() if title else "(无)"))
    if "链接已失效" in body or "已下线" in body:
        print("⚠  平台返回失效页：该链接已下线，换用当前发布链接")
    print(f"长度：{len(body)} 字符 | <strong> {body.count('<strong>')} 处 | code-block {body.count('code-block')} 处 | 正文残留 ** {body.count('**')} 处")
    if args.marker:
        hit = args.marker in body
        print(("✓ 已上线：" if hit else "✗ 未上线：") + args.marker)
    if ("链接已失效" in body) or (args.marker and args.marker not in body):
        sys.exit(1)


if __name__ == "__main__":
    main()
