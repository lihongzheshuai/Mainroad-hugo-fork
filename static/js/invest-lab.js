(function () {
  var FONT_STEPS = [0.88, 0.94, 1.0, 1.08, 1.15];
  var AD_CLIENT = document.documentElement.getAttribute('data-ad-client') || 'ca-pub-7615326632728696';
  var AD_SLOT = document.documentElement.getAttribute('data-ad-slot') || '2477304429';

  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 2000);
  }

  function updateThemeBtn(mode) {
    var label = document.getElementById('theme-label');
    if (label) label.textContent = mode === 'dark' ? '浅色' : '深色';
  }

  window.toggleTheme = function () {
    var cur = document.documentElement.getAttribute('data-theme') || 'light';
    var next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('invest_theme', next); } catch (e) {}
    updateThemeBtn(next);
  };

  window.cycleFont = function () {
    var curScale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--font-scale')) || 1.0;
    var idx = 2;
    for (var i = 0; i < FONT_STEPS.length; i++) {
      if (Math.abs(FONT_STEPS[i] - curScale) < 0.02) { idx = i; break; }
    }
    var next = FONT_STEPS[(idx + 1) % FONT_STEPS.length];
    document.documentElement.style.setProperty('--font-scale', String(next));
    try { localStorage.setItem('invest_font_scale', String(next)); } catch (e) {}
    var btn = document.getElementById('font-btn');
    if (btn) btn.textContent = 'Aa ' + Math.round(next * 100) + '%';
  };

  window.sharePost = function (title, url, summary) {
    var text = '【' + title + '】\n' + (summary ? summary + '\n' : '') + '阅读全文：' + url;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('已复制标题与链接，可直接粘贴分享');
      }).catch(function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  };

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast('已复制标题与链接'); } catch (e) {}
    document.body.removeChild(ta);
  }

  function enhanceArticle() {
    var prose = document.getElementById('article-prose');
    if (!prose) return;

    // 1. Wrap all tables in responsive horizontal-scroll containers & apply A-share red/green semantics
    var tables = prose.querySelectorAll('table');
    tables.forEach(function (tbl) {
      if (tbl.parentElement && tbl.parentElement.classList.contains('table-wrap')) return;
      var hint = document.createElement('div');
      hint.className = 'table-hint mono';
      hint.textContent = '← 表格支持左右滑动查看完整列 →';
      var wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      tbl.parentNode.insertBefore(hint, tbl);
      tbl.parentNode.insertBefore(wrap, tbl);
      wrap.appendChild(tbl);

      var rows = tbl.querySelectorAll('tbody tr');
      var numericCols = {};
      rows.forEach(function (tr) {
        var cells = tr.querySelectorAll('td');
        cells.forEach(function (td, idx) {
          var raw = (td.textContent || '').trim();
          if (/^[+-]?\d[\d,\.]*\s*(%|亿|万|元|天|只|倍|x|点|BP|bp)?(\s*\([+-]?\d+(\.\d+)?%\))?$/.test(raw)) {
            td.classList.add('num');
            numericCols[idx] = true;
          }
          if (/^\+\d[\d,\.]*\s*(%|亿|万|点|BP|bp)/.test(raw) || /\(\+\d+(\.\d+)?%\)/.test(raw) || raw.indexOf('净买') === 0 || raw === '进攻' || raw === '涨停') {
            td.classList.add('val-up');
          } else if (/^-\d[\d,\.]*\s*(%|亿|万|点|BP|bp)/.test(raw) || /\(-\d+(\.\d+)?%\)/.test(raw) || raw.indexOf('净卖') === 0 || raw === '撤退' || raw === '跌停') {
            td.classList.add('val-down');
          }
        });
      });
      var ths = tbl.querySelectorAll('thead th');
      ths.forEach(function (th, idx) {
        if (numericCols[idx]) th.classList.add('num');
      });
    });

    // 1B. Auto-link A-share 6-digit stock codes (including `<code>002979</code>`) & top Youzi names to /tools/
    var YOUZI_RE = /(章盟主|陈小群|作手新一|佛山系|方新侠|宁波桑田路|玉兰路|湖里大道|山东帮|思明南路|杭州帮|中山东路|欢乐海岸|曲江池|消闲派|炒股养家|赵老哥|小鳄鱼|上塘路|宁波敢死队|城管希|北京帮|呼家楼|孙哥)/g;
    var STOCK_EXACT_RE = /^(?:00|30|60|68|83|87|92)\d{4}$/;
    var STOCK_RE = /\b((?:00|30|60|68|83|87|92)\d{4})\b/g;

    prose.querySelectorAll('code').forEach(function (codeEl) {
      if (codeEl.closest('a, pre')) return;
      var txt = (codeEl.textContent || '').trim();
      if (!STOCK_EXACT_RE.test(txt)) return;
      var a = document.createElement('a');
      a.className = 'auto-tool-link mono';
      a.href = '/tools/?tab=fund&code=' + txt;
      a.title = '点击反查 ' + txt + ' 公募重仓基金';
      codeEl.parentNode.insertBefore(a, codeEl);
      a.appendChild(codeEl);
    });

    var linkTargets = prose.querySelectorAll('td, li, strong, h3, h4');
    linkTargets.forEach(function (el) {
      if (el.closest('a, code, pre')) return;
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      var textNodes = [];
      var n;
      while ((n = walker.nextNode())) {
        if (!n.parentElement || n.parentElement.closest('a, code, pre')) continue;
        if (STOCK_RE.test(n.nodeValue) || YOUZI_RE.test(n.nodeValue)) {
          textNodes.push(n);
        }
        STOCK_RE.lastIndex = 0;
        YOUZI_RE.lastIndex = 0;
      }
      textNodes.forEach(function (tn) {
        var raw = tn.nodeValue;
        var html = raw
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          .replace(STOCK_RE, '<a class="auto-tool-link mono" href="/tools/?tab=fund&code=$1" title="点击反查 $1 公募重仓基金">$1</a>')
          .replace(YOUZI_RE, function (m) {
            return '<a class="auto-tool-link" href="/tools/?tab=youzi&name=' + encodeURIComponent(m) + '" title="点击查看「' + m + '」近30日龙虎榜明细">' + m + '</a>';
          });
        if (html !== raw) {
          var span = document.createElement('span');
          span.innerHTML = html;
          tn.parentNode.replaceChild(span, tn);
        }
      });
    });

    // 2. Build clean sidebar TOC from H2 headings
    var h2s = Array.prototype.slice.call(prose.querySelectorAll('h2'));
    var tocList = document.getElementById('dynamic-toc');
    var tocCard = document.getElementById('toc-card');
    if (tocList && h2s.length >= 2) {
      tocList.innerHTML = '';
      h2s.forEach(function (h, i) {
        if (!h.id) h.id = 'sec-' + (i + 1);
        var a = document.createElement('a');
        a.href = '#' + h.id;
        a.className = 'toc-item' + (i === 0 ? ' active' : '');
        a.textContent = (h.textContent || '').trim();
        tocList.appendChild(a);
      });
      if (tocCard) tocCard.classList.remove('hidden');

      var tocLinks = Array.prototype.slice.call(tocList.querySelectorAll('.toc-item'));
      var onScroll = function () {
        var y = window.scrollY + 110;
        var activeIdx = 0;
        for (var j = 0; j < h2s.length; j++) {
          if (h2s[j].offsetTop <= y) activeIdx = j;
        }
        tocLinks.forEach(function (link, k) {
          link.classList.toggle('active', k === activeIdx);
        });
      };
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    // 3. Auto-insert Mid-Article AdSense Slot cleanly BEFORE the 2nd H2 on long reports (borderless native integration)
    if (h2s.length >= 2 && (prose.textContent || '').length >= 900) {
      var targetH2 = h2s[1];
      var adWrap = document.createElement('div');
      adWrap.className = 'ad-slot ad-slot-article';
      adWrap.setAttribute('aria-label', '广告推荐');
      adWrap.innerHTML =
        '<ins class="adsbygoogle" style="display:block;text-align:center;" data-ad-layout="in-article" data-ad-format="fluid" data-ad-client="' + AD_CLIENT + '" data-ad-slot="' + AD_SLOT + '"></ins>';
      targetH2.parentNode.insertBefore(adWrap, targetH2);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    }

    // 4. Deduplicate legacy top disclaimer blockquote if template already shows clean disclaimer bar
    var firstChild = prose.firstElementChild;
    if (firstChild && firstChild.tagName === 'BLOCKQUOTE' && /免责声明/.test(firstChild.textContent || '')) {
      firstChild.style.display = 'none';
    }

    // 5. Split A-share up/down KPI pair values like "57 / 6" into red up / green down
    document.querySelectorAll('.kpi-v').forEach(function (el) {
      var raw = (el.textContent || '').trim();
      var m = raw.match(/^(\d+)\s*\/\s*(\d+)$/);
      if (m) {
        el.classList.remove('up', 'down');
        el.innerHTML = '<span class="up">' + m[1] + '</span> <span style="color:var(--ink-muted);font-weight:500">/</span> <span class="down">' + m[2] + '</span>';
      }
    });
  }

  function initSearchFilter() {
    var input = document.getElementById('local-feed-search');
    if (!input) return;
    input.addEventListener('input', function () {
      var q = (input.value || '').trim().toLowerCase();
      var cards = document.querySelectorAll('#feed-list .post-card');
      cards.forEach(function (card) {
        var txt = (card.textContent || '').toLowerCase();
        card.classList.toggle('hidden', q.length > 0 && txt.indexOf(q) === -1);
      });
    });
  }

  function initViewCounters() {
    // 1. Single article page: POST /api/views/<slug> to increment & display real-time count
    var artEl = document.getElementById('article-view-count');
    if (artEl) {
      var slug = (artEl.getAttribute('data-view-slug') || '').trim();
      var txtEl = artEl.querySelector('.vc-text');
      if (slug) {
        fetch('/api/views/' + encodeURIComponent(slug), {
          method: 'POST',
          credentials: 'same-origin'
        })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            if (data && typeof data.views === 'number') {
              if (txtEl) txtEl.textContent = data.views.toLocaleString() + ' 次阅读';
            } else {
              artEl.classList.add('hidden');
            }
          })
          .catch(function () {
            artEl.classList.add('hidden');
          });
      }
    }

    // 1b. Homepage tools strip: read-only GET /api/views/invest-tools-uses-total
    var homeToolEl = document.getElementById('home-tools-usage');
    if (homeToolEl) {
      var toolSlug = (homeToolEl.getAttribute('data-view-slug') || '').trim();
      if (toolSlug) {
        fetch('/api/views/' + encodeURIComponent(toolSlug), {
          method: 'GET',
          credentials: 'same-origin'
        })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            if (data && typeof data.views === 'number' && data.views > 0) {
              homeToolEl.textContent = '已累计使用 ' + data.views.toLocaleString() + ' 次';
              homeToolEl.classList.remove('hidden');
            }
          })
          .catch(function () {});
      }
    }

    // 2. Homepage / category feed cards: read-only GET /api/views/<slug> (throttled queue)
    var cardEls = Array.prototype.slice.call(document.querySelectorAll('.card-views[data-view-slug]'));
    if (!cardEls.length) return;
    var idx = 0;
    var maxWorkers = 4;
    function worker() {
      if (idx >= cardEls.length) return;
      var el = cardEls[idx++];
      var slug = (el.getAttribute('data-view-slug') || '').trim();
      if (!slug) { worker(); return; }
      fetch('/api/views/' + encodeURIComponent(slug), {
        method: 'GET',
        credentials: 'same-origin'
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && typeof data.views === 'number') {
            el.textContent = data.views.toLocaleString() + ' 阅读';
            el.classList.remove('hidden');
          }
        })
        .catch(function () {})
        .finally(worker);
    }
    for (var w = 0; w < Math.min(maxWorkers, cardEls.length); w++) {
      worker();
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    updateThemeBtn(document.documentElement.getAttribute('data-theme') || 'light');
    var scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--font-scale')) || 1.0;
    var btn = document.getElementById('font-btn');
    if (btn) btn.textContent = 'Aa ' + Math.round(scale * 100) + '%';
    enhanceArticle();
    initSearchFilter();
    initViewCounters();
  });
})();
