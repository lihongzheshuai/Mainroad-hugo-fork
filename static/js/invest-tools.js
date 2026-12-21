/* invest.coderli.com/tools/ v4 — Full Untruncated + 7Q Chip Trend + Fund Overlap Checker + Institution LHB */
(function () {
  "use strict";

  const BASE = "/data/tools";
  const cache = {
    meta: null,
    index: null,
    shards: {},
    fundIndex: null,
    fundMetaMap: null,
    fholdShards: {},
    youzi: null,
    inst: null,
    thermo: null,
  };

  const state = {
    tab: "fund",
    stockRankMode: "top", // top | streak | add | cut
    rankQuery: "",
    rankInd: "",
    rankPage: 1,
    rankSize: 25,
    selectedCode: "",
    selectedFunds: [],
    selectedTrend: [],
    fdQuery: "",
    fdStatus: "all",
    fdPage: 1,
    fdSize: 25,
    selectedFundCode: "",
    selectedFundHolds: [],
    fholdQuery: "",
    fholdType: "",
    fholdPage: 1,
    fholdSize: 25,
    ovFunds: [],
    ovLastStocks: [],
    ovLastCodes: [],
    lhbMode: "youzi", // youzi | inst
    yzCat: "youzi", // youzi | quant | retail
    yzDays: 30,
    yzSignal: "all",
    yzSelected: "",
    yzQuery: "",
    yzShowAllCards: false,
    yzPage: 1,
    yzSize: 25,
    instDays: 30,
    instDir: "buy",
    instQuery: "",
    instPage: 1,
    instSize: 25,
    thList: "top_amt",
    thQuery: "",
    thPage: 1,
    thSize: 25,
    // Table column-header sorting states (key + dir: "desc" | "asc")
    sort: {
      rank: { key: "cnt", dir: "desc" },
      fd: { key: "ratio", dir: "desc" },
      fhold: { key: "sum10", dir: "desc" },
      fh: { key: "ratio", dir: "desc" },
      ov: { key: "hits", dir: "desc" },
      yz: { key: "td", dir: "desc" },
      inst: { key: "net", dir: "desc" },
      thtrend: { key: "d", dir: "desc" },
      thlist: { key: "amt", dir: "desc" },
    },
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function fmtSigned(v, suffix, digits) {
    if (v == null || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    const s = digits != null ? n.toFixed(digits) : String(n);
    return (n > 0 ? "+" : "") + s + (suffix || "");
  }

  function clsNum(v) {
    if (v == null || Number(v) === 0) return "flat";
    return Number(v) > 0 ? "up" : "down";
  }

  function fmtWan(v) {
    if (v == null || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    if (Math.abs(n) >= 10000) {
      return (n > 0 ? "+" : "") + (n / 10000).toFixed(2) + "亿";
    }
    return (n > 0 ? "+" : "") + n.toFixed(0) + "万";
  }

  function emStockUrl(code) {
    const c = String(code || "").trim();
    if (/^\d{5}$/.test(c)) return `https://quote.eastmoney.com/hk/${c}.html`;
    if (/^68[89]/.test(c)) return `https://quote.eastmoney.com/kcb/${c}.html`;
    if (/^6/.test(c)) return `https://quote.eastmoney.com/sh${c}.html`;
    if (/^[03]/.test(c)) return `https://quote.eastmoney.com/sz${c}.html`;
    return `https://quote.eastmoney.com/bj/${c}.html`;
  }

  function emFundUrl(code) {
    return `https://fund.eastmoney.com/${String(code || "").trim()}.html`;
  }

  function emStockBadge(code) {
    return `<a class="tools-em-link" href="${emStockUrl(code)}" target="_blank" rel="noopener noreferrer" title="在东方财富网查看 ${esc(code)} 行情">东财 ↗</a>`;
  }

  function emFundBadge(code) {
    return `<a class="tools-em-link" href="${emFundUrl(code)}" target="_blank" rel="noopener noreferrer" title="在东方财富网查看基金 ${esc(code)} 详情">东财 ↗</a>`;
  }

  async function fetchJson(file) {
    const res = await fetch(`${BASE}/${file}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function showToast(msg) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(showToast._tm);
    showToast._tm = setTimeout(() => t.classList.remove("show"), 2000);
  }

  /* ===================== SHARED TABLE SORTING HELPERS ===================== */
  function sortRows(rows, sortState, getters, tieBreaker) {
    if (!rows || !rows.length || !sortState || !sortState.key) return rows;
    const getter = getters[sortState.key];
    if (!getter) return rows;
    const mul = sortState.dir === "asc" ? 1 : -1;
    return rows.slice().sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      const aEmpty = va == null || va === "" || (typeof va === "number" && Number.isNaN(va));
      const bEmpty = vb == null || vb === "" || (typeof vb === "number" && Number.isNaN(vb));
      if (aEmpty && bEmpty) return tieBreaker ? tieBreaker(a, b) : 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;
      let cmp = 0;
      if (typeof va === "number" && typeof vb === "number") {
        cmp = va - vb;
      } else {
        const sa = String(va);
        const sb = String(vb);
        // Fast ASCII compare for ISO dates (YYYY-MM-DD) & codes; zh-CN localeCompare for text
        if (/^\d{4}-\d{2}-\d{2}/.test(sa) && /^\d{4}-\d{2}-\d{2}/.test(sb)) {
          cmp = sa < sb ? -1 : sa > sb ? 1 : 0;
        } else {
          cmp = sa.localeCompare(sb, "zh-CN");
        }
      }
      if (cmp !== 0) return cmp * mul;
      return tieBreaker ? tieBreaker(a, b) : 0;
    });
  }

  function syncSortHeaders(tblId, sortState) {
    document.querySelectorAll(`th[data-sort-tbl="${tblId}"]`).forEach((th) => {
      if (sortState && th.dataset.sortKey === sortState.key && sortState.dir) {
        th.dataset.sortDir = sortState.dir;
        th.setAttribute("aria-sort", sortState.dir === "asc" ? "ascending" : "descending");
      } else {
        delete th.dataset.sortDir;
        th.removeAttribute("aria-sort");
      }
    });
  }

  function bindSortTable(tblId, getSortObj, onAfterToggle, ascDefaultKeys) {
    const ascSet = new Set(ascDefaultKeys || []);
    document.querySelectorAll(`th[data-sort-tbl="${tblId}"][data-sort-key]`).forEach((th) => {
      th.addEventListener("click", () => {
        const st = getSortObj();
        const key = th.dataset.sortKey;
        if (st.key === key) {
          st.dir = st.dir === "desc" ? "asc" : "desc";
        } else {
          st.key = key;
          st.dir = ascSet.has(key) ? "asc" : "desc";
        }
        onAfterToggle(st);
      });
    });
  }

  const TAB_PATHS = {
    fund: "/tools/stock-holdings/",
    fhold: "/tools/fund-holdings/",
    overlap: "/tools/fund-overlap/",
    drift: "/tools/fund-drift/",
    lhbstock: "/tools/lhb-stock-xray/",
    youzi: "/tools/youzi-radar/",
    thermo: "/tools/market-thermometer/",
  };

  function updateUrl() {
    const u = new URL(window.location.href);
    const targetPath = TAB_PATHS[state.tab];
    if (targetPath) {
      u.pathname = targetPath;
      u.searchParams.delete("tab");
    } else {
      u.searchParams.set("tab", state.tab);
    }
    ["code", "fund", "mgr", "name", "funds", "mode", "q1", "q2"].forEach((k) => u.searchParams.delete(k));
    if (state.tab === "fund" && state.selectedCode) {
      u.searchParams.set("code", state.selectedCode);
    } else if (state.tab === "fhold" && state.selectedFundCode) {
      u.searchParams.set("fund", state.selectedFundCode);
    } else if (state.tab === "fhold" && state.fholdQuery) {
      u.searchParams.set("mgr", state.fholdQuery);
    } else if (state.tab === "overlap" && state.ovFunds.length) {
      u.searchParams.set("funds", state.ovFunds.join(","));
    } else if (state.tab === "youzi") {
      if (state.lhbMode === "inst") u.searchParams.set("mode", "inst");
      else if (state.yzSelected) u.searchParams.set("name", state.yzSelected);
    } else if (window.__investToolsXray) {
      window.__investToolsXray.fillUrl(u, state.tab);
    }
    window.history.replaceState(null, "", u.pathname + u.search);
  }

  function renderPager(elId, total, page, pageSize, onPage, onSize) {
    const box = $(elId);
    if (!box) return;
    if (total <= 0) {
      box.innerHTML = "";
      return;
    }
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const cur = Math.min(Math.max(1, page), totalPages);
    const start = (cur - 1) * pageSize + 1;
    const end = Math.min(total, cur * pageSize);

    let winStart = Math.max(1, cur - 2);
    let winEnd = Math.min(totalPages, winStart + 4);
    winStart = Math.max(1, winEnd - 4);
    const pageNums = [];
    for (let p = winStart; p <= winEnd; p++) pageNums.push(p);

    box.innerHTML = `
      <div class="tools-pager-info mono">
        第 <strong>${start}–${end}</strong> 条 / 共 <strong>${total}</strong> 条（${cur}/${totalPages} 页）
      </div>
      <div class="tools-pager-ctrl">
        <button type="button" class="tools-pg-btn" data-pg="1" ${cur <= 1 ? "disabled" : ""}>首页</button>
        <button type="button" class="tools-pg-btn" data-pg="${cur - 1}" ${cur <= 1 ? "disabled" : ""}>上一页</button>
        ${pageNums
          .map(
            (p) =>
              `<button type="button" class="tools-pg-btn mono${p === cur ? " active" : ""}" data-pg="${p}">${p}</button>`
          )
          .join("")}
        <button type="button" class="tools-pg-btn" data-pg="${cur + 1}" ${cur >= totalPages ? "disabled" : ""}>下一页</button>
        <button type="button" class="tools-pg-btn" data-pg="${totalPages}" ${cur >= totalPages ? "disabled" : ""}>末页</button>
        <label class="tools-pg-size mono">每页
          <select class="tools-pg-select" aria-label="每页显示条数">
            <option value="25" ${pageSize === 25 ? "selected" : ""}>25</option>
            <option value="50" ${pageSize === 50 ? "selected" : ""}>50</option>
            <option value="100" ${pageSize === 100 ? "selected" : ""}>100</option>
          </select>
        </label>
      </div>
    `;

    box.querySelectorAll(".tools-pg-btn[data-pg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextP = Number(btn.dataset.pg);
        if (nextP >= 1 && nextP <= totalPages && nextP !== cur) onPage(nextP);
      });
    });
    const sel = box.querySelector(".tools-pg-select");
    if (sel) sel.addEventListener("change", () => onSize(Number(sel.value)));
  }

  async function ensureFundDict() {
    if (cache.fundIndex && cache.fundMetaMap) return cache.fundIndex;
    const data = await fetchJson("fund_index.json");
    cache.fundIndex = data;
    const map = Object.create(null);
    const typeCounts = Object.create(null);
    for (const f of data.items) {
      map[f[0]] = [f[1], f[2], f[3]];
      if (f[2]) typeCounts[f[2]] = (typeCounts[f[2]] || 0) + 1;
    }
    cache.fundMetaMap = map;
    const sel = $("fhold-type-select");
    if (sel && sel.options.length <= 1) {
      Object.entries(typeCounts)
        .sort((a, b) => b[1] - a[1])
        .forEach(([t, c]) => {
          const opt = document.createElement("option");
          opt.value = t;
          opt.textContent = `${t} (${c})`;
          sel.appendChild(opt);
        });
    }
    return data;
  }

  async function loadFundHoldings(fcode) {
    const digit = fcode.slice(-1);
    if (!cache.fholdShards[digit]) {
      cache.fholdShards[digit] = await fetchJson(`fhold_${digit}.json`);
    }
    return cache.fholdShards[digit][fcode] || [];
  }

  const USAGE_KEYS = ["fund", "fhold", "overlap", "drift", "lhbstock", "youzi", "thermo"];
  const usageState = {
    visits: null,
    total: null,
    tools: { fund: 0, fhold: 0, overlap: 0, drift: 0, lhbstock: 0, youzi: 0, thermo: 0 },
    lastHitAt: Object.create(null),
  };

  async function apiViewCount(slug, method) {
    try {
      const res = await fetch(`/api/views/${encodeURIComponent(slug)}`, {
        method: method || "GET",
        credentials: "same-origin",
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data && typeof data.views === "number" ? data.views : null;
    } catch (e) {
      return null;
    }
  }

  function renderUsageStats() {
    const heroBox = $("tools-usage-hero");
    const heroTotal = $("tools-usage-total");
    const heroVisits = $("tools-usage-visits");
    const usTotal = $("us-total");
    const usVisits = $("us-visits");

    const sumTools = USAGE_KEYS.reduce((acc, k) => acc + (Number(usageState.tools[k]) || 0), 0);
    const totalNum = Math.max(Number(usageState.total) || 0, sumTools);
    const visitsNum = Number(usageState.visits) || 0;

    if (usageState.visits !== null || usageState.total !== null) {
      if (heroTotal) heroTotal.textContent = totalNum.toLocaleString();
      if (heroVisits) heroVisits.textContent = visitsNum.toLocaleString();
      if (heroBox) heroBox.hidden = false;
      if (usTotal) usTotal.textContent = `${totalNum.toLocaleString()} 次`;
      if (usVisits) usVisits.textContent = `${visitsNum.toLocaleString()} 次`;
    }

    const maxTool = Math.max(1, ...USAGE_KEYS.map((k) => Number(usageState.tools[k]) || 0));
    USAGE_KEYS.forEach((k) => {
      const val = Number(usageState.tools[k]) || 0;
      const numEl = $(`us-tool-${k}`);
      const barEl = $(`us-bar-${k}`);
      if (numEl) numEl.textContent = `${val.toLocaleString()} 次`;
      if (barEl) barEl.style.width = `${val > 0 ? Math.max(8, Math.round((val / maxTool) * 100)) : 0}%`;
      const rowBtn = document.querySelector(`.tools-usage-item[data-usage-tool="${k}"]`);
      if (rowBtn) rowBtn.classList.toggle("is-active", state.tab === k);
    });
  }

  async function initUsageStats() {
    const [visits, total, ...toolCounts] = await Promise.all([
      apiViewCount("invest-tools-visits", "POST"),
      apiViewCount("invest-tools-uses-total", "GET"),
      ...USAGE_KEYS.map((k) => apiViewCount(`invest-tools-use-${k}`, "GET")),
    ]);
    if (visits !== null) usageState.visits = visits;
    if (total !== null) usageState.total = total;
    USAGE_KEYS.forEach((k, idx) => {
      if (toolCounts[idx] !== null) usageState.tools[k] = toolCounts[idx];
    });
    renderUsageStats();
  }

  async function trackToolUse(toolKey) {
    if (!USAGE_KEYS.includes(toolKey)) return;
    const now = Date.now();
    if (now - (usageState.lastHitAt[toolKey] || 0) < 2500) return;
    usageState.lastHitAt[toolKey] = now;
    const [toolVal, totalVal] = await Promise.all([
      apiViewCount(`invest-tools-use-${toolKey}`, "POST"),
      apiViewCount("invest-tools-uses-total", "POST"),
    ]);
    if (toolVal !== null) usageState.tools[toolKey] = toolVal;
    if (totalVal !== null) usageState.total = totalVal;
    renderUsageStats();
  }

  async function switchTab(tab, opts) {
    state.tab = tab;
    document.querySelectorAll(".tools-tab").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll(".tools-panel").forEach((p) => {
      const on = p.id === `panel-${tab}`;
      p.classList.toggle("active", on);
      p.hidden = !on;
    });
    document.querySelectorAll(".tools-usage-item[data-usage-tool]").forEach((rowBtn) => {
      rowBtn.classList.toggle("is-active", rowBtn.dataset.usageTool === tab);
    });

    if (tab === "fund") await ensureFundIndex();
    else if (tab === "fhold") await ensureFundHoldIndex();
    else if (tab === "overlap") await ensureOverlapReady();
    else if ((tab === "drift" || tab === "lhbstock") && window.__investToolsXray) {
      await window.__investToolsXray.onTab(tab);
      if (!opts || !opts.skipTrack) trackToolUse(tab);
    } else if (tab === "youzi") {
      await renderLhbTab();
      if (!opts || !opts.skipTrack) trackToolUse("youzi");
    } else if (tab === "thermo") {
      await ensureThermo();
      if (!opts || !opts.skipTrack) trackToolUse("thermo");
    }
    if (!opts || !opts.skipUrl) updateUrl();
  }

  async function loadMeta() {
    try {
      const m = await fetchJson("meta.json");
      cache.meta = m;
      const periodShort = (m.fund_period || "").replace("股票投资明细", "");
      if ($("tools-meta-line")) $("tools-meta-line").textContent = `盘后 ${m.snap_date || m.lhb_latest || "—"} · 公募 ${periodShort || "最新"}`;
      if ($("st-stocks")) $("st-stocks").textContent = `${m.stock_count || 0} 只`;
      if ($("st-funds")) $("st-funds").textContent = `${m.fund_count || 0} 只`;
      if ($("st-youzi")) $("st-youzi").textContent = `${m.youzi_count || 0} 家`;
      if ($("st-inst")) $("st-inst").textContent = `${m.inst_stock_count || 0} 只`;
      if ($("st-lhb")) $("st-lhb").textContent = m.lhb_latest || m.snap_date || "—";
      if ($("tab-badge-fund")) $("tab-badge-fund").textContent = `${m.stock_count || 0}股`;
      if ($("tab-badge-fhold")) $("tab-badge-fhold").textContent = `${((m.fund_count || 0) / 10000).toFixed(1)}万只`;
      if ($("tab-badge-youzi")) $("tab-badge-youzi").textContent = `${m.youzi_count || 0}游资`;
      if ($("tab-badge-thermo")) $("tab-badge-thermo").textContent = (m.snap_date || "").slice(5) || "全A";
    } catch (e) {
      if ($("tools-meta-line")) $("tools-meta-line").textContent = "数据加载异常，请刷新重试";
    }
  }

  async function ensureFundIndex() {
    if (cache.index) return cache.index;
    const tbody = $("fund-rank-tbody");
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="tools-empty">正在加载全市场公募重仓索引...</td></tr>';
    const data = await fetchJson("stock_index.json");
    cache.index = data;

    const indCounts = Object.create(null);
    for (const r of data.items) {
      const ind = r[2] || "其他";
      indCounts[ind] = (indCounts[ind] || 0) + 1;
    }
    const sel = $("rank-ind-select");
    if (sel && sel.options.length <= 1) {
      Object.entries(indCounts)
        .sort((a, b) => b[1] - a[1])
        .forEach(([ind, c]) => {
          const opt = document.createElement("option");
          opt.value = ind;
          opt.textContent = `${ind} (${c})`;
          sel.appendChild(opt);
        });
    }

    renderHotChips(data.items.slice(0, 8));
    renderStockRanking();
    return data;
  }

  function renderHotChips(items) {
    const box = $("fund-hot-chips");
    if (!box) return;
    box.innerHTML = items
      .map(
        (r) =>
          `<button type="button" class="tools-chip" data-code="${esc(r[0])}">${esc(r[1])} <span class="mono">${esc(r[0])}</span></button>`
      )
      .join("");
    box.querySelectorAll(".tools-chip").forEach((btn) => {
      btn.addEventListener("click", () => selectStock(btn.dataset.code));
    });
  }

  function renderStockRanking() {
    const data = cache.index;
    if (!data) return;
    const mode = state.stockRankMode;
    const q = (state.rankQuery || "").trim().toLowerCase();
    const indFilter = state.rankInd || "";

    let items = data.items;
    if (indFilter) items = items.filter((r) => (r[2] || "其他") === indFilter);
    if (q) {
      items = items.filter(
        (r) => r[0].toLowerCase().includes(q) || r[1].toLowerCase().includes(q) || (r[2] || "").toLowerCase().includes(q)
      );
    }

    if (mode === "streak") {
      items = items.filter((r) => (r[8] || 0) >= 2);
    } else if (mode === "add") {
      items = items.filter((r) => r[4] > 0 && r[3] - r[4] > 0);
    } else if (mode === "cut") {
      items = items.filter((r) => r[4] > 0 && r[3] - r[4] < 0);
    }

    syncSortHeaders("rank", state.sort.rank);
    items = sortRows(
      items,
      state.sort.rank,
      {
        name: (r) => r[1] || r[0],
        ind: (r) => r[2] || "其他",
        cnt: (r) => Number(r[3] || 0),
        diff: (r) => (mode === "streak" && (r[8] || 0) >= 2 ? Number(r[9] || 0) : r[4] ? Number(r[3] - r[4]) : null),
        maxR: (r) => Number(r[5] || 0),
        chg: (r) => (r[7] != null ? Number(r[7]) : null),
      },
      (a, b) => (mode === "streak" ? (b[8] || 0) - (a[8] || 0) || (b[9] || 0) - (a[9] || 0) : 0) || b[3] - a[3]
    );

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / state.rankSize));
    if (state.rankPage > totalPages) state.rankPage = totalPages;
    const offset = (state.rankPage - 1) * state.rankSize;
    const slice = items.slice(offset, offset + state.rankSize);

    if ($("fund-rank-sub")) {
      $("fund-rank-sub").textContent =
        mode === "streak"
          ? `共 ${total} 只连续 ≥2 季公募加仓股 · 点击看 7 季度筹码趋势`
          : `匹配 ${total} 只股票 · 点击任意行查全部重仓基金与 7 季度趋势`;
    }

    const tbody = $("fund-rank-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="tools-empty">当前筛选条件下没有匹配的股票</td></tr>';
      renderPager("fund-rank-pager", 0, 1, state.rankSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((r, idx) => {
        const [code, name, ind, cnt, prevCnt, maxR, cp, chg, streak, streakAdd] = r;
        const diff = prevCnt ? cnt - prevCnt : null;
        const diffHtml =
          mode === "streak" && streak >= 2
            ? `<span class="up mono"><strong>+${streakAdd}</strong></span> <span class="muted" style="font-size:11px;">(${streak}季累计)</span>`
            : diff == null
            ? '<span class="flat">—</span>'
            : `<span class="${clsNum(diff)} mono"><strong>${fmtSigned(diff, "", 0)}</strong></span>`;
        const streakTag = streak >= 2 ? `<span class="tools-streak-pill">连增${streak}季</span>` : "";
        const priceHtml =
          cp != null
            ? `<span class="mono">${cp.toFixed(2)}</span> <span class="${clsNum(chg)} mono" style="margin-left:4px;">${fmtSigned(chg, "%", 2)}</span>`
            : '<span class="flat">—</span>';
        return `<tr data-code="${esc(code)}">
          <td class="mono muted">${offset + idx + 1}</td>
          <td><strong>${esc(name)}</strong> <span class="mono muted" style="font-size:12px;">${esc(code)}</span>${streakTag}${emStockBadge(code)}</td>
          <td><span class="tools-pill-sm">${esc(ind)}</span></td>
          <td class="num mono"><strong>${cnt}</strong></td>
          <td class="num">${diffHtml}</td>
          <td class="num mono">${Number(maxR || 0).toFixed(2)}%</td>
          <td class="num">${priceHtml}</td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("tr[data-code]").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        selectStock(tr.dataset.code);
      });
    });

    renderPager(
      "fund-rank-pager",
      total,
      state.rankPage,
      state.rankSize,
      (p) => {
        state.rankPage = p;
        renderStockRanking();
      },
      (sz) => {
        state.rankSize = sz;
        state.rankPage = 1;
        renderStockRanking();
      }
    );
  }

  function renderStockTrend(tr) {
    const box = $("fd-trend-box");
    const barsEl = $("fd-trend-bars");
    const noteEl = $("fd-trend-note");
    const quarters = (cache.index && cache.index.quarters) || [];
    if (!box || !barsEl || !tr || !tr.length || !quarters.length) {
      if (box) box.hidden = true;
      return;
    }
    const maxV = Math.max(...tr, 1);
    const latest = tr[tr.length - 1] || 0;
    if (noteEl) {
      noteEl.textContent = `${quarters[0]} → ${quarters[quarters.length - 1]}（峰值 ${maxV} 只 · 最新 ${latest} 只）`;
    }
    barsEl.innerHTML = tr
      .map((val, i) => {
        const pct = Math.max(4, Math.round((val / maxV) * 100));
        const prev = i > 0 ? tr[i - 1] : null;
        const delta = prev != null ? val - prev : null;
        const barCls =
          i === tr.length - 1 ? "is-cur" : delta != null && delta > 0 ? "is-up" : delta != null && delta < 0 ? "is-dn" : "";
        const dTxt = delta == null ? "" : delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : "±0";
        return `<div class="tools-tbar-col" title="${esc(quarters[i] || "")}: ${val} 只公募重仓${dTxt ? " (" + dTxt + ")" : ""}">
          <div class="tools-tbar-val mono">${val}</div>
          <div class="tools-tbar-track">
            <div class="tools-tbar-fill ${barCls}" style="height:${pct}%"></div>
          </div>
          <div class="tools-tbar-lbl mono">${esc(quarters[i] || "")}</div>
        </div>`;
      })
      .join("");
    box.hidden = false;
  }

  async function selectStock(code) {
    const idxData = await ensureFundIndex();
    const row = idxData.items.find((r) => r[0] === code);
    if (!row) {
      showToast(`未在最新公募重仓数据中找到 ${code}`);
      return;
    }
    state.selectedCode = code;
    state.fdQuery = "";
    state.fdStatus = "all";
    state.fdPage = 1;
    $("fund-search-input").value = `${row[1]} (${row[0]})`;
    $("fund-suggest-box").hidden = true;
    $("fund-rank-box").hidden = true;
    $("fund-detail-box").hidden = false;
    $("fund-clear-btn").hidden = false;
    $("fd-filter-fund").value = "";
    $("fd-status-filter").value = "all";
    updateUrl();
    trackToolUse("fund");

    const [sym, name, ind, cnt, prevCnt, maxR, cp, chg, streak, streakAdd] = row;
    $("fd-title").textContent = name;
    $("fd-code").textContent = sym;
    $("fd-ind").textContent = ind || "其他";
    if ($("fd-streak-badge")) {
      if (streak >= 2) {
        $("fd-streak-badge").textContent = `🔥 连续 ${streak} 季加仓 (+${streakAdd}只)`;
        $("fd-streak-badge").hidden = false;
      } else {
        $("fd-streak-badge").hidden = true;
      }
    }
    if ($("fd-em-link")) $("fd-em-link").href = emStockUrl(sym);
    $("fd-period").textContent = `数据期：${idxData.period || "最新季报"}${idxData.prev ? "（对比 " + idxData.prev.replace("股票投资明细", "") + "）" : ""} · 全量 ${cnt} 只重仓基金`;

    const diff = prevCnt ? cnt - prevCnt : null;
    $("fd-kpis").innerHTML = `
      <div class="tools-kpi"><div class="tools-kpi-k">重仓公募基金数</div><div class="tools-kpi-v mono">${cnt} 只</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">较上期增减</div><div class="tools-kpi-v mono ${clsNum(diff)}">${diff == null ? "—" : fmtSigned(diff, " 只", 0)}</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">最高单基持仓占比</div><div class="tools-kpi-v mono">${Number(maxR || 0).toFixed(2)}%</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">最新收盘 / 涨跌</div><div class="tools-kpi-v mono ${clsNum(chg)}">${cp != null ? cp.toFixed(2) + " (" + fmtSigned(chg, "%", 2) + ")" : "—"}</div></div>
    `;

    $("fd-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在从 CDN 加载全量重仓基金与 7 季度趋势...</td></tr>';

    const digit = sym.slice(-1);
    const [shard] = await Promise.all([
      cache.shards[digit] ? Promise.resolve(cache.shards[digit]) : fetchJson(`funds_${digit}.json`).then((d) => (cache.shards[digit] = d)),
      ensureFundDict(),
    ]);
    const detail = shard[sym];
    state.selectedFunds = (detail && detail.f) || [];
    state.selectedTrend = (detail && detail.tr) || [];
    renderStockTrend(state.selectedTrend);
    renderStockFunds();
  }

  function renderStockFunds() {
    const rawFunds = state.selectedFunds || [];
    const fmap = cache.fundMetaMap || {};
    const q = (state.fdQuery || "").trim().toLowerCase();
    const st = state.fdStatus || "all";

    const filtered = [];
    for (let i = 0; i < rawFunds.length; i++) {
      const f = rawFunds[i];
      const fc = f[0];
      const meta = fmap[fc];
      const fn = meta ? meta[0] : f.length >= 6 ? f[1] : fc;
      const ftype = meta ? meta[1] : f.length >= 6 ? f[4] : "";
      const mgr = meta ? meta[2] : f.length >= 6 ? f[5] : "";
      const ratio = f.length >= 6 ? f[2] : f[1];
      const prevR = f.length >= 6 ? f[3] : f[2];

      if (st !== "all") {
        if (st === "new" && prevR != null) continue;
        if (st !== "new" && prevR == null) continue;
        if (prevR != null) {
          const d = Number(ratio) - Number(prevR);
          if (st === "add" && d < 0.005) continue;
          if (st === "cut" && d > -0.005) continue;
          if (st === "flat" && Math.abs(d) >= 0.005) continue;
        }
      }
      if (q && !`${fc} ${fn} ${ftype} ${mgr}`.toLowerCase().includes(q)) continue;
      const diffVal = prevR != null ? Number(ratio) - Number(prevR) : Number(ratio || 0);
      filtered.push({ origRank: i + 1, fc, fn, ftype, mgr, ratio: Number(ratio || 0), prevR, diffVal });
    }

    syncSortHeaders("fd", state.sort.fd);
    const sorted = sortRows(
      filtered,
      state.sort.fd,
      {
        fn: (x) => x.fn || x.fc,
        ftype: (x) => x.ftype || "",
        mgr: (x) => x.mgr || "",
        ratio: (x) => x.ratio,
        diff: (x) => x.diffVal,
      },
      (a, b) => b.ratio - a.ratio
    );

    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / state.fdSize));
    if (state.fdPage > totalPages) state.fdPage = totalPages;
    const offset = (state.fdPage - 1) * state.fdSize;
    const slice = sorted.slice(offset, offset + state.fdSize);

    if ($("fd-table-hint")) {
      $("fd-table-hint").textContent =
        total === rawFunds.length ? `全量共 ${rawFunds.length} 只重仓基金（无截断）` : `筛选命中 ${total} 只 / 全量共 ${rawFunds.length} 只`;
    }

    const tbody = $("fd-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="tools-empty">全量持仓中没有匹配的基金记录</td></tr>';
      renderPager("fd-pager", 0, 1, state.fdSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((item) => {
        const { origRank, fc, fn, ftype, mgr, ratio, prevR } = item;
        let chgHtml = '<span class="tools-badge-new">新进</span>';
        if (prevR != null) {
          const d = Number(ratio) - Number(prevR);
          chgHtml =
            Math.abs(d) < 0.005
              ? '<span class="flat mono">持平</span>'
              : `<span class="${clsNum(d)} mono">${fmtSigned(d, "%", 2)}</span>`;
        }
        const mgrHtml = mgr
          ? `<button type="button" class="tools-inline-link" style="font-size:13px;font-weight:500;" data-jump-mgr="${esc(mgr)}">${esc(mgr)}</button>`
          : '<span class="muted">—</span>';
        return `<tr>
          <td class="mono muted">${origRank}</td>
          <td><button type="button" class="tools-inline-link" data-jump-fcode="${esc(fc)}">${esc(fn || fc)}</button> <span class="mono muted" style="font-size:12px;">${esc(fc)}</span>${emFundBadge(fc)}</td>
          <td><span class="tools-pill-sm">${esc(ftype || "—")}</span></td>
          <td>${mgrHtml}</td>
          <td class="num mono"><strong>${Number(ratio || 0).toFixed(2)}%</strong></td>
          <td class="num">${chgHtml}</td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-jump-fcode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fhold", { skipUrl: true });
        await selectFund(btn.dataset.jumpFcode);
      });
    });
    tbody.querySelectorAll("[data-jump-mgr]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.selectedFundCode = "";
        state.fholdQuery = btn.dataset.jumpMgr;
        state.fholdPage = 1;
        $("fhold-search-input").value = btn.dataset.jumpMgr;
        await switchTab("fhold");
        renderFundHoldList();
      });
    });

    renderPager(
      "fd-pager",
      total,
      state.fdPage,
      state.fdSize,
      (p) => {
        state.fdPage = p;
        renderStockFunds();
      },
      (sz) => {
        state.fdSize = sz;
        state.fdPage = 1;
        renderStockFunds();
      }
    );
  }

  function clearSelectedStock() {
    state.selectedCode = "";
    state.selectedFunds = [];
    state.selectedTrend = [];
    $("fund-search-input").value = "";
    $("fund-detail-box").hidden = true;
    $("fund-rank-box").hidden = false;
    $("fund-clear-btn").hidden = true;
    updateUrl();
  }

  async function ensureFundHoldIndex() {
    if (!cache.fundIndex) {
      $("fhold-list-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在加载全市场 13,000+ 只公募基金与基金经理索引...</td></tr>';
    }
    await ensureFundDict();
    if (!state.selectedFundCode) renderFundHoldList();
    return cache.fundIndex;
  }

  function renderFundHoldList() {
    const data = cache.fundIndex;
    if (!data) return;
    $("fhold-detail-box").hidden = true;
    $("fhold-list-box").hidden = false;
    $("fhold-clear-btn").hidden = !state.fholdQuery && !state.fholdType;

    const q = (state.fholdQuery || "").trim().toLowerCase();
    const tFilter = state.fholdType || "";
    const matched = data.items.filter((f) => {
      if (tFilter && f[2] !== tFilter) return false;
      if (
        q &&
        !(
          f[0].toLowerCase().includes(q) ||
          f[1].toLowerCase().includes(q) ||
          (f[3] && f[3].toLowerCase().includes(q)) ||
          (f[5] && f[5].toLowerCase().includes(q))
        )
      ) {
        return false;
      }
      return true;
    });

    syncSortHeaders("fhold", state.sort.fhold);
    const sorted = sortRows(
      matched,
      state.sort.fhold,
      {
        fn: (f) => f[1] || f[0],
        ftype: (f) => f[2] || "",
        mgr: (f) => f[3] || "",
        top1: (f) => f[5] || "",
        sum10: (f) => Number(f[6] || 0),
      },
      (a, b) => Number(b[6] || 0) - Number(a[6] || 0)
    );

    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / state.fholdSize));
    if (state.fholdPage > totalPages) state.fholdPage = totalPages;
    const offset = (state.fholdPage - 1) * state.fholdSize;
    const slice = sorted.slice(offset, offset + state.fholdSize);

    $("fhold-list-title").textContent = q
      ? `匹配「${state.fholdQuery}」的公募基金（共 ${total} 只）`
      : `全市场公募基金与基金经理持仓检索（共 ${total} 只）`;
    $("fhold-list-hint").textContent = `${data.period || ""} · 点击任意基金查看最新前十大重仓股`;

    const tbody = $("fhold-list-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="tools-empty">未找到匹配的基金或基金经理</td></tr>';
      renderPager("fhold-pager", 0, 1, state.fholdSize, () => {}, () => {});
      return;
    }
    tbody.innerHTML = slice
      .map((f, idx) => {
        const [fc, fn, ftype, mgr, , top1, sum10] = f;
        return `<tr data-fcode="${esc(fc)}">
          <td class="mono muted">${offset + idx + 1}</td>
          <td><strong>${esc(fn)}</strong> <span class="mono muted" style="font-size:12px;">${esc(fc)}</span>${emFundBadge(fc)}</td>
          <td><span class="tools-pill-sm">${esc(ftype || "—")}</span></td>
          <td>${esc(mgr || "—")}</td>
          <td><span class="tools-pill-sm">${esc(top1 || "—")}</span></td>
          <td class="num mono"><strong>${Number(sum10 || 0).toFixed(1)}%</strong></td>
        </tr>`;
      })
      .join("");
    tbody.querySelectorAll("tr[data-fcode]").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        selectFund(tr.dataset.fcode);
      });
    });

    renderPager(
      "fhold-pager",
      total,
      state.fholdPage,
      state.fholdSize,
      (p) => {
        state.fholdPage = p;
        renderFundHoldList();
      },
      (sz) => {
        state.fholdSize = sz;
        state.fholdPage = 1;
        renderFundHoldList();
      }
    );
  }

  async function selectFund(fcode) {
    const data = await ensureFundHoldIndex();
    const row = data.items.find((f) => f[0] === fcode);
    if (!row) {
      showToast(`未找到基金 ${fcode}`);
      return;
    }
    state.selectedFundCode = fcode;
    $("fhold-search-input").value = `${row[1]} (${row[0]})`;
    $("fhold-list-box").hidden = true;
    $("fhold-detail-box").hidden = false;
    $("fhold-clear-btn").hidden = false;
    updateUrl();
    trackToolUse("fhold");

    const [fc, fn, ftype, mgr, cnt, , sum10] = row;
    $("fh-title").textContent = fn;
    $("fh-code").textContent = fc;
    $("fh-type").textContent = ftype || "公募基金";
    if ($("fh-em-link")) $("fh-em-link").href = emFundUrl(fc);
    $("fh-meta").textContent = `基金经理：${mgr || "未披露"} · ${data.period || "最新季报"} · 前十重仓合计占比 ${Number(sum10 || 0).toFixed(1)}%`;
    $("fh-hold-hint").textContent = `共披露 ${cnt} 只重仓股（展示前 10 大）`;
    $("fh-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在从 CDN 拉取前十大重仓股...</td></tr>';

    const holds = await loadFundHoldings(fc);
    state.selectedFundHolds = holds || [];
    renderSelectedFundHolds();
  }

  function renderSelectedFundHolds() {
    const holds = state.selectedFundHolds || [];
    if (!holds.length) {
      $("fh-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">暂无重仓股明细</td></tr>';
      return;
    }
    syncSortHeaders("fh", state.sort.fh);
    const sorted = sortRows(
      holds,
      state.sort.fh,
      {
        name: (h) => h[1] || h[0],
        ind: (h) => h[2] || "其他",
        ratio: (h) => Number(h[3] || 0),
        diff: (h) => (h[4] != null ? Number(h[3]) - Number(h[4]) : Number(h[3] || 0)),
      },
      (a, b) => Number(b[3] || 0) - Number(a[3] || 0)
    );
    $("fh-tbody").innerHTML = sorted
      .map((h, i) => {
        const [sym, sname, ind, ratio, prevR] = h;
        let chgHtml = '<span class="tools-badge-new">新进</span>';
        if (prevR != null) {
          const d = Number(ratio) - Number(prevR);
          chgHtml =
            Math.abs(d) < 0.005
              ? '<span class="flat mono">持平</span>'
              : `<span class="${clsNum(d)} mono">${fmtSigned(d, "%", 2)}</span>`;
        }
        return `<tr>
          <td class="mono muted">${i + 1}</td>
          <td><strong>${esc(sname)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span>${emStockBadge(sym)}</td>
          <td><span class="tools-pill-sm">${esc(ind || "其他")}</span></td>
          <td class="num mono"><strong>${Number(ratio || 0).toFixed(2)}%</strong></td>
          <td class="num">${chgHtml}</td>
          <td><button type="button" class="tools-mini-btn" data-jump-stock="${esc(sym)}">查谁同持 →</button></td>
        </tr>`;
      })
      .join("");

    $("fh-tbody").querySelectorAll("[data-jump-stock]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.jumpStock);
      });
    });
  }

  /* ===================== TAB 3: FUND OVERLAP / CRASH CHECKER ===================== */
  async function ensureOverlapReady() {
    await ensureFundDict();
    renderOverlapSelected();
    if (state.ovFunds.length >= 2) await computeOverlap();
  }

  function addOverlapFund(fcode) {
    if (state.ovFunds.includes(fcode)) {
      showToast("该基金已在对比列表中");
      return;
    }
    if (state.ovFunds.length >= 6) {
      showToast("最多支持同时对比 6 只基金");
      return;
    }
    state.ovFunds.push(fcode);
    $("ov-search-input").value = "";
    $("ov-suggest-box").hidden = true;
    renderOverlapSelected();
    updateUrl();
    if (state.ovFunds.length >= 2) computeOverlap();
  }

  function removeOverlapFund(fcode) {
    state.ovFunds = state.ovFunds.filter((c) => c !== fcode);
    renderOverlapSelected();
    updateUrl();
    if (state.ovFunds.length >= 2) {
      computeOverlap();
    } else {
      $("ov-result-box").hidden = true;
      $("ov-copy-link").hidden = true;
    }
  }

  function renderOverlapSelected() {
    const box = $("ov-selected-box");
    const fmap = cache.fundMetaMap || {};
    $("ov-clear-btn").hidden = state.ovFunds.length === 0;
    if (!state.ovFunds.length) {
      box.innerHTML = '<div class="ov-placeholder">请从上方搜索添加 <strong>2–6 只</strong> 公募基金，或点击「一键体验典型组合」立即检测持仓重合度。</div>';
      $("ov-result-box").hidden = true;
      $("ov-copy-link").hidden = true;
      return;
    }
    box.innerHTML =
      state.ovFunds
        .map((fc, i) => {
          const meta = fmap[fc] || [fc, "", ""];
          return `<div class="ov-pill">
            <span class="mono ov-idx">F${i + 1}</span>
            <span><strong>${esc(meta[0])}</strong> <span class="mono muted">${esc(fc)}</span></span>
            ${emFundBadge(fc)}
            <button type="button" class="ov-rm" data-ov-rm="${esc(fc)}" title="移除">×</button>
          </div>`;
        })
        .join("") +
      (state.ovFunds.length === 1 ? '<div class="ov-need-more">再添加至少 1 只基金即可开始检测重合度 →</div>' : "");
    box.querySelectorAll("[data-ov-rm]").forEach((b) => {
      b.addEventListener("click", () => removeOverlapFund(b.dataset.ovRm));
    });
  }

  async function pickOverlapPreset(kind) {
    const data = await ensureFundDict();
    let kw = [];
    if (kind === "consumer") kw = ["白酒", "消费"];
    else if (kind === "tech") kw = ["半导体", "芯片", "人工智能"];
    else kw = ["红利"];

    const picked = [];
    const seenNamePrefix = new Set();
    for (const f of data.items) {
      const [fc, fn, , , cnt] = f;
      if (cnt < 8) continue;
      if (!kw.some((k) => fn.includes(k))) continue;
      const base = fn.replace(/[AC]$/i, "").slice(0, 8);
      if (seenNamePrefix.has(base)) continue;
      seenNamePrefix.add(base);
      picked.push(fc);
      if (picked.length >= 4) break;
    }
    if (picked.length < 2) {
      showToast("未匹配到足够的示例基金");
      return;
    }
    state.ovFunds = picked;
    renderOverlapSelected();
    updateUrl();
    await computeOverlap();
  }

  async function computeOverlap() {
    const codes = state.ovFunds;
    if (codes.length < 2) return;
    const fmap = cache.fundMetaMap || {};
    $("ov-result-box").hidden = false;
    $("ov-copy-link").hidden = false;
    trackToolUse("overlap");

    const holdingsArr = await Promise.all(codes.map((fc) => loadFundHoldings(fc)));
    const fundMaps = holdingsArr.map((holds) => {
      const m = Object.create(null);
      for (const h of holds) {
        m[h[0]] = { sym: h[0], name: h[1], ind: h[2] || "其他", ratio: Number(h[3] || 0) };
      }
      return m;
    });

    let maxPairPct = 0;
    let maxPairLabel = "—";
    const pairStats = codes.map(() => []);
    for (let i = 0; i < codes.length; i++) {
      for (let j = 0; j < codes.length; j++) {
        if (i === j) {
          pairStats[i][j] = { self: true };
          continue;
        }
        const mA = fundMaps[i];
        const mB = fundMaps[j];
        let commonCnt = 0;
        let overlapW = 0;
        let sumA = 0;
        let sumB = 0;
        for (const s in mA) sumA += mA[s].ratio;
        for (const s in mB) sumB += mB[s].ratio;
        for (const s in mA) {
          if (mB[s]) {
            commonCnt++;
            overlapW += Math.min(mA[s].ratio, mB[s].ratio);
          }
        }
        const denom = Math.max(Math.min(sumA, sumB), 1);
        const pct = Math.min(100, Math.round((overlapW / denom) * 100));
        pairStats[i][j] = { commonCnt, overlapW: Number(overlapW.toFixed(1)), pct };
        if (i < j && pct >= maxPairPct) {
          maxPairPct = pct;
          maxPairLabel = `F${i + 1} × F${j + 1}`;
        }
      }
    }

    const aggMap = Object.create(null);
    for (let i = 0; i < codes.length; i++) {
      const m = fundMaps[i];
      for (const sym in m) {
        if (!aggMap[sym]) {
          aggMap[sym] = { sym, name: m[sym].name, ind: m[sym].ind, hits: [], totalRatio: 0 };
        }
        aggMap[sym].hits.push({ idx: i + 1, fc: codes[i], fn: (fmap[codes[i]] || [codes[i]])[0], ratio: m[sym].ratio });
        aggMap[sym].totalRatio += m[sym].ratio;
      }
    }
    const allStocks = Object.values(aggMap).sort(
      (a, b) => b.hits.length - a.hits.length || b.totalRatio - a.totalRatio
    );
    state.ovLastStocks = allStocks;
    state.ovLastCodes = codes.slice();
    const crashedStocks = allStocks.filter((s) => s.hits.length >= 2);
    const top10Penetrated = allStocks
      .slice()
      .sort((a, b) => b.totalRatio - a.totalRatio)
      .slice(0, 10)
      .reduce((acc, s) => acc + s.totalRatio / codes.length, 0);

    const verdict =
      maxPairPct >= 60
        ? { txt: "高度撞车（同质明显）", cls: "up" }
        : maxPairPct >= 30
        ? { txt: "中度重叠（留意集中）", cls: "ov-warn" }
        : { txt: "分散良好（互补性强）", cls: "down" };

    $("ov-kpis").innerHTML = `
      <div class="tools-kpi"><div class="tools-kpi-k">最高两两重仓重合度</div><div class="tools-kpi-v mono ${verdict.cls}">${maxPairPct}% <span style="font-size:12px;font-weight:500;">(${maxPairLabel})</span></div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">组合健康诊断</div><div class="tools-kpi-v ${verdict.cls}" style="font-size:14.5px;">${verdict.txt}</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">被多只基金撞车股票</div><div class="tools-kpi-v mono">${crashedStocks.length} 只 <span class="muted" style="font-size:12px;">/ 共 ${allStocks.length} 只</span></div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">等权穿透前十集中度</div><div class="tools-kpi-v mono">${top10Penetrated.toFixed(1)}%</div></div>
    `;

    const shortName = (fc, idx) => {
      const n = (fmap[fc] || [fc])[0];
      return `F${idx + 1} ${n.length > 10 ? n.slice(0, 10) + "…" : n}`;
    };
    const mHead = `<thead><tr><th>基金对比</th>${codes
      .map((fc, i) => `<th class="num" title="${esc((fmap[fc] || [fc])[0])} (${esc(fc)})"><span class="ov-idx mono">F${i + 1}</span></th>`)
      .join("")}</tr></thead>`;
    const mBody = `<tbody>${codes
      .map((fc, i) => {
        const tds = codes
          .map((_, j) => {
            const st = pairStats[i][j];
            if (st.self) return '<td class="num mono muted">—</td>';
            const lvl = st.pct >= 60 ? "ov-hi" : st.pct >= 30 ? "ov-mid" : "ov-lo";
            return `<td class="num"><span class="ov-cell ${lvl} mono">${st.commonCnt}股 · ${st.pct}%</span></td>`;
          })
          .join("");
        return `<tr><td><strong>${esc(shortName(fc, i))}</strong> <span class="mono muted" style="font-size:11.5px;">${esc(fc)}</span></td>${tds}</tr>`;
      })
      .join("")}</tbody>`;
    $("ov-matrix-table").innerHTML = mHead + mBody;

    $("ov-stock-hint").textContent = `共穿透 ${allStocks.length} 只前十大重仓股（其中 ${crashedStocks.length} 只被 ≥2 只基金同时持有）`;
    renderOverlapStocks();
  }

  function renderOverlapStocks() {
    const allStocks = state.ovLastStocks || [];
    const codes = state.ovLastCodes || [];
    if (!allStocks.length || !codes.length) return;
    syncSortHeaders("ov", state.sort.ov);
    const sorted = sortRows(
      allStocks,
      state.sort.ov,
      {
        name: (s) => s.name || s.sym,
        hits: (s) => s.hits.length,
        avgRatio: (s) => s.totalRatio / codes.length,
      },
      (a, b) => b.hits.length - a.hits.length || b.totalRatio - a.totalRatio
    );
    $("ov-stocks-tbody").innerHTML = sorted
      .slice(0, 30)
      .map((s, idx) => {
        const avgRatio = s.totalRatio / codes.length;
        const crashTag =
          s.hits.length >= 2
            ? `<span class="ov-crash-badge">撞车 ${s.hits.length}/${codes.length}</span>`
            : `<span class="muted mono">1/${codes.length}</span>`;
        const hitList = s.hits
          .map((h) => `<span class="tools-pill-sm mono" title="${esc(h.fn)}">F${h.idx}: ${h.ratio.toFixed(1)}%</span>`)
          .join(" ");
        return `<tr>
          <td class="mono muted">${idx + 1}</td>
          <td><strong>${esc(s.name)}</strong> <span class="mono muted" style="font-size:12px;">${esc(s.sym)}</span>${emStockBadge(s.sym)} <span class="tools-pill-sm">${esc(s.ind)}</span></td>
          <td class="num">${crashTag}</td>
          <td class="num mono"><strong>${avgRatio.toFixed(2)}%</strong></td>
          <td>${hitList}</td>
          <td><button type="button" class="tools-mini-btn" data-ov-jump="${esc(s.sym)}">查全量公募</button></td>
        </tr>`;
      })
      .join("");
    $("ov-stocks-tbody").querySelectorAll("[data-ov-jump]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.ovJump);
      });
    });
  }

  /* ===================== TAB 4: YOUZI + INSTITUTION LHB ===================== */
  async function renderLhbTab() {
    const isInst = state.lhbMode === "inst";
    $("lhb-youzi-wrap").hidden = isInst;
    $("lhb-inst-wrap").hidden = !isInst;
    document.querySelectorAll("[data-lhb-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.lhbMode === state.lhbMode);
    });
    if (isInst) await ensureInst();
    else await ensureYouzi();
  }

  async function ensureYouzi() {
    if (!cache.youzi) {
      $("yz-tbody").innerHTML = '<tr><td colspan="7" class="tools-empty">正在加载近 30 日游资龙虎榜数据...</td></tr>';
      cache.youzi = await fetchJson("youzi_radar.json");
    }
    renderYouzi();
  }

  function renderYouzi() {
    const data = cache.youzi;
    if (!data) return;
    const days = state.yzDays;
    const validDates = new Set((data.dates || []).slice(0, days));
    const hKey = days === 5 ? "h5" : days === 15 ? "h15" : "h30";
    const vKey = days === 5 ? "v5" : days === 15 ? "v15" : "v30";

    const cat = state.yzCat || "youzi";
    const catLabel = cat === "quant" ? "量化/外资通道" : cat === "retail" ? "拉萨散户天团" : "知名游资";
    const activeYz = (data.youzi || [])
      .filter((y) => (y.cat || "youzi") === cat && y[hKey] > 0)
      .sort((a, b) => b[hKey] - a[hKey] || Math.abs(b[vKey]) - Math.abs(a[vKey]));

    if ($("yz-cards-title")) {
      $("yz-cards-title").textContent = cat === "quant"
        ? "量化 / 外资 / 总部通道活跃排行（独立口径）"
        : cat === "retail"
          ? "东方财富拉萨 / 西藏散户集中营（独立口径）"
          : "顶级游资席位活跃排行（已隔离量化与散户席位）";
    }
    const toggleBtn = $("yz-toggle-all");
    if (toggleBtn) {
      toggleBtn.hidden = activeYz.length <= 15;
      toggleBtn.textContent = state.yzShowAllCards ? "收起席位卡片" : `展开全部 ${activeYz.length} 家${catLabel}`;
    }

    const cardsBox = $("yz-cards");
    const visibleCards = state.yzShowAllCards ? activeYz : activeYz.slice(0, 15);
    cardsBox.innerHTML = visibleCards
      .map((y) => {
        const isSel = state.yzSelected === y.n;
        const indTxt = (y.ind || []).slice(0, 2).join(" / ");
        const tierShort = y.tier ? y.tier.replace(/\(.*?\)/g, "").trim() : "";
        return `<button type="button" class="tools-yz-card${isSel ? " active" : ""}" data-yz="${esc(y.n)}" title="${esc(y.style || "")}">
          <div class="tools-yz-head">
            <strong>${esc(y.n)}</strong>
            <span class="mono muted">${y[hKey]}次</span>
          </div>
          <div class="tools-yz-net mono ${clsNum(y[vKey])}">${fmtWan(y[vKey])}</div>
          <div class="tools-yz-ind">${esc(tierShort ? tierShort + " · " : "")}${esc(indTxt || "多行业")}</div>
        </button>`;
      })
      .join("");

    const styleBanner = $("yz-style-banner");
    if (styleBanner) {
      const selObj = state.yzSelected ? (data.youzi || []).find((y) => y.n === state.yzSelected) : null;
      if (selObj && (selObj.style || selObj.tier)) {
        styleBanner.innerHTML = `<strong>${esc(selObj.n)}</strong>${selObj.tier ? ` · <span class="mono">${esc(selObj.tier)}</span>` : ""}：${esc(selObj.style || "")}`;
        styleBanner.hidden = false;
      } else if (cat === "quant") {
        styleBanner.innerHTML = "<strong>🤖 量化/外资通道独立口径</strong>：涵盖国泰海通总部、高盛/瑞银/摩根大通、中信/中金/华鑫及开源西安程序化打板通道，不混入游资统计。";
        styleBanner.hidden = false;
      } else if (cat === "retail") {
        styleBanner.innerHTML = "<strong>🐑 拉萨散户天团独立口径</strong>：聚合东方财富拉萨/山南/昌都全部线上散户席位；若高位大额净买且该股总净额为负，常提示筹码向散户派发。";
        styleBanner.hidden = false;
      } else {
        styleBanner.hidden = true;
      }
    }

    cardsBox.querySelectorAll(".tools-yz-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzSelected = state.yzSelected === btn.dataset.yz ? "" : btn.dataset.yz;
        state.yzPage = 1;
        renderYouzi();
        updateUrl();
      });
    });

    const q = (state.yzQuery || "").trim().toLowerCase();
    const sig = state.yzSignal;
    let recs = (data.records || []).filter((r) => {
      if (!validDates.has(r[0])) return false;
      const rCat = r[10] || "youzi";
      if (!state.yzSelected && rCat !== cat) return false;
      if (state.yzSelected && r[4] !== state.yzSelected) return false;
      const yzNet = Number(r[6] || 0);
      const instNet = r[9];
      if (sig === "resonance" && !(instNet != null && yzNet > 0 && Number(instNet) > 0)) return false;
      if (sig === "divergence" && !(instNet != null && yzNet * Number(instNet) < 0)) return false;
      if (q && !`${r[1]} ${r[2]} ${r[3]} ${r[4]} ${r[5]} ${r[8]}`.toLowerCase().includes(q)) return false;
      return true;
    });

    syncSortHeaders("yz", state.sort.yz);
    recs = sortRows(
      recs,
      state.sort.yz,
      {
        td: (r) => r[0] || "",
        sname: (r) => r[2] || r[1],
        yzName: (r) => r[4] || "",
        yzNet: (r) => Number(r[6] || 0),
        stNet: (r) => Number(r[7] || 0),
        instNet: (r) => (r[9] != null ? Number(r[9]) : null),
      },
      (a, b) => (b[0] > a[0] ? 1 : b[0] < a[0] ? -1 : Math.abs(b[6] || 0) - Math.abs(a[6] || 0))
    );

    const total = recs.length;
    const totalPages = Math.max(1, Math.ceil(total / state.yzSize));
    if (state.yzPage > totalPages) state.yzPage = totalPages;
    const offset = (state.yzPage - 1) * state.yzSize;
    const slice = recs.slice(offset, offset + state.yzSize);

    $("yz-reset-btn").hidden = !state.yzSelected && !q && sig === "all";
    const sigTxt = sig === "resonance" ? " · 🔥机构+席位共振净买" : sig === "divergence" ? " · ⚡机构vs席位分歧" : "";
    $("yz-records-title").textContent = state.yzSelected
      ? `「${state.yzSelected}」近 ${days} 交易日龙虎榜明细${sigTxt}`
      : `${catLabel}近 ${days} 交易日上榜明细${sigTxt}`;
    $("yz-records-count").textContent = `全量匹配 ${total} 条（无截断）`;

    const tbody = $("yz-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="tools-empty">当前筛选条件下暂无上榜记录</td></tr>';
      renderPager("yz-pager", 0, 1, state.yzSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((r) => {
        const [td, sym, sname, ind, yzName, seat, yzNet, stNet, reason, instNet] = r;
        const shortSeat = (seat || "").replace(/证券股份有限公司|有限责任公司/g, "");
        let instCell = '<span class="muted mono">—</span>';
        if (instNet != null) {
          const isRes = Number(yzNet) > 0 && Number(instNet) > 0;
          const isDiv = Number(yzNet) * Number(instNet) < 0;
          const tag = isRes ? '<span class="tools-sig-res">共振</span> ' : isDiv ? '<span class="tools-sig-div">分歧</span> ' : "";
          instCell = `${tag}<span class="mono ${clsNum(instNet)}">${fmtWan(instNet)}</span>`;
        }
        return `<tr>
          <td class="mono muted" style="white-space:nowrap;">${esc(td.slice(5))}</td>
          <td>
            <strong>${esc(sname)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span>${emStockBadge(sym)}
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(ind)} · ${esc(reason)}</div>
          </td>
          <td>
            <button type="button" class="tools-inline-link" data-pick-yz="${esc(yzName)}">${esc(yzName)}</button>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(shortSeat)}</div>
          </td>
          <td class="num mono ${clsNum(yzNet)}"><strong>${fmtWan(yzNet)}</strong></td>
          <td class="num mono ${clsNum(stNet)}">${fmtWan(stNet)}</td>
          <td class="num" style="white-space:nowrap;">${instCell}</td>
          <td><button type="button" class="tools-mini-btn" data-jump-fund="${esc(sym)}">查重仓基金</button></td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-pick-yz]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzSelected = btn.dataset.pickYz;
        state.yzPage = 1;
        renderYouzi();
        updateUrl();
      });
    });
    tbody.querySelectorAll("[data-jump-fund]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.jumpFund);
      });
    });

    renderPager(
      "yz-pager",
      total,
      state.yzPage,
      state.yzSize,
      (p) => {
        state.yzPage = p;
        renderYouzi();
      },
      (sz) => {
        state.yzSize = sz;
        state.yzPage = 1;
        renderYouzi();
      }
    );
  }

  async function ensureInst() {
    if (!cache.inst) {
      $("inst-tbody").innerHTML = '<tr><td colspan="7" class="tools-empty">正在加载机构专用席位龙虎榜汇总...</td></tr>';
      cache.inst = await fetchJson("inst_radar.json");
    }
    renderInst();
  }

  function renderInst() {
    const data = cache.inst;
    if (!data) return;
    const days = state.instDays;
    const netIdx = days === 5 ? 7 : days === 15 ? 5 : 3;
    const hitIdx = days === 5 ? 8 : days === 15 ? 6 : 4;
    const q = (state.instQuery || "").trim().toLowerCase();

    let rows = (data.stocks || []).filter((r) => {
      if (r[hitIdx] <= 0) return false;
      if (state.instDir === "buy" && r[netIdx] <= 0) return false;
      if (state.instDir === "sell" && r[netIdx] >= 0) return false;
      if (q && !`${r[0]} ${r[1]} ${r[2]}`.toLowerCase().includes(q)) return false;
      return true;
    });
    syncSortHeaders("inst", state.sort.inst);
    rows = sortRows(
      rows,
      state.sort.inst,
      {
        name: (r) => r[1] || r[0],
        net: (r) => Number(r[netIdx] || 0),
        hits: (r) => Number(r[hitIdx] || 0),
        lastD: (r) => r[9] || "",
        chg: (r) => (r[12] != null ? Number(r[12]) : null),
        fcnt: (r) => Number(r[10] || 0),
      },
      (a, b) => (state.instDir === "buy" ? b[netIdx] - a[netIdx] : a[netIdx] - b[netIdx])
    );

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / state.instSize));
    if (state.instPage > totalPages) state.instPage = totalPages;
    const offset = (state.instPage - 1) * state.instSize;
    const slice = rows.slice(offset, offset + state.instSize);

    $("inst-title").textContent =
      state.instDir === "buy"
        ? `龙虎榜「机构专用」席位近 ${days} 交易日累计净买入排行`
        : `龙虎榜「机构专用」席位近 ${days} 交易日累计净卖出排行`;
    $("inst-count").textContent = `全量匹配 ${total} 只标的 · 截至 ${data.latest || "—"}`;

    const tbody = $("inst-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="tools-empty">当前筛选条件下暂无机构席位记录</td></tr>';
      renderPager("inst-pager", 0, 1, state.instSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((r, idx) => {
        const [sym, name, ind, , , , , , , lastD, fcnt, cp, chg] = r;
        const netV = r[netIdx];
        const hits = r[hitIdx];
        const chgHtml =
          cp != null
            ? `<span class="mono">${cp.toFixed(2)}</span> <span class="${clsNum(chg)} mono" style="margin-left:3px;">${fmtSigned(chg, "%", 2)}</span>`
            : '<span class="muted">—</span>';
        const fundBtn =
          fcnt > 0
            ? `<button type="button" class="tools-mini-btn" data-inst-fund="${esc(sym)}">${fcnt} 只 →</button>`
            : '<span class="muted mono">0</span>';
        return `<tr>
          <td class="mono muted">${offset + idx + 1}</td>
          <td><strong>${esc(name)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span>${emStockBadge(sym)} <span class="tools-pill-sm">${esc(ind)}</span></td>
          <td class="num mono ${clsNum(netV)}"><strong>${fmtWan(netV)}</strong></td>
          <td class="num mono">${hits} 次</td>
          <td class="num mono muted">${esc((lastD || "").slice(5))}</td>
          <td class="num">${chgHtml}</td>
          <td class="num">${fundBtn}</td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-inst-fund]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.instFund);
      });
    });

    renderPager(
      "inst-pager",
      total,
      state.instPage,
      state.instSize,
      (p) => {
        state.instPage = p;
        renderInst();
      },
      (sz) => {
        state.instSize = sz;
        state.instPage = 1;
        renderInst();
      }
    );
  }

  async function ensureThermo() {
    if (!cache.thermo) cache.thermo = await fetchJson("thermometer.json");
    renderThermo();
  }

  function renderThermo() {
    const data = cache.thermo;
    if (!data || !data.summary) return;
    const s = data.summary;
    $("th-date-label").textContent = `最新交易日：${data.date || "—"} · 活跃 A 股 ${s.total || 0} 只`;

    const upPct = s.total ? ((s.up / s.total) * 100).toFixed(1) : "0";
    const dnPct = s.total ? ((s.down / s.total) * 100).toFixed(1) : "0";
    const flPct = s.total ? ((s.flat / s.total) * 100).toFixed(1) : "0";

    $("th-breadth-wrap").innerHTML = `
      <div class="tools-breadth-labels mono">
        <span class="up">上涨 ${s.up} 家 (${upPct}%)</span>
        <span class="flat">平盘 ${s.flat} 家 (${flPct}%)</span>
        <span class="down">下跌 ${s.down} 家 (${dnPct}%)</span>
      </div>
      <div class="tools-breadth-bar">
        <div class="tools-b-up" style="width:${upPct}%"></div>
        <div class="tools-b-fl" style="width:${flPct}%"></div>
        <div class="tools-b-dn" style="width:${dnPct}%"></div>
      </div>
    `;

    $("th-kpis").innerHTML = `
      <div class="tools-kpi"><div class="tools-kpi-k">全A涨跌幅中位数</div><div class="tools-kpi-v mono ${clsNum(s.median_chg)}">${fmtSigned(s.median_chg, "%", 2)}</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">两市总成交额</div><div class="tools-kpi-v mono">${s.total_amt_yi} 亿</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">99分位成交额门槛</div><div class="tools-kpi-v mono">${s.q99_amt_yi} 亿</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">99分位换手 / 振幅</div><div class="tools-kpi-v mono">${s.q99_turn}% / ${s.q99_amp}%</div></div>
    `;

    if ($("th-trend-title") && data.trend && data.trend.length) {
      $("th-trend-title").textContent = `近 ${data.trend.length} 个交易日市场温度趋势`;
    }
    renderThermoTrend();
    renderThermoList();
  }

  function renderThermoTrend() {
    const data = cache.thermo;
    if (!data || !data.trend) return;
    syncSortHeaders("thtrend", state.sort.thtrend);
    const rows = sortRows(
      data.trend,
      state.sort.thtrend,
      {
        d: (t) => t.d || "",
        up: (t) => Number(t.up || 0),
        dn: (t) => Number(t.dn || 0),
        fl: (t) => Number(t.fl || 0),
        med: (t) => Number(t.med || 0),
        amt: (t) => Number(t.amt_yi || 0),
      },
      (a, b) => (b.d > a.d ? 1 : b.d < a.d ? -1 : 0)
    );
    $("th-trend-tbody").innerHTML = rows
      .map(
        (t) => `<tr>
        <td class="mono"><strong>${esc(t.d)}</strong></td>
        <td class="num mono up">${t.up}</td>
        <td class="num mono down">${t.dn}</td>
        <td class="num mono muted">${t.fl}</td>
        <td class="num mono ${clsNum(t.med)}"><strong>${fmtSigned(t.med, "%", 2)}</strong></td>
        <td class="num mono">${t.amt_yi} 亿</td>
      </tr>`
      )
      .join("");
  }

  function renderThermoList() {
    const data = cache.thermo;
    if (!data) return;
    const rawRows = data[state.thList] || [];
    const q = (state.thQuery || "").trim().toLowerCase();
    let matched = [];
    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      if (q && !`${r[0]} ${r[1]} ${r[2]}`.toLowerCase().includes(q)) continue;
      matched.push({ rank: i + 1, row: r });
    }

    syncSortHeaders("thlist", state.sort.thlist);
    matched = sortRows(
      matched,
      state.sort.thlist,
      {
        name: (x) => x.row[1] || x.row[0],
        cp: (x) => Number(x.row[3] || 0),
        chg: (x) => Number(x.row[4] || 0),
        amt: (x) => Number(x.row[5] || 0),
        trn: (x) => Number(x.row[6] || 0),
        amp: (x) => Number(x.row[7] || 0),
        fcnt: (x) => Number(x.row[8] || 0),
      },
      (a, b) => a.rank - b.rank
    );

    const total = matched.length;
    const totalPages = Math.max(1, Math.ceil(total / state.thSize));
    if (state.thPage > totalPages) state.thPage = totalPages;
    const offset = (state.thPage - 1) * state.thSize;
    const slice = matched.slice(offset, offset + state.thSize);

    if ($("th-list-hint")) $("th-list-hint").textContent = `匹配 ${total} 只 / Top ${rawRows.length}`;

    const tbody = $("th-list-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="tools-empty">没有匹配的个股</td></tr>';
      renderPager("th-pager", 0, 1, state.thSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map(({ rank, row: r }) => {
        const [sym, nm, ind, cp, chg, amtYi, trn, amp, fcnt] = r;
        const fundBtn =
          fcnt > 0
            ? `<button type="button" class="tools-mini-btn" data-jump-fund="${esc(sym)}">${fcnt} 只 →</button>`
            : '<span class="muted mono">0</span>';
        return `<tr>
          <td class="mono muted">${rank}</td>
          <td><strong>${esc(nm)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span>${emStockBadge(sym)} <span class="tools-pill-sm">${esc(ind)}</span></td>
          <td class="num mono">${Number(cp).toFixed(2)}</td>
          <td class="num mono ${clsNum(chg)}"><strong>${fmtSigned(chg, "%", 2)}</strong></td>
          <td class="num mono">${Number(amtYi).toFixed(2)}</td>
          <td class="num mono">${Number(trn).toFixed(2)}%</td>
          <td class="num mono">${Number(amp).toFixed(2)}%</td>
          <td class="num">${fundBtn}</td>
        </tr>`;
      })
      .join("");
    tbody.querySelectorAll("[data-jump-fund]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.jumpFund);
      });
    });

    renderPager(
      "th-pager",
      total,
      state.thPage,
      state.thSize,
      (p) => {
        state.thPage = p;
        renderThermoList();
      },
      (sz) => {
        state.thSize = sz;
        state.thPage = 1;
        renderThermoList();
      }
    );
  }

  function bindEvents() {
    document.querySelectorAll(".tools-tab").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab));
    });
    document.querySelectorAll(".tools-usage-item[data-usage-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchTab(btn.dataset.usageTool);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    document.querySelectorAll("[data-stock-rank]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.stockRankMode = btn.dataset.stockRank;
        state.rankPage = 1;
        if (state.stockRankMode === "top") state.sort.rank = { key: "cnt", dir: "desc" };
        else if (state.stockRankMode === "cut") state.sort.rank = { key: "diff", dir: "asc" };
        else state.sort.rank = { key: "diff", dir: "desc" };
        document.querySelectorAll("[data-stock-rank]").forEach((b) => b.classList.toggle("active", b === btn));
        renderStockRanking();
        trackToolUse("fund");
      });
    });
    $("rank-filter-input").addEventListener("input", (e) => {
      state.rankQuery = e.target.value;
      state.rankPage = 1;
      renderStockRanking();
    });
    $("rank-ind-select").addEventListener("change", (e) => {
      state.rankInd = e.target.value;
      state.rankPage = 1;
      renderStockRanking();
    });

    const fInput = $("fund-search-input");
    const sBox = $("fund-suggest-box");
    fInput.addEventListener("input", async () => {
      const q = fInput.value.trim().toLowerCase();
      if (!q) {
        sBox.hidden = true;
        return;
      }
      const idxData = await ensureFundIndex();
      const hits = idxData.items
        .filter((r) => r[0].toLowerCase().includes(q) || r[1].toLowerCase().includes(q) || r[2].toLowerCase().includes(q))
        .slice(0, 15);
      if (!hits.length) {
        sBox.innerHTML = '<div class="tools-sug-empty">未找到匹配的公募重仓股</div>';
      } else {
        sBox.innerHTML = hits
          .map(
            (r) =>
              `<button type="button" class="tools-sug-item" data-code="${esc(r[0])}">
                <span><strong>${esc(r[1])}</strong> <span class="mono muted">${esc(r[0])}</span> <span class="tools-pill-sm">${esc(r[2])}</span></span>
                <span class="mono muted">${r[3]} 只基金</span>
              </button>`
          )
          .join("");
        sBox.querySelectorAll(".tools-sug-item").forEach((btn) => {
          btn.addEventListener("click", () => selectStock(btn.dataset.code));
        });
      }
      sBox.hidden = false;
    });
    fInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const first = sBox.querySelector(".tools-sug-item");
        if (first) selectStock(first.dataset.code);
      }
    });

    const ovInput = $("ov-search-input");
    const ovBox = $("ov-suggest-box");
    ovInput.addEventListener("input", async () => {
      const q = ovInput.value.trim().toLowerCase();
      if (!q) {
        ovBox.hidden = true;
        return;
      }
      const data = await ensureFundDict();
      const hits = data.items
        .filter((f) => f[0].toLowerCase().includes(q) || f[1].toLowerCase().includes(q) || (f[3] && f[3].toLowerCase().includes(q)))
        .slice(0, 14);
      if (!hits.length) {
        ovBox.innerHTML = '<div class="tools-sug-empty">未找到匹配的公募基金</div>';
      } else {
        ovBox.innerHTML = hits
          .map(
            (f) =>
              `<button type="button" class="tools-sug-item" data-ov-pick="${esc(f[0])}">
                <span><strong>${esc(f[1])}</strong> <span class="mono muted">${esc(f[0])}</span> <span class="tools-pill-sm">${esc(f[2] || "—")}</span></span>
                <span class="mono muted">${esc(f[3] || "—")}</span>
              </button>`
          )
          .join("");
        ovBox.querySelectorAll("[data-ov-pick]").forEach((btn) => {
          btn.addEventListener("click", () => addOverlapFund(btn.dataset.ovPick));
        });
      }
      ovBox.hidden = false;
    });
    ovInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const first = ovBox.querySelector("[data-ov-pick]");
        if (first) addOverlapFund(first.dataset.ovPick);
      }
    });
    $("ov-clear-btn").addEventListener("click", () => {
      state.ovFunds = [];
      renderOverlapSelected();
      updateUrl();
    });
    $("ov-copy-link").addEventListener("click", () => {
      if (navigator.clipboard) navigator.clipboard.writeText(window.location.href).then(() => showToast("已复制基金撞车对比链接"));
    });
    document.querySelectorAll("[data-ov-preset]").forEach((btn) => {
      btn.addEventListener("click", () => pickOverlapPreset(btn.dataset.ovPreset));
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".tools-input-wrap")) {
        sBox.hidden = true;
        ovBox.hidden = true;
      }
    });

    $("fund-clear-btn").addEventListener("click", clearSelectedStock);
    $("fd-filter-fund").addEventListener("input", (e) => {
      state.fdQuery = e.target.value;
      state.fdPage = 1;
      renderStockFunds();
    });
    $("fd-status-filter").addEventListener("change", (e) => {
      state.fdStatus = e.target.value;
      state.fdPage = 1;
      renderStockFunds();
    });
    $("fd-jump-youzi").addEventListener("click", async () => {
      const code = state.selectedCode;
      state.lhbMode = "youzi";
      state.yzSelected = "";
      state.yzSignal = "all";
      state.yzQuery = code;
      state.yzPage = 1;
      $("yz-search-input").value = code;
      document.querySelectorAll("[data-yz-signal]").forEach((b) => b.classList.toggle("active", b.dataset.yzSignal === "all"));
      await switchTab("youzi");
    });
    $("fd-copy-link").addEventListener("click", () => {
      if (navigator.clipboard) navigator.clipboard.writeText(window.location.href).then(() => showToast("已复制直达链接"));
    });

    $("fhold-search-input").addEventListener("input", async (e) => {
      state.selectedFundCode = "";
      state.fholdQuery = e.target.value;
      state.fholdPage = 1;
      await ensureFundHoldIndex();
      renderFundHoldList();
    });
    $("fhold-type-select").addEventListener("change", async (e) => {
      state.selectedFundCode = "";
      state.fholdType = e.target.value;
      state.fholdPage = 1;
      await ensureFundHoldIndex();
      renderFundHoldList();
    });
    $("fhold-clear-btn").addEventListener("click", () => {
      state.selectedFundCode = "";
      state.fholdQuery = "";
      state.fholdType = "";
      state.fholdPage = 1;
      $("fhold-search-input").value = "";
      $("fhold-type-select").value = "";
      renderFundHoldList();
      updateUrl();
    });
    $("fh-add-overlap").addEventListener("click", async () => {
      if (!state.selectedFundCode) return;
      const fc = state.selectedFundCode;
      await switchTab("overlap", { skipUrl: true });
      addOverlapFund(fc);
    });
    document.querySelectorAll("[data-fq]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.selectedFundCode = "";
        state.fholdQuery = btn.dataset.fq;
        state.fholdPage = 1;
        $("fhold-search-input").value = btn.dataset.fq;
        await ensureFundHoldIndex();
        renderFundHoldList();
        updateUrl();
        trackToolUse("fhold");
      });
    });
    $("fh-copy-link").addEventListener("click", () => {
      if (navigator.clipboard) navigator.clipboard.writeText(window.location.href).then(() => showToast("已复制直达链接"));
    });

    document.querySelectorAll("[data-lhb-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.lhbMode = btn.dataset.lhbMode;
        await renderLhbTab();
        updateUrl();
        trackToolUse("youzi");
      });
    });
    document.querySelectorAll("[data-yz-days]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzDays = Number(btn.dataset.yzDays);
        state.yzPage = 1;
        document.querySelectorAll("[data-yz-days]").forEach((b) => b.classList.toggle("active", b === btn));
        renderYouzi();
      });
    });
    document.querySelectorAll("[data-yz-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzCat = btn.dataset.yzCat;
        state.yzSelected = "";
        state.yzShowAllCards = false;
        state.yzPage = 1;
        document.querySelectorAll("[data-yz-cat]").forEach((b) => b.classList.toggle("active", b === btn));
        renderYouzi();
        trackToolUse("youzi");
      });
    });
    document.querySelectorAll("[data-yz-signal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzSignal = btn.dataset.yzSignal;
        state.yzPage = 1;
        document.querySelectorAll("[data-yz-signal]").forEach((b) => b.classList.toggle("active", b === btn));
        renderYouzi();
        trackToolUse("youzi");
      });
    });
    $("yz-search-input").addEventListener("input", (e) => {
      state.yzQuery = e.target.value;
      state.yzPage = 1;
      renderYouzi();
    });
    $("yz-reset-btn").addEventListener("click", () => {
      state.yzSelected = "";
      state.yzQuery = "";
      state.yzSignal = "all";
      state.yzPage = 1;
      $("yz-search-input").value = "";
      document.querySelectorAll("[data-yz-signal]").forEach((b) => b.classList.toggle("active", b.dataset.yzSignal === "all"));
      renderYouzi();
      updateUrl();
    });
    $("yz-toggle-all").addEventListener("click", () => {
      state.yzShowAllCards = !state.yzShowAllCards;
      renderYouzi();
    });

    document.querySelectorAll("[data-inst-days]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.instDays = Number(btn.dataset.instDays);
        state.instPage = 1;
        document.querySelectorAll("[data-inst-days]").forEach((b) => b.classList.toggle("active", b === btn));
        renderInst();
      });
    });
    document.querySelectorAll("[data-inst-dir]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.instDir = btn.dataset.instDir;
        state.instPage = 1;
        state.sort.inst = { key: "net", dir: state.instDir === "buy" ? "desc" : "asc" };
        document.querySelectorAll("[data-inst-dir]").forEach((b) => b.classList.toggle("active", b === btn));
        renderInst();
      });
    });
    $("inst-search-input").addEventListener("input", (e) => {
      state.instQuery = e.target.value;
      state.instPage = 1;
      renderInst();
    });

    document.querySelectorAll("[data-th-list]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.thList = btn.dataset.thList;
        state.thPage = 1;
        state.sort.thlist = {
          key: state.thList === "top_turn" ? "trn" : state.thList === "top_amp" ? "amp" : "amt",
          dir: "desc",
        };
        document.querySelectorAll("[data-th-list]").forEach((b) => b.classList.toggle("active", b === btn));
        renderThermoList();
        trackToolUse("thermo");
      });
    });
    $("th-filter-input").addEventListener("input", (e) => {
      state.thQuery = e.target.value;
      state.thPage = 1;
      renderThermoList();
    });

    // Bind clickable column-header sorting for all 9 core tables
    bindSortTable("rank", () => state.sort.rank, () => { state.rankPage = 1; renderStockRanking(); }, ["name", "ind"]);
    bindSortTable("fd", () => state.sort.fd, () => { state.fdPage = 1; renderStockFunds(); }, ["fn", "ftype", "mgr"]);
    bindSortTable("fhold", () => state.sort.fhold, () => { state.fholdPage = 1; renderFundHoldList(); }, ["fn", "ftype", "mgr", "top1"]);
    bindSortTable("fh", () => state.sort.fh, () => renderSelectedFundHolds(), ["name", "ind"]);
    bindSortTable("ov", () => state.sort.ov, () => renderOverlapStocks(), ["name"]);
    bindSortTable("yz", () => state.sort.yz, () => { state.yzPage = 1; renderYouzi(); }, ["sname", "yzName"]);
    bindSortTable("inst", () => state.sort.inst, () => { state.instPage = 1; renderInst(); }, ["name"]);
    bindSortTable("thtrend", () => state.sort.thtrend, () => renderThermoTrend(), []);
    bindSortTable("thlist", () => state.sort.thlist, () => { state.thPage = 1; renderThermoList(); }, ["name"]);
  }

  async function openOverlapWithFunds(codes) {
    state.ovFunds = (codes || []).slice(0, 6);
    await switchTab("overlap", { skipUrl: true });
    await ensureOverlapReady();
    updateUrl();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  window.__investToolsCore = {
    fetchJson,
    esc,
    fmtWan,
    clsNum,
    emStockBadge,
    renderPager,
    sortRows,
    syncSortHeaders,
    bindSortTable,
    showToast,
    trackToolUse,
    switchTab,
    selectStock,
    selectFund,
    openOverlapWithFunds,
    updateUrl,
    state,
  };

  async function boot() {
    bindEvents();
    if (window.__investToolsXray) window.__investToolsXray.bindEvents();
    loadMeta();
    initUsageStats();
    const params = new URLSearchParams(window.location.search);
    const pageEl = document.querySelector(".tools-page");
    const defaultTab = (pageEl && pageEl.dataset && pageEl.dataset.defaultTab) || "fund";
    const tab = params.get("tab") || defaultTab;
    const code = params.get("code");
    const fund = params.get("fund");
    const mgr = params.get("mgr");
    const name = params.get("name");
    const funds = params.get("funds");
    const mode = params.get("mode");

    if (funds || (params.get("tab") === "overlap") || (!params.get("tab") && !code && !fund && !mgr && !name && mode !== "inst" && tab === "overlap")) {
      if (funds) {
        state.ovFunds = funds
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6);
      }
      await switchTab("overlap", { skipUrl: true });
    } else if (tab === "lhbstock" && window.__investToolsXray) {
      await switchTab("lhbstock", { skipUrl: true });
      if (code) await window.__investToolsXray.selectLhbStock(code);
    } else if (tab === "drift" && window.__investToolsXray) {
      if (mode === "mgr") window.__investToolsXray.setDriftMode("mgr");
      const q1 = params.get("q1");
      const q2 = params.get("q2");
      if (q1 || q2) window.__investToolsXray.setDriftQuarters(q1, q2);
      await switchTab("drift", { skipUrl: true });
      if (fund) await window.__investToolsXray.selectDriftFund(fund);
    } else if (fund || mgr || tab === "fhold") {
      if (mgr) {
        state.fholdQuery = mgr;
        $("fhold-search-input").value = mgr;
      }
      await switchTab("fhold", { skipUrl: true });
      if (fund) await selectFund(fund);
    } else if (name || mode === "inst" || tab === "youzi") {
      if (mode === "inst") state.lhbMode = "inst";
      if (name) state.yzSelected = name;
      await switchTab("youzi", { skipUrl: true });
    } else if (tab === "thermo") {
      await switchTab("thermo", { skipUrl: true });
    } else {
      await switchTab("fund", { skipUrl: true });
      if (code) await selectStock(code);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
