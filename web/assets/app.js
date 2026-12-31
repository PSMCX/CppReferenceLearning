(function () {
  'use strict';

  // 主题切换
  var themeBtn = document.getElementById('themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('cpp-theme', next); } catch (e) {}
      themeBtn.textContent = next === 'dark' ? '☀' : '◐';
    });
    themeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? '☀' : '◐';
  }

  // 章节页：隐藏/显示左侧目录（顶部按钮 + 侧栏内 « 按钮）
  var sidebarToggle = document.getElementById('sidebarToggle');
  var sidebarCollapse = document.getElementById('sidebarCollapse');
  if (sidebarToggle || sidebarCollapse) {
    function syncSidebarButtons() {
      var hidden = document.documentElement.classList.contains('sidebar-hidden');
      [sidebarToggle, sidebarCollapse].forEach(function (b) {
        if (!b) return;
        b.classList.toggle('off', hidden);
        var label = hidden ? '显示章节目录' : '隐藏章节目录';
        b.title = label;
        b.setAttribute('aria-label', label);
      });
      if (sidebarToggle) sidebarToggle.textContent = hidden ? '显示目录' : '隐藏目录';
    }
    function toggleSidebar() {
      var hidden = document.documentElement.classList.toggle('sidebar-hidden');
      try { localStorage.setItem('cpp-sidebar-hidden', hidden ? '1' : '0'); } catch (e) {}
      syncSidebarButtons();
    }
    syncSidebarButtons();
    if (sidebarToggle) sidebarToggle.addEventListener('click', toggleSidebar);
    if (sidebarCollapse) sidebarCollapse.addEventListener('click', toggleSidebar);
  }

  // 移动端目录
  var menuBtn = document.getElementById('menuBtn');
  var overlay = document.getElementById('mobileOverlay');
  function closeMenu() { document.body.classList.remove('sidebar-open'); }
  if (menuBtn) menuBtn.addEventListener('click', function () { document.body.classList.toggle('sidebar-open'); });
  if (overlay) overlay.addEventListener('click', closeMenu);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.nav-link');
    if (a) closeMenu();
  });

  // 阅读进度
  var progress = document.getElementById('progress');
  function updateProgress() {
    if (!progress) return;
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    progress.style.width = (max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0) + '%';
  }
  window.addEventListener('scroll', updateProgress, { passive: true });
  updateProgress();

  // 当前章节高亮
  var activeLinks = document.querySelectorAll('.nav-link');
  if (activeLinks.length) {
    var here = location.pathname.split('/').pop() || 'index.html';
    activeLinks.forEach(function (a) {
      if (a.dataset.file === here) a.classList.add('active');
    });
  }

  // 代码块复制按钮
  document.querySelectorAll('.article pre').forEach(function (pre) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = '复制';
    btn.addEventListener('click', function () {
      var code = pre.querySelector('code');
      var text = code ? code.innerText : pre.innerText;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          btn.textContent = '已复制';
          setTimeout(function () { btn.textContent = '复制'; }, 1400);
        }).catch(function () { btn.textContent = '失败'; });
      } else {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); btn.textContent = '已复制'; } catch (e) { btn.textContent = '失败'; }
        document.body.removeChild(ta);
        setTimeout(function () { btn.textContent = '复制'; }, 1400);
      }
    });
    var host = pre.closest('.code-block');
    if (host) {
      var bar = host.querySelector('.code-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'code-bar';
        var codeEl = pre.querySelector('code');
        var m = /language-([a-z0-9+#.-]+)/i.exec((codeEl && codeEl.className) || '');
        var lang = m ? m[1].toLowerCase() : 'code';
        var label = document.createElement('span');
        label.className = 'code-lang';
        label.textContent = (lang === 'cpp' || lang === 'c++') ? 'C++' : (lang === 'c' ? 'C' : lang);
        bar.appendChild(label);
        host.insertBefore(bar, pre);
      }
      bar.appendChild(btn);
    } else {
      pre.appendChild(btn);
    }
  });

  // 目录高亮
  var tocItems = Array.prototype.slice.call(document.querySelectorAll('.toc-item'));
  var headings = tocItems.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  function updateToc() {
    var last = -1;
    for (var i = 0; i < headings.length; i++) {
      if (headings[i] && headings[i].getBoundingClientRect().top <= 110) last = i;
    }
    tocItems.forEach(function (a, i) { a.classList.toggle('active', i === last); });
  }
  if (tocItems.length) {
    window.addEventListener('scroll', updateToc, { passive: true });
    updateToc();
  }

  // 全文搜索
  var input = document.getElementById('searchInput');
  var results = document.getElementById('searchResults');
  var index = null;
  var rawIndex = '';

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function highlight(text, tokens) {
    var out = escapeHtml(text);
    if (!tokens.length) return out;
    var re = new RegExp('(' + tokens.slice().sort(function (a, b) { return b.length - a.length; })
      .map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
    return out.replace(re, '<mark>$1</mark>');
  }
  function snippet(text, tokens, len) {
    var lower = text.toLowerCase();
    var pos = -1;
    for (var i = 0; i < tokens.length; i++) {
      var p = lower.indexOf(tokens[i]);
      if (p >= 0 && (pos < 0 || p < pos)) pos = p;
    }
    var start = pos < 0 ? 0 : Math.max(0, pos - 30);
    var s = text.slice(start, start + len);
    return (start > 0 ? '…' : '') + s + (start + len < text.length ? '…' : '');
  }

  function render(query) {
    if (!results) return;
    var tokens = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    if (!tokens.length) { results.hidden = true; results.innerHTML = ''; return; }
    var matches = [];
    for (var i = 0; i < index.length; i++) {
      var e = index[i];
      var hay = (e.c + ' ' + e.s + ' ' + e.t).toLowerCase();
      var ok = true, score = 0;
      for (var j = 0; j < tokens.length; j++) {
        var t = tokens[j];
        if (hay.indexOf(t) < 0) { ok = false; break; }
        if (e.c.toLowerCase().indexOf(t) >= 0) score += 6;
        if (e.s.toLowerCase().indexOf(t) >= 0) score += 3;
        score += Math.min(3, (e.t.toLowerCase().split(t).length - 1));
      }
      if (ok) matches.push({ e: e, score: score });
    }
    matches.sort(function (a, b) { return b.score - a.score; });
    if (!matches.length) {
      results.innerHTML = '<div class="search-empty">没有找到匹配内容</div>';
    } else {
      results.innerHTML = matches.slice(0, 12).map(function (m) {
        var e = m.e;
        var href = e.f + (e.id ? '#' + e.id : '');
        return '<a class="search-result" href="' + href + '">' +
          '<div class="sr-path">' + highlight(e.c, tokens) + (e.s && e.s !== '概览' ? ' › ' + highlight(e.s, tokens) : '') + '</div>' +
          '<div class="sr-title">' + highlight(e.s === '概览' ? e.c : e.s, tokens) + '</div>' +
          '<div class="sr-snippet">' + highlight(snippet(e.t, tokens, 120), tokens) + '</div></a>';
      }).join('');
    }
    results.hidden = false;
  }

  if (input && results) {
    input.addEventListener('focus', function () {
      if (!index) {
        fetch('search-index.json').then(function (r) { return r.text(); }).then(function (text) {
          rawIndex = text;
          index = JSON.parse(rawIndex);
          if (input.value.trim()) render(input.value.trim());
        }).catch(function () { index = []; });
      }
      if (input.value.trim()) render(input.value.trim());
    });
    input.addEventListener('input', function () {
      var q = input.value.trim();
      if (!index) {
        fetch('search-index.json').then(function (r) { return r.text(); }).then(function (text) {
          index = JSON.parse(text);
          render(q);
        }).catch(function () { index = []; render(q); });
        return;
      }
      render(q);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; results.hidden = true; input.blur(); }
      if (e.key === 'Enter') {
        var first = results.querySelector('.search-result');
        if (first) location.href = first.getAttribute('href');
      }
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.search-wrap')) results.hidden = true;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
        e.preventDefault();
        input.focus();
      }
    });
  }
})();
