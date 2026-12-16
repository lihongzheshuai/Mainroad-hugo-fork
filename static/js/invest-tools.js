/* invest.coderli.com/tools/ v3 — 100% Untruncated Full-Search + Full-Pagination Static Data Workbench */
(function () {
  "use strict";

  const BASE = "/data/tools";
  const cache = {
    meta: null,
    index: null,
    shards: {},
    fundIndex: null,
    fundMetaMap: null, // fund_code -> [name, type, manager]
    fholdShards: {},
    youzi: null,
    thermo: null,
  };

  const state = {
    tab: "fund",
    // Tab 1A: Full Stock Ranking (all 3,121 stocks)
    stockRankMode: "top", // top | add | cut
    rankQuery: "",
    rankInd: "",
    rankPage: 1,
    rankSize: 25,
    // Tab 1B: Single Stock Full Holding Funds (100% untruncated)
    selectedCode: "",
    selectedFunds: [], // raw [fc, ratio, prevR]
    fdQuery: "",
    fdStatus: "all", // all | new | add | cut | flat
    fdPage: 1,
    fdSize: 25,
    // Tab 2: Fund / Manager Lookup (all 13,491 funds)
    selectedFundCode: "",
    fholdQuery: "",
    fholdType: "",
    fholdPage: 1,
    fholdSize: 25,
    // Tab 3: Youzi Radar (all 37 Youzi + all records)
    yzDays: 30,
    yzSignal: "all", // all | resonance | divergence
    yzSelected: "",
    yzQuery: "",
    yzShowAllCards: false,
    yzPage: 1,
    yzSize: 25,
    // Tab 4: Thermometer (Top 100 each)
    thList: "top_amt",
    thQuery: "",
    thPage: 1,
    thSize: 25,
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

  function updateUrl() {
    const u = new URL(window.location.href);
    u.searchParams.set("tab", state.tab);
    u.searchParams.delete("code");
    u.searchParams.delete("fund");
    u.searchParams.delete("mgr");
    u.searchParams.delete("name");
    if (state.tab === "fund" && state.selectedCode) {
      u.searchParams.set("code", state.selectedCode);
    } else if (state.tab === "fhold" && state.selectedFundCode) {
      u.searchParams.set("fund", state.selectedFundCode);
    } else if (state.tab === "fhold" && state.fholdQuery) {
      u.searchParams.set("mgr", state.fholdQuery);
    } else if (state.tab === "youzi" && state.yzSelected) {
      u.searchParams.set("name", state.yzSelected);
    }
    window.history.replaceState(null, "", u.pathname + u.search);
  }

  /* ===================== REUSABLE PAGINATION WIDGET ===================== */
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

    // Compact page window (up to 5 page numbers around current)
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
    if (sel) {
      sel.addEventListener("change", () => onSize(Number(sel.value)));
    }
  }

  /* ===================== SHARED DATA LOADERS ===================== */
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
    // Populate fund type dropdown once
    const sel = $("fhold-type-select");
    if (sel && sel.options.length <= 1) {
      const types = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);
      for (const [t, c] of types) {
        const opt = document.createElement("option");
        opt.value = t;
        opt.textContent = `${t} (${c})`;
        sel.appendChild(opt);
      }
    }
    return data;
  }

  /* ===================== TAB SWITCHING ===================== */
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

    if (tab === "fund") {
      await ensureFundIndex();
    } else if (tab === "fhold") {
      await ensureFundHoldIndex();
    } else if (tab === "youzi") {
      await ensureYouzi();
    } else if (tab === "thermo") {
      await ensureThermo();
    }
    if (!opts || !opts.skipUrl) updateUrl();
  }

  /* ===================== META ===================== */
  async function loadMeta() {
    try {
      const m = await fetchJson("meta.json");
      cache.meta = m;
      const periodShort = (m.fund_period || "").replace("股票投资明细", "");
      if ($("tools-meta-line")) {
        $("tools-meta-line").textContent = `盘后 ${m.snap_date || m.lhb_latest || "—"} · 公募 ${periodShort || "最新"}`;
      }
      if ($("st-stocks")) $("st-stocks").textContent = `${m.stock_count || 0} 只`;
      if ($("st-funds")) $("st-funds").textContent = `${m.fund_count || 0} 只`;
      if ($("st-youzi")) $("st-youzi").textContent = `${m.youzi_count || 0} 家`;
      if ($("st-lhb")) $("st-lhb").textContent = m.lhb_latest || m.snap_date || "—";
      if ($("tab-badge-fund")) $("tab-badge-fund").textContent = `${m.stock_count || 0}股`;
      if ($("tab-badge-fhold")) $("tab-badge-fhold").textContent = `${((m.fund_count || 0) / 10000).toFixed(1)}万只`;
      if ($("tab-badge-youzi")) $("tab-badge-youzi").textContent = `${m.youzi_count || 0}游资`;
      if ($("tab-badge-thermo")) $("tab-badge-thermo").textContent = (m.snap_date || "").slice(5) || "全A";
    } catch (e) {
      if ($("tools-meta-line")) $("tools-meta-line").textContent = "数据加载异常，请刷新重试";
    }
  }

  /* ===================== TAB 1A: FULL STOCK RANKING (ALL 3,121 + SEARCH + PAGER) ===================== */
  async function ensureFundIndex() {
    if (cache.index) return cache.index;
    const tbody = $("fund-rank-tbody");
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="tools-empty">正在加载全市场公募重仓索引...</td></tr>';
    const data = await fetchJson("stock_index.json");
    cache.index = data;

    // Populate industry filter dropdown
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

    if (mode === "add") {
      items = items
        .filter((r) => r[4] > 0 && r[3] - r[4] > 0)
        .slice()
        .sort((a, b) => b[3] - b[4] - (a[3] - a[4]) || b[3] - a[3]);
    } else if (mode === "cut") {
      items = items
        .filter((r) => r[4] > 0 && r[3] - r[4] < 0)
        .slice()
        .sort((a, b) => a[3] - a[4] - (b[3] - b[4]) || b[4] - a[4]);
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / state.rankSize));
    if (state.rankPage > totalPages) state.rankPage = totalPages;
    const offset = (state.rankPage - 1) * state.rankSize;
    const slice = items.slice(offset, offset + state.rankSize);

    if ($("fund-rank-sub")) {
      $("fund-rank-sub").textContent = `匹配 ${total} 只股票 · 点击任意行查全部重仓基金`;
    }

    const tbody = $("fund-rank-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="tools-empty">当前筛选条件下没有匹配的股票</td></tr>';
      renderPager("fund-rank-pager", 0, 1, state.rankSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((r, idx) => {
        const [code, name, ind, cnt, prevCnt, maxR, cp, chg] = r;
        const diff = prevCnt ? cnt - prevCnt : null;
        const diffHtml =
          diff == null
            ? '<span class="flat">—</span>'
            : `<span class="${clsNum(diff)} mono"><strong>${fmtSigned(diff, "", 0)}</strong></span>`;
        const priceHtml =
          cp != null
            ? `<span class="mono">${cp.toFixed(2)}</span> <span class="${clsNum(chg)} mono" style="margin-left:4px;">${fmtSigned(chg, "%", 2)}</span>`
            : '<span class="flat">—</span>';
        return `<tr data-code="${esc(code)}">
          <td class="mono muted">${offset + idx + 1}</td>
          <td><strong>${esc(name)}</strong> <span class="mono muted" style="font-size:12px;">${esc(code)}</span>${emStockBadge(code)}</td>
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

  /* ===================== TAB 1B: SINGLE STOCK 100% FULL HOLDING FUNDS ===================== */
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

    const [sym, name, ind, cnt, prevCnt, maxR, cp, chg] = row;
    $("fd-title").textContent = name;
    $("fd-code").textContent = sym;
    $("fd-ind").textContent = ind || "其他";
    if ($("fd-em-link")) $("fd-em-link").href = emStockUrl(sym);
    $("fd-period").textContent = `数据期：${idxData.period || "最新季报"}${idxData.prev ? "（对比 " + idxData.prev.replace("股票投资明细", "") + "）" : ""} · 全量 ${cnt} 只重仓基金`;

    const diff = prevCnt ? cnt - prevCnt : null;
    $("fd-kpis").innerHTML = `
      <div class="tools-kpi"><div class="tools-kpi-k">重仓公募基金数</div><div class="tools-kpi-v mono">${cnt} 只</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">较上期增减</div><div class="tools-kpi-v mono ${clsNum(diff)}">${diff == null ? "—" : fmtSigned(diff, " 只", 0)}</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">最高单基持仓占比</div><div class="tools-kpi-v mono">${Number(maxR || 0).toFixed(2)}%</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">最新收盘 / 涨跌</div><div class="tools-kpi-v mono ${clsNum(chg)}">${cp != null ? cp.toFixed(2) + " (" + fmtSigned(chg, "%", 2) + ")" : "—"}</div></div>
    `;

    $("fd-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在从 CDN 加载全量重仓基金明细...</td></tr>';

    const digit = sym.slice(-1);
    // Fetch compact stock shard & fund dictionary in parallel (both cached in memory!)
    const [shard] = await Promise.all([
      cache.shards[digit] ? Promise.resolve(cache.shards[digit]) : fetchJson(`funds_${digit}.json`).then((d) => (cache.shards[digit] = d)),
      ensureFundDict(),
    ]);
    const detail = shard[sym];
    state.selectedFunds = (detail && detail.f) || [];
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
      // Support both compact [fc, ratio, prevR] and legacy [fc, fn, ratio, prevR, ftype, mgr]
      const fc = f[0];
      const meta = fmap[fc];
      const fn = meta ? meta[0] : (f.length >= 6 ? f[1] : fc);
      const ftype = meta ? meta[1] : (f.length >= 6 ? f[4] : "");
      const mgr = meta ? meta[2] : (f.length >= 6 ? f[5] : "");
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
      filtered.push({ origRank: i + 1, fc, fn, ftype, mgr, ratio, prevR });
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.fdSize));
    if (state.fdPage > totalPages) state.fdPage = totalPages;
    const offset = (state.fdPage - 1) * state.fdSize;
    const slice = filtered.slice(offset, offset + state.fdSize);

    if ($("fd-table-hint")) {
      $("fd-table-hint").textContent =
        total === rawFunds.length
          ? `全量共 ${rawFunds.length} 只重仓基金（无截断）`
          : `筛选命中 ${total} 只 / 全量共 ${rawFunds.length} 只`;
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
          if (Math.abs(d) < 0.005) {
            chgHtml = '<span class="flat mono">持平</span>';
          } else {
            chgHtml = `<span class="${clsNum(d)} mono">${fmtSigned(d, "%", 2)}</span>`;
          }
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
    $("fund-search-input").value = "";
    $("fund-detail-box").hidden = true;
    $("fund-rank-box").hidden = false;
    $("fund-clear-btn").hidden = true;
    updateUrl();
  }

  /* ===================== TAB 2: FUND / MANAGER -> TOP 10 STOCKS (FULL PAGINATION) ===================== */
  async function ensureFundHoldIndex() {
    if (!cache.fundIndex) {
      $("fhold-list-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在加载全市场 13,000+ 只公募基金与基金经理索引...</td></tr>';
    }
    await ensureFundDict();
    if (!state.selectedFundCode) {
      renderFundHoldList();
    }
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

    const total = matched.length;
    const totalPages = Math.max(1, Math.ceil(total / state.fholdSize));
    if (state.fholdPage > totalPages) state.fholdPage = totalPages;
    const offset = (state.fholdPage - 1) * state.fholdSize;
    const slice = matched.slice(offset, offset + state.fholdSize);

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

    const [fc, fn, ftype, mgr, cnt, , sum10] = row;
    $("fh-title").textContent = fn;
    $("fh-code").textContent = fc;
    $("fh-type").textContent = ftype || "公募基金";
    if ($("fh-em-link")) $("fh-em-link").href = emFundUrl(fc);
    $("fh-meta").textContent = `基金经理：${mgr || "未披露"} · ${data.period || "最新季报"} · 前十重仓合计占比 ${Number(sum10 || 0).toFixed(1)}%`;
    $("fh-hold-hint").textContent = `共披露 ${cnt} 只重仓股（展示前 10 大）`;
    $("fh-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在从 CDN 拉取前十大重仓股...</td></tr>';

    const digit = fc.slice(-1);
    if (!cache.fholdShards[digit]) {
      cache.fholdShards[digit] = await fetchJson(`fhold_${digit}.json`);
    }
    const holds = cache.fholdShards[digit][fc] || [];
    if (!holds.length) {
      $("fh-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">暂无重仓股明细</td></tr>';
      return;
    }
    $("fh-tbody").innerHTML = holds
      .map((h, i) => {
        const [sym, sname, ind, ratio, prevR] = h;
        let chgHtml = '<span class="tools-badge-new">新进</span>';
        if (prevR != null) {
          const d = Number(ratio) - Number(prevR);
          if (Math.abs(d) < 0.005) {
            chgHtml = '<span class="flat mono">持平</span>';
          } else {
            chgHtml = `<span class="${clsNum(d)} mono">${fmtSigned(d, "%", 2)}</span>`;
          }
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

  /* ===================== TAB 3: YOUZI RADAR + INST RESONANCE (FULL PAGINATION) ===================== */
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

    const activeYz = (data.youzi || [])
      .filter((y) => y[hKey] > 0)
      .sort((a, b) => b[hKey] - a[hKey] || Math.abs(b[vKey]) - Math.abs(a[vKey]));

    const toggleBtn = $("yz-toggle-all");
    if (toggleBtn) {
      toggleBtn.hidden = activeYz.length <= 15;
      toggleBtn.textContent = state.yzShowAllCards ? "收起游资卡片" : `展开全部 ${activeYz.length} 家游资`;
    }

    const cardsBox = $("yz-cards");
    const visibleCards = state.yzShowAllCards ? activeYz : activeYz.slice(0, 15);
    cardsBox.innerHTML = visibleCards
      .map((y) => {
        const isSel = state.yzSelected === y.n;
        const indTxt = (y.ind || []).slice(0, 2).join(" / ");
        return `<button type="button" class="tools-yz-card${isSel ? " active" : ""}" data-yz="${esc(y.n)}">
          <div class="tools-yz-head">
            <strong>${esc(y.n)}</strong>
            <span class="mono muted">${y[hKey]}次</span>
          </div>
          <div class="tools-yz-net mono ${clsNum(y[vKey])}">${fmtWan(y[vKey])}</div>
          <div class="tools-yz-ind">${esc(indTxt || "多行业")}</div>
        </button>`;
      })
      .join("");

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
    const recs = (data.records || []).filter((r) => {
      if (!validDates.has(r[0])) return false;
      if (state.yzSelected && r[4] !== state.yzSelected) return false;
      const yzNet = Number(r[6] || 0);
      const instNet = r[9];
      if (sig === "resonance" && !(instNet != null && yzNet > 0 && Number(instNet) > 0)) return false;
      if (sig === "divergence" && !(instNet != null && yzNet * Number(instNet) < 0)) return false;
      if (q && !`${r[1]} ${r[2]} ${r[3]} ${r[4]} ${r[5]} ${r[8]}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const total = recs.length;
    const totalPages = Math.max(1, Math.ceil(total / state.yzSize));
    if (state.yzPage > totalPages) state.yzPage = totalPages;
    const offset = (state.yzPage - 1) * state.yzSize;
    const slice = recs.slice(offset, offset + state.yzSize);

    $("yz-reset-btn").hidden = !state.yzSelected && !q && sig === "all";
    const sigTxt = sig === "resonance" ? " · 🔥机构+游资共振净买" : sig === "divergence" ? " · ⚡机构vs游资分歧" : "";
    $("yz-records-title").textContent = state.yzSelected
      ? `「${state.yzSelected}」近 ${days} 交易日龙虎榜明细${sigTxt}`
      : `顶级游资近 ${days} 交易日上榜明细${sigTxt}`;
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

  /* ===================== TAB 4: THERMOMETER (TOP 100 + SEARCH + PAGER) ===================== */
  async function ensureThermo() {
    if (!cache.thermo) {
      cache.thermo = await fetchJson("thermometer.json");
    }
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
    $("th-trend-tbody").innerHTML = (data.trend || [])
      .slice()
      .reverse()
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

    renderThermoList();
  }

  function renderThermoList() {
    const data = cache.thermo;
    if (!data) return;
    const rawRows = data[state.thList] || [];
    const q = (state.thQuery || "").trim().toLowerCase();
    const matched = [];
    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      if (q && !`${r[0]} ${r[1]} ${r[2]}`.toLowerCase().includes(q)) continue;
      matched.push({ rank: i + 1, row: r });
    }

    const total = matched.length;
    const totalPages = Math.max(1, Math.ceil(total / state.thSize));
    if (state.thPage > totalPages) state.thPage = totalPages;
    const offset = (state.thPage - 1) * state.thSize;
    const slice = matched.slice(offset, offset + state.thSize);

    if ($("th-list-hint")) {
      $("th-list-hint").textContent = `匹配 ${total} 只 / Top ${rawRows.length}`;
    }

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

  /* ===================== WIRE EVENTS & BOOT ===================== */
  function bindEvents() {
    document.querySelectorAll(".tools-tab").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab));
    });

    // Tab 1A full ranking controls
    document.querySelectorAll("[data-stock-rank]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.stockRankMode = btn.dataset.stockRank;
        state.rankPage = 1;
        document.querySelectorAll("[data-stock-rank]").forEach((b) => b.classList.toggle("active", b === btn));
        renderStockRanking();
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

    // Tab 1 stock autocomplete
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
    fInput.addEventListener("keydown", async (e) => {
      if (e.key === "Enter") {
        const first = sBox.querySelector(".tools-sug-item");
        if (first) selectStock(first.dataset.code);
      }
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".tools-input-wrap")) sBox.hidden = true;
    });

    // Tab 1B detail full-data search + status filter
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
      state.yzSelected = "";
      state.yzSignal = "all";
      state.yzQuery = code;
      state.yzPage = 1;
      $("yz-search-input").value = code;
      document.querySelectorAll("[data-yz-signal]").forEach((b) => b.classList.toggle("active", b.dataset.yzSignal === "all"));
      await switchTab("youzi");
    });
    $("fd-copy-link").addEventListener("click", () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(window.location.href).then(() => showToast("已复制直达链接"));
      }
    });

    // Tab 2 fund/manager search + type filter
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
    document.querySelectorAll("[data-fq]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.selectedFundCode = "";
        state.fholdQuery = btn.dataset.fq;
        state.fholdPage = 1;
        $("fhold-search-input").value = btn.dataset.fq;
        await ensureFundHoldIndex();
        renderFundHoldList();
        updateUrl();
      });
    });
    $("fh-copy-link").addEventListener("click", () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(window.location.href).then(() => showToast("已复制直达链接"));
      }
    });

    // Tab 3 Youzi filters + expand all
    document.querySelectorAll("[data-yz-days]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzDays = Number(btn.dataset.yzDays);
        state.yzPage = 1;
        document.querySelectorAll("[data-yz-days]").forEach((b) => b.classList.toggle("active", b === btn));
        renderYouzi();
      });
    });
    document.querySelectorAll("[data-yz-signal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzSignal = btn.dataset.yzSignal;
        state.yzPage = 1;
        document.querySelectorAll("[data-yz-signal]").forEach((b) => b.classList.toggle("active", b === btn));
        renderYouzi();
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

    // Tab 4 Thermometer list tabs + search
    document.querySelectorAll("[data-th-list]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.thList = btn.dataset.thList;
        state.thPage = 1;
        document.querySelectorAll("[data-th-list]").forEach((b) => b.classList.toggle("active", b === btn));
        renderThermoList();
      });
    });
    $("th-filter-input").addEventListener("input", (e) => {
      state.thQuery = e.target.value;
      state.thPage = 1;
      renderThermoList();
    });
  }

  async function boot() {
    bindEvents();
    loadMeta();
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const code = params.get("code");
    const fund = params.get("fund");
    const mgr = params.get("mgr");
    const name = params.get("name");
    if (tab === "fhold" || fund || mgr) {
      if (mgr) {
        state.fholdQuery = mgr;
        $("fhold-search-input").value = mgr;
      }
      await switchTab("fhold", { skipUrl: true });
      if (fund) await selectFund(fund);
    } else if (tab === "youzi" || name) {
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
