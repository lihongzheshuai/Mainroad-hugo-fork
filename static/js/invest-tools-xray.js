/* invest.coderli.com Tools #6 & #7 Companion Module:
 *   Tool 6 (/tools/lhb-stock-xray/): Full-year 187d+ 5-party LHB stock X-ray
 *   Tool 7 (/tools/fund-drift/): 7-quarter fund turnover/drift + active manager multi-fund clone audit
 */
(function () {
  "use strict";

  const xCache = {
    lhbIdx: null,
    lhbShards: {},
    driftIdx: null,
    stockDict: null,
    qTop10: {},
    driftShards: {},
    mgrMulti: null,
  };

  const xState = {
    // Tool 6: LHB Stock X-ray
    lhbFilter: "all", // all | latest | inst_buy | youzi_res | retail_trap | quant_dom
    lhbQuery: "",
    lhbSelected: "",
    lhbSelectedDetail: null,
    lhbPage: 1,
    lhbSize: 25,
    // Tool 7: Full-History Fund Drift (100Q: 2001Q4-2026Q3) & Manager Multi-Fund
    driftMode: "fund", // fund | mgr
    driftFilter: "all", // all | steady | high_churn | big_shift
    driftQuery: "",
    driftSelected: "",
    driftLastDiffRows: [],
    driftQFrom: -1, // resolved to 1-year ago (last - 4) once quarters load
    driftQTo: -1,   // resolved to latest quarter once quarters load
    driftMatWin: "8", // 8 | 12 | 20 | all
    driftPendingQ1: "",
    driftPendingQ2: "",
    driftPage: 1,
    driftSize: 25,
    mgrFilter: "high", // high (>=70) | mid (30-70) | low (<30) | all
    mgrQuery: "",
    mgrExpanded: "",
    mgrPage: 1,
    mgrSize: 25,
    sort: {
      lxlist: { key: "days", dir: "desc" },
      lxdet: { key: "td", dir: "desc" },
      drlist: { key: "rep", dir: "desc" },
      drdiff: { key: "status", dir: "asc" },
      mglist: { key: "avg", dir: "desc" },
    },
  };

  const $ = (id) => document.getElementById(id);

  function core() {
    return window.__investToolsCore || {};
  }

  function sigBadge(sig) {
    if (sig === "retail_trap") return '<span class="tools-sig-trap">⚠️ 拉萨接盘警戒</span>';
    if (sig === "youzi_res") return '<span class="tools-sig-res">🔥 机构×游资共振</span>';
    if (sig === "inst_buy") return '<span class="tools-sig-inst">🏛️ 机构/北向吸筹</span>';
    if (sig === "quant_dom") return '<span class="tools-sig-quant">🤖 量化高频主导</span>';
    return '<span class="tools-pill-sm">常规博弈</span>';
  }

  function styleBadge(sc) {
    if (sc === "steady") return '<span class="tools-sig-res">💎 铁杆坚守派</span>';
    if (sc === "balanced") return '<span class="tools-sig-inst">⚖️ 稳健微调派</span>';
    if (sc === "active") return '<span class="tools-sig-quant">🔄 积极轮动派</span>';
    if (sc === "high_churn") return '<span class="tools-sig-trap">⚡ 高频换血派</span>';
    return '<span class="tools-pill-sm">—</span>';
  }

  function seatChip(cat, lbl, amt) {
    const { esc, fmtWan, clsNum } = core();
    const cls =
      cat === "inst" ? "xray-chip-inst"
      : cat === "nb" ? "xray-chip-nb"
      : cat === "youzi" ? "xray-chip-yz"
      : cat === "quant" ? "xray-chip-q"
      : "xray-chip-ret";
    return `<span class="xray-seat-chip ${cls}">${esc(lbl)} <strong class="mono ${clsNum(amt)}">${fmtWan(amt)}</strong></span>`;
  }

  // =========================================================================
  // TOOL 6: Full-Year 5-Party LHB Stock X-Ray
  // =========================================================================
  async function ensureLhbStockIndex() {
    const { fetchJson } = core();
    if (!xCache.lhbIdx) {
      const tb = $("lx-list-tbody");
      if (tb) tb.innerHTML = '<tr><td colspan="10" class="tools-empty">正在加载全年 187+ 交易日龙虎榜索引...</td></tr>';
      xCache.lhbIdx = await fetchJson("lhb_stock_index.json");
      const spanEl = $("lx-span-hint");
      if (spanEl && xCache.lhbIdx) {
        spanEl.textContent = `区间 ${xCache.lhbIdx.start} 至 ${xCache.lhbIdx.end}（${xCache.lhbIdx.days} 交易日 · ${xCache.lhbIdx.count} 只登榜股） · 点击任意表头可全量排序`;
      }
      const badge = $("tab-badge-lhbstock");
      if (badge && xCache.lhbIdx) badge.textContent = `${xCache.lhbIdx.days}日`;
    }
    return xCache.lhbIdx;
  }

  async function renderLhbStockList() {
    const idx = await ensureLhbStockIndex();
    if (!idx) return;
    const { esc, fmtWan, clsNum, emStockBadge, renderPager, sortRows, syncSortHeaders } = core();

    const f = xState.lhbFilter;
    const q = (xState.lhbQuery || "").trim().toLowerCase();
    let rows = (idx.stocks || []).filter((r) => {
      if (f !== "all" && f !== "latest" && r[12] !== f) return false;
      if (q && !`${r[0]} ${r[1]} ${r[2]} ${r[10]} ${r[11]}`.toLowerCase().includes(q)) return false;
      return true;
    });

    syncSortHeaders("lxlist", xState.sort.lxlist);
    if (xState.sort.lxlist && xState.sort.lxlist.key) {
      rows = sortRows(
        rows,
        xState.sort.lxlist,
        {
          name: (r) => r[1] || r[0],
          latest: (r) => r[10] || "",
          days: (r) => Number(r[3] || 0),
          tot: (r) => Number(r[4] || 0),
          inst: (r) => Number(r[5] || 0),
          nb: (r) => Number(r[6] || 0),
          yz: (r) => Number(r[7] || 0),
          quant: (r) => Number(r[8] || 0),
          ret: (r) => Number(r[9] || 0),
        },
        (a, b) => (b[10] > a[10] ? 1 : b[10] < a[10] ? -1 : Math.abs(b[4] || 0) - Math.abs(a[4] || 0))
      );
    } else if (f === "inst_buy") {
      rows = rows.slice().sort((a, b) => (b[5] + b[6]) - (a[5] + a[6]));
    } else if (f === "youzi_res") {
      rows = rows.slice().sort((a, b) => (b[5] + b[7]) - (a[5] + a[7]));
    } else if (f === "retail_trap") {
      rows = rows.slice().sort((a, b) => b[9] - a[9]);
    } else if (f === "quant_dom") {
      rows = rows.slice().sort((a, b) => Math.abs(b[8]) - Math.abs(a[8]));
    }

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / xState.lhbSize));
    if (xState.lhbPage > totalPages) xState.lhbPage = totalPages;
    const offset = (xState.lhbPage - 1) * xState.lhbSize;
    const slice = rows.slice(offset, offset + xState.lhbSize);

    const cntEl = $("lx-list-count");
    if (cntEl) cntEl.textContent = `全量匹配 ${total} 只（点击表头可按日期/净额排序 · 点击行解剖五方明细）`;

    const tbody = $("lx-list-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="10" class="tools-empty">当前筛选条件下暂无登榜个股</td></tr>';
      renderPager("lx-list-pager", 0, 1, xState.lhbSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((r, i) => {
        const [sym, nm, ind, days, tot, inst, nb, yz, quant, ret, latest, topYz, sig] = r;
        const isLatestEnd = idx.end && latest === idx.end;
        return `<tr data-lx-pick="${esc(sym)}">
          <td class="mono muted">${offset + i + 1}</td>
          <td>
            <strong>${esc(nm)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span>${emStockBadge(sym)}
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(ind)} · ${sigBadge(sig)}${topYz ? ` · ${esc(topYz)}` : ""}</div>
          </td>
          <td class="num mono" title="${esc(latest)}" style="white-space:nowrap;">${isLatestEnd ? `<strong style="color:var(--brand);">${esc(latest.slice(5))}</strong>` : `<span class="muted">${esc(latest.slice(5))}</span>`}</td>
          <td class="num mono"><strong>${days}天</strong></td>
          <td class="num mono ${clsNum(tot)}"><strong>${fmtWan(tot)}</strong></td>
          <td class="num mono ${clsNum(inst)}">${Math.abs(inst) >= 0.1 ? fmtWan(inst) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(nb)}">${Math.abs(nb) >= 0.1 ? fmtWan(nb) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(yz)}">${Math.abs(yz) >= 0.1 ? fmtWan(yz) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(quant)}">${Math.abs(quant) >= 0.1 ? fmtWan(quant) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(ret)}">${Math.abs(ret) >= 0.1 ? fmtWan(ret) : '<span class="muted">—</span>'}</td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("tr[data-lx-pick]").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        selectLhbStock(tr.dataset.lxPick);
      });
    });

    renderPager(
      "lx-list-pager",
      total,
      xState.lhbPage,
      xState.lhbSize,
      (p) => {
        xState.lhbPage = p;
        renderLhbStockList();
      },
      (sz) => {
        xState.lhbSize = sz;
        xState.lhbPage = 1;
        renderLhbStockList();
      }
    );
  }

  async function selectLhbStock(code) {
    const idx = await ensureLhbStockIndex();
    if (!idx || !code) return;
    const { fetchJson, esc, fmtWan, clsNum, showToast, trackToolUse, updateUrl, switchTab, selectStock } = core();

    const sid = code.length >= 2 && /^\d{2}$/.test(code.slice(-2)) ? code.slice(-2) : "00";
    if (!xCache.lhbShards[sid]) {
      xCache.lhbShards[sid] = await fetchJson(`lhb_shards/lhb_${sid}.json`);
    }
    const detail = xCache.lhbShards[sid][code];
    if (!detail) {
      showToast(`未找到 ${code} 的全年龙虎榜记录`);
      return;
    }

    xState.lhbSelected = code;
    $("lx-suggest-box").hidden = true;
    $("lx-search-input").value = `${detail.n} ${detail.c}`;
    $("lx-clear-btn").hidden = false;
    $("lx-list-box").hidden = true;
    $("lx-detail-box").hidden = false;

    $("lx-d-title").textContent = detail.n;
    $("lx-d-code").textContent = detail.c;
    $("lx-d-ind").textContent = detail.i;
    $("lx-d-sig").innerHTML = sigBadge(detail.sig);
    $("lx-d-em").href = `https://data.eastmoney.com/stock/lhb/${encodeURIComponent(detail.c)}.html`;

    const jumpFundBtn = $("lx-d-jump-fund");
    if (jumpFundBtn) {
      jumpFundBtn.textContent = detail.fc > 0 ? `查公募重仓 (${detail.fc}只) →` : "查公募重仓与趋势 →";
      jumpFundBtn.onclick = async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(detail.c);
      };
    }

    const s = detail.sum;
    const cards = [
      { lbl: "全年龙虎榜总净额", val: s.tot, sub: `累计登榜 ${detail.d} 个交易日`, cls: clsNum(s.tot) },
      { lbl: "🏛️ 机构专用累计", val: s.inst[0], sub: `现身 ${s.inst[1]} 天`, cls: clsNum(s.inst[0]) },
      { lbl: "🌐 北向通道累计", val: s.nb[0], sub: `现身 ${s.nb[1]} 天`, cls: clsNum(s.nb[0]) },
      { lbl: "🐉 知名游资累计", val: s.yz[0], sub: `现身 ${s.yz[1]} 天`, cls: clsNum(s.yz[0]) },
      { lbl: "🤖 量化/外资通道", val: s.quant[0], sub: `现身 ${s.quant[1]} 天`, cls: clsNum(s.quant[0]) },
      { lbl: "🐑 拉萨散户天团", val: s.retail[0], sub: `现身 ${s.retail[1]} 天`, cls: clsNum(s.retail[0]) },
    ];
    $("lx-d-kpis").innerHTML = cards
      .map(
        (c) => `<div class="tools-kpi-box">
          <span class="tools-kpi-lbl">${c.lbl}</span>
          <strong class="tools-kpi-val mono ${c.cls}">${Math.abs(c.val) >= 0.1 ? fmtWan(c.val) : "0万"}</strong>
          <span class="tools-kpi-sub mono">${c.sub}</span>
        </div>`
      )
      .join("");

    // Frequent seats summary strip
    const yzTags = (detail.top_yz || []).map(([n, v]) => seatChip("youzi", n, v)).join(" ");
    const qTags = (detail.top_q || []).map(([n, v]) => seatChip("quant", n, v)).join(" ");
    const seatStrip = $("lx-d-seats-strip");
    if (yzTags || qTags) {
      seatStrip.innerHTML =
        (yzTags ? `<div><span class="muted">高频现身游资：</span>${yzTags}</div>` : "") +
        (qTags ? `<div style="margin-top:6px;"><span class="muted">高频量化通道：</span>${qTags}</div>` : "");
      seatStrip.hidden = false;
    } else {
      seatStrip.hidden = true;
    }

    xState.lhbSelectedDetail = detail;
    $("lx-d-tl-hint").textContent = `全部 ${detail.tl.length} 次龙虎榜博弈明细（点击表头可按日期或五方净额排序）`;
    renderLhbDetailTimeline();

    trackToolUse("lhbstock");
    updateUrl();
  }

  function renderLhbDetailTimeline() {
    const detail = xState.lhbSelectedDetail;
    if (!detail) return;
    const { esc, fmtWan, clsNum, sortRows, syncSortHeaders } = core();
    syncSortHeaders("lxdet", xState.sort.lxdet);
    const rows = sortRows(
      detail.tl || [],
      xState.sort.lxdet,
      {
        td: (row) => row[0] || "",
        tot: (row) => Number(row[1] || 0),
        inst: (row) => Number(row[2] || 0),
        nb: (row) => Number(row[3] || 0),
        yz: (row) => Number(row[4] || 0),
        quant: (row) => Number(row[5] || 0),
        ret: (row) => Number(row[6] || 0),
      },
      (a, b) => (b[0] > a[0] ? 1 : b[0] < a[0] ? -1 : 0)
    );
    $("lx-d-tbody").innerHTML = rows
      .map((row) => {
        const [td, tot, inst, nb, yz, quant, ret, rsn, seats] = row;
        const chips = (seats || []).map(([c, l, a]) => seatChip(c, l, a)).join(" ");
        return `<tr>
          <td class="mono muted" style="white-space:nowrap;">${esc(td)}</td>
          <td class="num mono ${clsNum(tot)}"><strong>${fmtWan(tot)}</strong></td>
          <td class="num mono ${clsNum(inst)}">${Math.abs(inst) >= 0.1 ? fmtWan(inst) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(nb)}">${Math.abs(nb) >= 0.1 ? fmtWan(nb) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(yz)}">${Math.abs(yz) >= 0.1 ? fmtWan(yz) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(quant)}">${Math.abs(quant) >= 0.1 ? fmtWan(quant) : '<span class="muted">—</span>'}</td>
          <td class="num mono ${clsNum(ret)}">${Math.abs(ret) >= 0.1 ? fmtWan(ret) : '<span class="muted">—</span>'}</td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">${chips || '<span class="muted">普通营业部</span>'}</div>
            <div style="font-size:11px;color:var(--ink-muted);margin-top:3px;">${esc(rsn)}</div>
          </td>
        </tr>`;
      })
      .join("");
  }

  function clearLhbStockDetail() {
    xState.lhbSelected = "";
    $("lx-detail-box").hidden = true;
    $("lx-list-box").hidden = false;
    $("lx-clear-btn").hidden = true;
    $("lx-search-input").value = xState.lhbQuery || "";
    core().updateUrl();
  }

  // =========================================================================
  // TOOL 7: 7-Quarter Fund Turnover/Drift + Manager Multi-Fund Clone Audit
  // =========================================================================
  function resolveQuarterParam(qs, raw) {
    if (!raw || !qs || !qs.length) return -1;
    let i = qs.indexOf(raw);
    if (i >= 0) return i;
    // Backward compatibility for short '26Q2' -> '2026Q2'
    if (/^\d{2}Q[1-4]$/.test(raw)) {
      i = qs.indexOf("20" + raw);
      if (i >= 0) return i;
    }
    return -1;
  }

  function syncQuarterControls(qs, qCounts) {
    if (!qs || qs.length < 2) return;
    const last = qs.length - 1;
    if (xState.driftPendingQ1) {
      const i1 = resolveQuarterParam(qs, xState.driftPendingQ1);
      if (i1 >= 0) xState.driftQFrom = i1;
      xState.driftPendingQ1 = "";
    }
    if (xState.driftPendingQ2) {
      const i2 = resolveQuarterParam(qs, xState.driftPendingQ2);
      if (i2 >= 0) xState.driftQTo = i2;
      xState.driftPendingQ2 = "";
    }
    if (xState.driftQTo < 0 || xState.driftQTo > last) xState.driftQTo = last;
    if (xState.driftQFrom < 0) xState.driftQFrom = Math.max(0, last - 4); // default: 1 year YoY
    if (xState.driftQFrom >= xState.driftQTo) {
      xState.driftQFrom = Math.max(0, xState.driftQTo - 1);
    }

    const selFrom = $("dr-q-from");
    const selTo = $("dr-q-to");
    const cnts = qCounts || {};
    if (selFrom && selFrom.options.length !== qs.length) {
      // List newest-first in dropdown for fast picking across 100 quarters!
      const revOpts = qs
        .map((q, i) => ({ q, i, c: cnts[q] }))
        .reverse()
        .map(({ q, i, c }) => `<option value="${i}">${q}${c ? ` (${c}只)` : ""}</option>`)
        .join("");
      selFrom.innerHTML = revOpts;
      if (selTo) selTo.innerHTML = revOpts;
    }
    if (selFrom) selFrom.value = String(xState.driftQFrom);
    if (selTo) selTo.value = String(xState.driftQTo);

    const activePreset =
      xState.driftQTo === last && xState.driftQFrom === Math.max(0, last - 1) ? "1q"
      : xState.driftQTo === last && xState.driftQFrom === Math.max(0, last - 4) ? "1y"
      : xState.driftQTo === last && xState.driftQFrom === Math.max(0, last - 12) ? "3y"
      : xState.driftQTo === last && xState.driftQFrom === Math.max(0, last - 20) ? "5y"
      : xState.driftQTo === last && xState.driftQFrom === Math.max(0, last - 40) ? "10y"
      : "";
    document.querySelectorAll("[data-dr-preset]").forEach((b) => {
      b.classList.toggle("active", b.dataset.drPreset === activePreset);
    });
  }

  async function ensureDriftIndex() {
    const { fetchJson } = core();
    if (!xCache.driftIdx) {
      const tb = $("dr-list-tbody");
      if (tb) tb.innerHTML = '<tr><td colspan="8" class="tools-empty">正在加载全市场主动权益基金 100 季度全历史索引...</td></tr>';
      xCache.driftIdx = await fetchJson("fund_drift_index.json");
      const badge = $("tab-badge-drift");
      if (badge && xCache.driftIdx) badge.textContent = `全历史${(xCache.driftIdx.quarters || []).length}季`;
    }
    if (xCache.driftIdx) syncQuarterControls(xCache.driftIdx.quarters || [], xCache.driftIdx.q_counts);
    return xCache.driftIdx;
  }

  async function ensureStockDict() {
    const { fetchJson } = core();
    if (!xCache.stockDict) {
      xCache.stockDict = await fetchJson("drift_stock_dict.json");
    }
    return xCache.stockDict;
  }

  async function ensureQuarterTop10(qk) {
    const { fetchJson } = core();
    if (!xCache.qTop10[qk]) {
      xCache.qTop10[qk] = await fetchJson(`q_top10/${encodeURIComponent(qk)}.json`);
    }
    return xCache.qTop10[qk];
  }

  async function ensureMgrMulti() {
    const { fetchJson } = core();
    if (!xCache.mgrMulti) {
      const tb = $("mg-list-tbody");
      if (tb) tb.innerHTML = '<tr><td colspan="6" class="tools-empty">正在加载全市场主动权益基金经理一拖多体检数据...</td></tr>';
      xCache.mgrMulti = await fetchJson("mgr_multi.json");
      const allPill = $("mg-all-pill");
      if (allPill && xCache.mgrMulti && xCache.mgrMulti.count) {
        allPill.textContent = `全部 ${Number(xCache.mgrMulti.count).toLocaleString("en-US")} 位经理`;
      }
    }
    return xCache.mgrMulti;
  }

  async function renderDriftTab() {
    const isMgr = xState.driftMode === "mgr";
    $("drift-fund-wrap").hidden = isMgr;
    $("drift-mgr-wrap").hidden = !isMgr;
    document.querySelectorAll("[data-drift-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.driftMode === xState.driftMode);
    });
    if (isMgr) await renderMgrMultiList();
    else if (xState.driftSelected) await renderSelectedDriftFund();
    else await renderDriftFundList();
  }

  async function renderDriftFundList() {
    const idx = await ensureDriftIndex();
    if (!idx) return;
    const { esc, renderPager, sortRows, syncSortHeaders } = core();

    const qs = idx.quarters || [];
    const iFrom = xState.driftQFrom;
    const iTo = xState.driftQTo;
    const qFromLbl = qs[iFrom] || "起始";
    const qToLbl = qs[iTo] || "结束";

    if ($("dr-list-title")) $("dr-list-title").textContent = `主动权益基金「${qFromLbl} → ${qToLbl}」前后两季换仓漂移排行`;
    if ($("dr-th-overlap")) $("dr-th-overlap").innerHTML = `区间重合<br><span class="mono" style="font-size:10.5px;font-weight:500;">${esc(qFromLbl)}→${esc(qToLbl)}</span>`;
    if ($("dr-th-replaced")) $("dr-th-replaced").innerHTML = `区间新进<br><span class="mono" style="font-size:10.5px;font-weight:500;">${esc(qToLbl)}</span>`;

    const tbody = $("dr-list-tbody");
    if (!xCache.qTop10[qFromLbl] || !xCache.qTop10[qToLbl]) {
      tbody.innerHTML = `<tr><td colspan="8" class="tools-empty">正在按需加载 ${esc(qFromLbl)} 与 ${esc(qToLbl)} 季报持仓并实时计算全市场重合度...</td></tr>`;
    }
    const [mapFrom, mapTo] = await Promise.all([
      ensureQuarterTop10(qFromLbl),
      ensureQuarterTop10(qToLbl),
    ]);

    const f = xState.driftFilter;
    const q = (xState.driftQuery || "").trim().toLowerCase();
    const acMap = idx.ac_map || {};
    const qMappedCode = acMap[q] || "";

    const enriched = [];
    for (const r of idx.funds || []) {
      const fc = r[0];
      const arrF = mapFrom[fc];
      const arrT = mapTo[fc];
      if (!arrF || !arrT || !arrF.length || !arrT.length) continue;

      // Real-time exact two-quarter min-weight overlap + new/kept counts
      let sumF = 0;
      const mf = Object.create(null);
      for (let i = 0; i < arrF.length; i++) {
        const w = Number(arrF[i][1] || 0);
        mf[arrF[i][0]] = w;
        sumF += w;
      }
      let sumT = 0;
      for (let i = 0; i < arrT.length; i++) sumT += Number(arrT[i][1] || 0);
      if (sumF <= 0 || sumT <= 0) continue;

      let ov = 0;
      let kept = 0;
      let rep = 0;
      for (let i = 0; i < arrT.length; i++) {
        const sym = arrT[i][0];
        const wt = Number(arrT[i][1] || 0);
        if (mf[sym] > 0) {
          ov += Math.min(mf[sym] / sumF, wt / sumT) * 100.0;
          kept += 1;
        } else {
          rep += 1;
        }
      }
      ov = Math.round(ov * 10) / 10;

      if (f === "steady" && ov < 70) continue;
      if (f === "high_churn" && rep < 6) continue;
      if (f === "big_shift" && ov > 10) continue;
      if (q && !(qMappedCode && fc === qMappedCode) && !`${r[0]} ${r[1]} ${r[2]} ${r[3]} ${r[10]}`.toLowerCase().includes(q)) continue;
      enriched.push({ r, ov, rep, kept });
    }

    syncSortHeaders("drlist", xState.sort.drlist);
    const sortedEnriched = sortRows(
      enriched,
      xState.sort.drlist,
      {
        fn: (x) => x.r[1] || x.r[0],
        mgr: (x) => x.r[3] || "",
        ov: (x) => x.ov,
        rep: (x) => x.rep,
        qc: (x) => Number(x.r[4] || 0),
        ch7: (x) => Number(x.r[6] || 0),
        sc: (x) => ({ steady: 1, balanced: 2, active: 3, high_churn: 4 }[x.r[11]] || 9),
      },
      (a, b) => b.rep - a.rep || a.ov - b.ov || b.r[6] - a.r[6]
    );

    const total = sortedEnriched.length;
    const totalPages = Math.max(1, Math.ceil(total / xState.driftSize));
    if (xState.driftPage > totalPages) xState.driftPage = totalPages;
    const offset = (xState.driftPage - 1) * xState.driftSize;
    const slice = sortedEnriched.slice(offset, offset + xState.driftSize);

    const hintEl = $("dr-list-count");
    if (hintEl) hintEl.textContent = `${qFromLbl}→${qToLbl} 均在管且披露持仓的主动基共 ${total} 只（点击查全历史逐股对比）`;

    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="tools-empty">所选两季对比区间内未匹配到符合条件的主动权益基金</td></tr>';
      renderPager("dr-list-pager", 0, 1, xState.driftSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map(({ r, ov, rep, kept }, i) => {
        const [fc, fn, ft, mgr, qc, qStart, avgCh7, avgChAll, sticky7, maxStr, topInd, sc] = r;
        const ovCls = ov <= 20 ? "up" : ov >= 70 ? "down" : "";
        const repCls = rep >= 6 ? "up" : rep <= 2 ? "down" : "";
        const mgrHtml = (mgr || "—")
          .split(/\s+/)
          .filter(Boolean)
          .map((m) => `<span style="white-space:nowrap;">${esc(m)}</span>`)
          .join(" ");
        return `<tr data-dr-pick="${esc(fc)}">
          <td class="mono muted">${offset + i + 1}</td>
          <td>
            <div><strong>${esc(fn)}</strong> <span class="mono muted" style="font-size:11.5px;white-space:nowrap;">${esc(fc)}</span></div>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(ft)} · 主配 ${esc(topInd)}</div>
          </td>
          <td style="line-height:1.45;">${mgrHtml}</td>
          <td class="num mono ${ovCls}" style="padding-right:16px;"><strong>${ov.toFixed(1)}%</strong></td>
          <td class="num mono" style="white-space:nowrap;"><strong class="${repCls}">新进 ${rep}</strong> <span class="muted" style="font-size:11.5px;">/ 留 ${kept}</span></td>
          <td class="num mono" style="white-space:nowrap;"><strong>${qc}季</strong><div style="font-size:11px;color:var(--ink-muted);">自${esc(qStart)}</div></td>
          <td class="num mono">${avgCh7.toFixed(1)}%</td>
          <td style="white-space:nowrap;">${styleBadge(sc)}</td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("tr[data-dr-pick]").forEach((tr) => {
      tr.addEventListener("click", () => selectDriftFund(tr.dataset.drPick));
    });

    renderPager(
      "dr-list-pager",
      total,
      xState.driftPage,
      xState.driftSize,
      (p) => {
        xState.driftPage = p;
        renderDriftFundList();
      },
      (sz) => {
        xState.driftSize = sz;
        xState.driftPage = 1;
        renderDriftFundList();
      }
    );
  }

  async function renderSelectedDriftFund() {
    const fc = xState.driftSelected;
    if (!fc) return;
    await selectDriftFund(fc, { skipTrack: true });
  }

  async function selectDriftFund(rawFc, opts) {
    const idx = await ensureDriftIndex();
    if (!idx || !rawFc) return;
    const { fetchJson, esc, showToast, trackToolUse, updateUrl, switchTab, selectStock, openOverlapWithFunds } = core();

    const fc = (idx.ac_map && idx.ac_map[rawFc]) || rawFc;
    const sid = fc.length >= 2 && /^\d{2}$/.test(fc.slice(-2)) ? fc.slice(-2) : "00";
    const [shardObj, sdict] = await Promise.all([
      xCache.driftShards[sid] ? Promise.resolve(xCache.driftShards[sid]) : fetchJson(`drift_shards/drift_${sid}.json`).then((o) => { xCache.driftShards[sid] = o; return o; }),
      ensureStockDict(),
    ]);
    const d = shardObj[fc];
    if (!d) {
      showToast(`基金 ${rawFc} 暂无主动权益历史季报重仓数据`);
      return;
    }

    xState.driftMode = "fund";
    xState.driftSelected = fc;
    $("drift-fund-wrap").hidden = false;
    $("drift-mgr-wrap").hidden = true;
    $("dr-list-box").hidden = true;
    $("dr-detail-box").hidden = false;
    $("dr-clear-btn").hidden = false;

    const globalQs = idx.quarters || [];
    const qFromLbl = globalQs[xState.driftQFrom] || "起始";
    const qToLbl = globalQs[xState.driftQTo] || "结束";

    const fQs = d.qs || [];
    const fFromIdx = fQs.indexOf(qFromLbl);
    const fToIdx = fQs.indexOf(qToLbl);

    $("dr-d-title").textContent = d.n;
    $("dr-d-code").textContent = d.c;
    $("dr-d-type").textContent = d.t;
    $("dr-d-style").innerHTML = styleBadge(d.sc);
    $("dr-d-meta").textContent = `基金经理：${d.m || "—"} · 完整历史 ${d.qc} 个季度（${fQs[0] || ""} ～ ${fQs[fQs.length - 1] || ""}） · 最新主配：${d.ind}`;
    $("dr-d-em").href = `https://fund.eastmoney.com/${encodeURIComponent(d.c)}.html`;

    const jumpOv = $("dr-d-jump-ov");
    if (jumpOv) jumpOv.onclick = () => openOverlapWithFunds([d.c]);

    // Decode sparse holdings for exact two-quarter diff
    const sparseH = d.h || [];
    let sumFrom = 0;
    let sumTo = 0;
    const diffRows = [];
    for (const item of sparseH) {
      const [sym, qcnt, maxStr, flat] = item;
      let vf = 0;
      let vt = 0;
      for (let k = 0; k < flat.length; k += 2) {
        const qi = flat[k];
        if (qi === fFromIdx) vf = Number(flat[k + 1] || 0);
        if (qi === fToIdx) vt = Number(flat[k + 1] || 0);
      }
      sumFrom += vf;
      sumTo += vt;
      if (vf > 0 || vt > 0) {
        const meta = (sdict && sdict[sym]) || [sym, "其他"];
        const delta = vt - vf;
        let status = "flat";
        let order = 3;
        if (vf === 0 && vt > 0) { status = "new"; order = 1; }
        else if (vf > 0 && vt === 0) { status = "exit"; order = 4; }
        else if (delta > 0.05) { status = "add"; order = 2; }
        else if (delta < -0.05) { status = "cut"; order = 2; }
        diffRows.push({ sym, snm: meta[0], sind: meta[1], vf, vt, delta, status, order });
      }
    }

    const hasBoth = fFromIdx >= 0 && fToIdx >= 0 && sumFrom > 0 && sumTo > 0;
    let pairOv = 0;
    let newCnt = 0;
    let exitCnt = 0;
    let keptCnt = 0;
    if (hasBoth) {
      for (const x of diffRows) {
        if (x.vf > 0 && x.vt > 0) {
          pairOv += Math.min(x.vf / sumFrom, x.vt / sumTo) * 100.0;
          keptCnt += 1;
        } else if (x.status === "new") newCnt += 1;
        else if (x.status === "exit") exitCnt += 1;
      }
    }

    $("dr-d-kpis").innerHTML = `
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">${esc(qFromLbl)} → ${esc(qToLbl)} 持仓重合度</span>
        <strong class="tools-kpi-val mono ${hasBoth ? (pairOv <= 20 ? "up" : pairOv >= 70 ? "down" : "") : ""}">${hasBoth ? pairOv.toFixed(1) + "%" : "区间未覆盖"}</strong>
        <span class="tools-kpi-sub">两季前十大加权持仓重合比例</span>
      </div>
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">${esc(qToLbl)} 新进 / 退出前十</span>
        <strong class="tools-kpi-val mono">${hasBoth ? `新进 ${newCnt} / 退 ${exitCnt}` : "—"}</strong>
        <span class="tools-kpi-sub">较 ${esc(qFromLbl)} 更换的前十大股数</span>
      </div>
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">两季留存 / 历史最长连持</span>
        <strong class="tools-kpi-val mono">${hasBoth ? `${keptCnt}只` : "—"} / ${d.ms || 1}季</strong>
        <span class="tools-kpi-sub">近7季全期压舱：${d.st}只 · 历史共${d.qc}季</span>
      </div>
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">近 7 季 / 历史季均换手</span>
        <strong class="tools-kpi-val mono ${d.ch > 60 ? "up" : d.ch <= 20 ? "down" : ""}">${d.ch.toFixed(1)}%</strong>
        <span class="tools-kpi-sub">成立以来全历史季均：${Number(d.cha != null ? d.cha : d.ch).toFixed(1)}%</span>
      </div>
    `;

    $("dr-diff-title").textContent = `${qFromLbl} → ${qToLbl} 前十大重仓逐股变动对比`;
    $("dr-diff-th-from").textContent = `${qFromLbl} 占比`;
    $("dr-diff-th-to").textContent = `${qToLbl} 占比`;
    $("dr-diff-hint").textContent = hasBoth
      ? `新进 ${newCnt} 只 · 保留 ${keptCnt} 只 · 退出 ${exitCnt} 只（点击股票查公募重仓）`
      : `该基金历史覆盖 ${fQs[0]} ～ ${fQs[fQs.length - 1]}`;

    xState.driftLastDiffRows = hasBoth ? diffRows : [];
    const diffTbody = $("dr-diff-tbody");
    if (!hasBoth || !diffRows.length) {
      core().syncSortHeaders("drdiff", xState.sort.drdiff);
      const firstQ = fQs[0] || "";
      const lastQ = fQs[fQs.length - 1] || "";
      diffTbody.innerHTML = `<tr><td colspan="5" class="tools-empty">
        该基金在 ${esc(fFromIdx < 0 ? qFromLbl : qToLbl)} 尚未成立或未披露前十大持仓（有效区间 ${esc(firstQ)} ～ ${esc(lastQ)}）。
        ${firstQ && lastQ && firstQ !== lastQ ? `<button type="button" class="tools-mini-btn" id="dr-snap-inception" style="margin-left:8px;">一键对比 ${esc(firstQ)} → ${esc(lastQ)}</button>` : ""}
      </td></tr>`;
      const snapBtn = $("dr-snap-inception");
      if (snapBtn) {
        snapBtn.addEventListener("click", () => {
          const gi1 = globalQs.indexOf(firstQ);
          const gi2 = globalQs.indexOf(lastQ);
          if (gi1 >= 0 && gi2 > gi1) {
            xState.driftQFrom = gi1;
            xState.driftQTo = gi2;
            syncQuarterControls(globalQs, idx.q_counts);
            renderSelectedDriftFund();
          }
        });
      }
    } else {
      renderDriftDiffTable();
    }

    // Build retention heatmap matrix according to selected window (8 / 12 / 20 / all)
    const win = xState.driftMatWin || "8";
    let showIndices = [];
    if (win === "all") {
      for (let i = 0; i < fQs.length; i++) showIndices.push(i);
    } else {
      const nWin = Number(win) || 8;
      const startI = Math.max(0, fQs.length - nWin);
      const setI = new Set();
      for (let i = startI; i < fQs.length; i++) setI.add(i);
      if (fFromIdx >= 0) setI.add(fFromIdx);
      if (fToIdx >= 0) setI.add(fToIdx);
      showIndices = Array.from(setI).sort((a, b) => a - b);
    }

    document.querySelectorAll("[data-dr-matwin]").forEach((b) => {
      b.classList.toggle("active", b.dataset.drMatwin === win);
    });
    if ($("dr-mat-title")) {
      $("dr-mat-title").textContent = `历史多季度前十大重仓留存热力矩阵（展示 ${showIndices.length}/${fQs.length} 季 · 已高亮对比两季）`;
    }

    $("dr-mat-thead").innerHTML = `<tr>
      <th class="dr-sticky-col" style="min-width:190px;">重仓股票 / 行业</th>
      <th class="num" style="width:74px;">历史在榜</th>
      ${showIndices.map((qi) => `<th class="num mono${qi === fFromIdx || qi === fToIdx ? " dr-col-hi" : ""}">${esc(fQs[qi])}</th>`).join("")}
    </tr>`;

    const showSet = new Set(showIndices);
    const matRows = [];
    for (const item of sparseH) {
      const [sym, qcnt, maxStr, flat] = item;
      const qValMap = Object.create(null);
      let visibleHits = 0;
      for (let k = 0; k < flat.length; k += 2) {
        const qi = flat[k];
        if (showSet.has(qi)) {
          qValMap[qi] = Number(flat[k + 1] || 0);
          visibleHits += 1;
        }
      }
      if (visibleHits === 0) continue;
      matRows.push({ sym, qcnt, maxStr, visibleHits, qValMap });
    }
    matRows.sort((a, b) => b.visibleHits - a.visibleHits || b.qcnt - a.qcnt || a.sym.localeCompare(b.sym));
    const matLimit = win === "all" ? 45 : 28;

    $("dr-mat-tbody").innerHTML = matRows
      .slice(0, matLimit)
      .map((m) => {
        const meta = (sdict && sdict[m.sym]) || [m.sym, "其他"];
        const cells = showIndices
          .map((qi) => {
            const hi = qi === fFromIdx || qi === fToIdx ? " dr-cell-hi" : "";
            const v = m.qValMap[qi] || 0;
            if (!v || v <= 0) return `<td class="num mono muted heat-0${hi}">—</td>`;
            const lvl = v >= 7 ? "heat-4" : v >= 4.5 ? "heat-3" : v >= 2.5 ? "heat-2" : "heat-1";
            return `<td class="num mono ${lvl}${hi}"><strong>${v.toFixed(1)}%</strong></td>`;
          })
          .join("");
        return `<tr>
          <td class="dr-sticky-col">
            <button type="button" class="tools-inline-link" data-dr-stock="${esc(m.sym)}">${esc(meta[0])}</button>
            <span class="mono muted" style="font-size:11.5px;">${esc(m.sym)}</span>
            <span class="tools-pill-sm" title="${esc(meta[1])}">${esc(meta[1])}</span>
          </td>
          <td class="num mono" title="最长连续重仓 ${m.maxStr} 季"><strong>${m.qcnt}季</strong></td>
          ${cells}
        </tr>`;
      })
      .join("");

    // Scroll heatmap to right edge when >8 columns so latest quarter (2026Q3) is immediately visible
    const matWrap = $("dr-mat-wrap");
    if (matWrap && showIndices.length > 8) {
      requestAnimationFrame(() => { matWrap.scrollLeft = matWrap.scrollWidth; });
    }

    document.querySelectorAll("#dr-mat-tbody [data-dr-stock]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.drStock);
      });
    });

    if (!opts || !opts.skipTrack) trackToolUse("drift");
    updateUrl();
  }

  function renderDriftDiffTable() {
    const { esc, sortRows, syncSortHeaders, switchTab, selectStock } = core();
    const diffRows = xState.driftLastDiffRows || [];
    const diffTbody = $("dr-diff-tbody");
    if (!diffTbody || !diffRows.length) return;
    syncSortHeaders("drdiff", xState.sort.drdiff);
    const sorted = sortRows(
      diffRows,
      xState.sort.drdiff,
      {
        snm: (x) => x.snm || x.sym,
        vf: (x) => x.vf,
        vt: (x) => x.vt,
        delta: (x) => x.delta,
        status: (x) => x.order,
      },
      (a, b) => a.order - b.order || b.vt - a.vt || b.vf - a.vf
    );
    diffTbody.innerHTML = sorted
      .map((x) => {
        const badge =
          x.status === "new" ? '<span class="tools-sig-res">🆕 新进前十</span>'
          : x.status === "exit" ? '<span class="tools-sig-exit">🚪 退出前十</span>'
          : x.status === "add" ? '<span class="tools-sig-inst">📈 留存增持</span>'
          : x.status === "cut" ? '<span class="tools-sig-quant">📉 留存减持</span>'
          : '<span class="tools-pill-sm">🔒 持平</span>';
        const dCls = x.delta > 0.05 ? "up" : x.delta < -0.05 ? "down" : "muted";
        const dTxt = x.delta > 0.05 ? `+${x.delta.toFixed(2)}%` : x.delta < -0.05 ? `${x.delta.toFixed(2)}%` : "0.00%";
        return `<tr>
          <td>
            <button type="button" class="tools-inline-link" data-dr-stock="${esc(x.sym)}">${esc(x.snm)}</button>
            <span class="mono muted" style="font-size:11.5px;">${esc(x.sym)}</span>
            <span class="tools-pill-sm">${esc(x.sind)}</span>
          </td>
          <td class="num mono">${x.vf > 0 ? x.vf.toFixed(2) + "%" : '<span class="muted">—</span>'}</td>
          <td class="num mono"><strong>${x.vt > 0 ? x.vt.toFixed(2) + "%" : '<span class="muted">—</span>'}</strong></td>
          <td class="num mono ${dCls}"><strong>${dTxt}</strong></td>
          <td>${badge}</td>
        </tr>`;
      })
      .join("");
    diffTbody.querySelectorAll("[data-dr-stock]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.drStock);
      });
    });
  }

  function clearDriftFundDetail() {
    xState.driftSelected = "";
    $("dr-detail-box").hidden = true;
    $("dr-list-box").hidden = false;
    $("dr-clear-btn").hidden = true;
    core().updateUrl();
  }

  async function renderMgrMultiList() {
    const data = await ensureMgrMulti();
    if (!data) return;
    const { esc, renderPager, openOverlapWithFunds, sortRows, syncSortHeaders } = core();

    const f = xState.mgrFilter;
    const q = (xState.mgrQuery || "").trim().toLowerCase();
    let rows = (data.managers || []).filter((m) => {
      if (f === "high" && m.avg < 70) return false;
      if (f === "mid" && !(m.avg >= 30 && m.avg < 70)) return false;
      if (f === "low" && m.avg >= 30) return false;
      if (q) {
        const hay = `${m.m} ${(m.funds || []).map((x) => `${x[0]} ${x[1]}`).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    syncSortHeaders("mglist", xState.sort.mglist);
    rows = sortRows(
      rows,
      xState.sort.mglist,
      {
        m: (x) => x.m || "",
        cnt: (x) => Number(x.cnt || 0),
        avg: (x) => Number(x.avg || 0),
        max: (x) => Number(x.max || 0),
      },
      (a, b) => b.avg - a.avg || b.cnt - a.cnt
    );

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / xState.mgrSize));
    if (xState.mgrPage > totalPages) xState.mgrPage = totalPages;
    const offset = (xState.mgrPage - 1) * xState.mgrSize;
    const slice = rows.slice(offset, offset + xState.mgrSize);

    const hintEl = $("mg-list-count");
    if (hintEl) hintEl.textContent = `匹配 ${total} 位一拖多主动权益经理（${data.quarter} · 已自动剔除同基金 A/C 份额重复）`;

    const tbody = $("mg-list-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="tools-empty">未匹配到符合条件的基金经理</td></tr>';
      renderPager("mg-list-pager", 0, 1, xState.mgrSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((m, i) => {
        const isOpen = xState.mgrExpanded === m.m;
        const ovCls = m.avg >= 70 ? "up" : m.avg < 30 ? "down" : "";
        const codes = (m.funds || []).slice(0, 6).map((x) => x[0]);
        let html = `<tr data-mg-toggle="${esc(m.m)}">
          <td class="mono muted">${offset + i + 1}</td>
          <td><strong>${esc(m.m)}</strong></td>
          <td class="num mono"><strong>${m.cnt} 只</strong></td>
          <td class="num mono ${ovCls}"><strong>${m.avg.toFixed(1)}%</strong></td>
          <td><strong class="mono">${m.max.toFixed(1)}%</strong><div style="font-size:11px;color:var(--ink-muted);max-width:290px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(m.pair[0])} vs ${esc(m.pair[1])}</div></td>
          <td class="num" style="white-space:nowrap;">
            <button type="button" class="tools-mini-btn" data-mg-expand="${esc(m.m)}">${isOpen ? "收起明细" : "看名下基金"}</button>
            <button type="button" class="tools-mini-btn" data-mg-ov="${esc(codes.join(","))}">撞车对比 →</button>
          </td>
        </tr>`;
        if (isOpen) {
          const subRows = (m.funds || [])
            .map(([fc, fn, ft, ch]) => {
              const chTxt = ch != null ? `季均换手 ${Number(ch).toFixed(1)}%` : "—";
              return `<div class="mg-sub-item">
                <span><button type="button" class="tools-inline-link" data-mg-drift="${esc(fc)}">${esc(fn)}</button> <span class="mono muted">${esc(fc)}</span> <span class="tools-pill-sm">${esc(ft)}</span></span>
                <span class="mono muted">${chTxt}</span>
              </div>`;
            })
            .join("");
          html += `<tr class="mg-expand-row"><td colspan="6"><div class="mg-sub-box">${subRows}</div></td></tr>`;
        }
        return html;
      })
      .join("");

    tbody.querySelectorAll("[data-mg-expand]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nm = btn.dataset.mgExpand;
        xState.mgrExpanded = xState.mgrExpanded === nm ? "" : nm;
        renderMgrMultiList();
      });
    });
    tbody.querySelectorAll("[data-mg-ov]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const codes = btn.dataset.mgOv.split(",").filter(Boolean);
        openOverlapWithFunds(codes);
      });
    });
    tbody.querySelectorAll("[data-mg-drift]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        selectDriftFund(btn.dataset.mgDrift);
      });
    });

    renderPager(
      "mg-list-pager",
      total,
      xState.mgrPage,
      xState.mgrSize,
      (p) => {
        xState.mgrPage = p;
        renderMgrMultiList();
      },
      (sz) => {
        xState.mgrSize = sz;
        xState.mgrPage = 1;
        renderMgrMultiList();
      }
    );
  }

  function bindXrayEvents() {
    // Tool 6 bindings
    const lxIn = $("lx-search-input");
    const lxSug = $("lx-suggest-box");
    if (lxIn) {
      lxIn.addEventListener("input", async () => {
        const q = lxIn.value.trim();
        xState.lhbQuery = q;
        xState.lhbPage = 1;
        if (!xState.lhbSelected) renderLhbStockList();
        if (!q) {
          lxSug.hidden = true;
          return;
        }
        const idx = await ensureLhbStockIndex();
        const ql = q.toLowerCase();
        const hits = (idx.stocks || [])
          .filter((r) => r[0].toLowerCase().includes(ql) || r[1].toLowerCase().includes(ql) || r[2].toLowerCase().includes(ql))
          .slice(0, 12);
        const { esc, fmtWan, clsNum } = core();
        if (!hits.length) {
          lxSug.innerHTML = '<div class="tools-sug-empty">未找到今年登榜的匹配个股</div>';
        } else {
          lxSug.innerHTML = hits
            .map(
              (r) => `<button type="button" class="tools-sug-item" data-lx-sug="${esc(r[0])}">
                <span><strong>${esc(r[1])}</strong> <span class="mono muted">${esc(r[0])}</span> <span class="tools-pill-sm">${esc(r[2])}</span></span>
                <span class="mono ${clsNum(r[4])}">${r[3]}天 · ${fmtWan(r[4])}</span>
              </button>`
            )
            .join("");
          lxSug.querySelectorAll("[data-lx-sug]").forEach((b) => {
            b.addEventListener("click", () => selectLhbStock(b.dataset.lxSug));
          });
        }
        lxSug.hidden = false;
      });
      lxIn.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          const first = lxSug.querySelector("[data-lx-sug]");
          if (first) selectLhbStock(first.dataset.lxSug);
        }
      });
    }
    if ($("lx-clear-btn")) $("lx-clear-btn").addEventListener("click", clearLhbStockDetail);
    if ($("lx-d-copy")) {
      $("lx-d-copy").addEventListener("click", () => {
        navigator.clipboard.writeText(window.location.href).then(() => core().showToast("已复制个股五方资金解剖链接"));
      });
    }
    document.querySelectorAll("[data-lx-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        xState.lhbFilter = btn.dataset.lxFilter;
        xState.lhbPage = 1;
        if (xState.lhbFilter === "latest") xState.sort.lxlist = { key: "latest", dir: "desc" };
        else if (xState.lhbFilter === "all") xState.sort.lxlist = { key: "days", dir: "desc" };
        else if (xState.lhbFilter === "inst_buy") xState.sort.lxlist = { key: "inst", dir: "desc" };
        else if (xState.lhbFilter === "youzi_res") xState.sort.lxlist = { key: "yz", dir: "desc" };
        else if (xState.lhbFilter === "quant_dom") xState.sort.lxlist = { key: "quant", dir: "desc" };
        else if (xState.lhbFilter === "retail_trap") xState.sort.lxlist = { key: "ret", dir: "desc" };
        document.querySelectorAll("[data-lx-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        if (xState.lhbSelected) clearLhbStockDetail();
        renderLhbStockList();
        core().trackToolUse("lhbstock");
      });
    });

    // Tool 7 bindings
    document.querySelectorAll("[data-drift-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        xState.driftMode = btn.dataset.driftMode;
        if (xState.driftMode === "fund" && xState.driftSelected) {
          // keep selected view
        }
        renderDriftTab();
        core().updateUrl();
        core().trackToolUse("drift");
      });
    });
    document.querySelectorAll("[data-dr-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        xState.driftFilter = btn.dataset.drFilter;
        xState.driftPage = 1;
        if (xState.driftFilter === "steady") xState.sort.drlist = { key: "ov", dir: "desc" };
        else if (xState.driftFilter === "big_shift") xState.sort.drlist = { key: "ov", dir: "asc" };
        else xState.sort.drlist = { key: "rep", dir: "desc" };
        document.querySelectorAll("[data-dr-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        if (xState.driftSelected) clearDriftFundDetail();
        renderDriftFundList();
      });
    });
    if ($("dr-search-input")) {
      $("dr-search-input").addEventListener("input", (e) => {
        xState.driftQuery = e.target.value;
        xState.driftPage = 1;
        if (xState.driftSelected) clearDriftFundDetail();
        renderDriftFundList();
      });
    }
    if ($("dr-clear-btn")) $("dr-clear-btn").addEventListener("click", clearDriftFundDetail);
    if ($("dr-d-copy")) {
      $("dr-d-copy").addEventListener("click", () => {
        navigator.clipboard.writeText(window.location.href).then(() => core().showToast("已复制基金两季换仓对比链接"));
      });
    }

    async function applyQuarterPair(newFrom, newTo) {
      const idx = await ensureDriftIndex();
      if (!idx) return;
      const qs = idx.quarters || [];
      const last = qs.length - 1;
      let f = Math.max(0, Math.min(last - 1, Number(newFrom)));
      let t = Math.max(1, Math.min(last, Number(newTo)));
      if (f >= t) {
        if (t > 0) f = t - 1;
        else t = Math.min(last, f + 1);
      }
      xState.driftQFrom = f;
      xState.driftQTo = t;
      xState.driftPage = 1;
      syncQuarterControls(qs, idx.q_counts);
      if (xState.driftSelected) await renderSelectedDriftFund();
      else {
        await renderDriftFundList();
        core().updateUrl();
      }
    }

    if ($("dr-q-from")) {
      $("dr-q-from").addEventListener("change", (e) => {
        const nf = Number(e.target.value);
        let nt = xState.driftQTo;
        const last = ((xCache.driftIdx && xCache.driftIdx.quarters) || []).length - 1;
        if (nf >= nt) nt = Math.min(last, nf + 1);
        applyQuarterPair(nf, nt);
      });
    }
    if ($("dr-q-to")) {
      $("dr-q-to").addEventListener("change", (e) => {
        const nt = Number(e.target.value);
        let nf = xState.driftQFrom;
        if (nt <= nf) nf = Math.max(0, nt - 1);
        applyQuarterPair(nf, nt);
      });
    }
    document.querySelectorAll("[data-dr-preset]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = await ensureDriftIndex();
        if (!idx) return;
        const last = (idx.quarters || []).length - 1;
        const p = btn.dataset.drPreset;
        if (p === "1q") await applyQuarterPair(Math.max(0, last - 1), last);
        else if (p === "1y") await applyQuarterPair(Math.max(0, last - 4), last);
        else if (p === "3y") await applyQuarterPair(Math.max(0, last - 12), last);
        else if (p === "5y") await applyQuarterPair(Math.max(0, last - 20), last);
        else if (p === "10y") await applyQuarterPair(Math.max(0, last - 40), last);
        else await applyQuarterPair(0, last);
        core().trackToolUse("drift");
      });
    });
    document.querySelectorAll("[data-dr-matwin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        xState.driftMatWin = btn.dataset.drMatwin;
        if (xState.driftSelected) renderSelectedDriftFund();
      });
    });

    document.querySelectorAll("[data-mg-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        xState.mgrFilter = btn.dataset.mgFilter;
        xState.mgrPage = 1;
        xState.mgrExpanded = "";
        xState.sort.mglist = { key: "avg", dir: xState.mgrFilter === "low" ? "asc" : "desc" };
        document.querySelectorAll("[data-mg-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderMgrMultiList();
      });
    });
    if ($("mg-search-input")) {
      $("mg-search-input").addEventListener("input", (e) => {
        xState.mgrQuery = e.target.value;
        xState.mgrPage = 1;
        renderMgrMultiList();
      });
    }

    // Bind clickable column-header sorting for all 5 X-ray / Drift tables
    const { bindSortTable } = core();
    if (bindSortTable) {
      bindSortTable("lxlist", () => xState.sort.lxlist, () => { xState.lhbPage = 1; renderLhbStockList(); }, ["name"]);
      bindSortTable("lxdet", () => xState.sort.lxdet, () => renderLhbDetailTimeline(), []);
      bindSortTable("drlist", () => xState.sort.drlist, () => { xState.driftPage = 1; renderDriftFundList(); }, ["fn", "mgr", "sc"]);
      bindSortTable("drdiff", () => xState.sort.drdiff, () => renderDriftDiffTable(), ["snm", "status"]);
      bindSortTable("mglist", () => xState.sort.mglist, () => { xState.mgrPage = 1; renderMgrMultiList(); }, ["m"]);
    }

    document.addEventListener("click", (e) => {
      if (lxSug && !e.target.closest("#lx-search-input") && !e.target.closest("#lx-suggest-box")) {
        lxSug.hidden = true;
      }
    });
  }

  window.__investToolsXray = {
    bindEvents: bindXrayEvents,
    state: xState,
    async onTab(tab) {
      if (tab === "lhbstock") {
        await renderLhbStockList();
      } else if (tab === "drift") {
        await renderDriftTab();
      }
    },
    selectLhbStock,
    selectDriftFund,
    setDriftMode(mode) {
      xState.driftMode = mode === "mgr" ? "mgr" : "fund";
    },
    setDriftQuarters(q1, q2) {
      if (q1) xState.driftPendingQ1 = q1;
      if (q2) xState.driftPendingQ2 = q2;
    },
    fillUrl(u, tab) {
      if (tab === "lhbstock" && xState.lhbSelected) {
        u.searchParams.set("code", xState.lhbSelected);
      } else if (tab === "drift") {
        if (xState.driftMode === "mgr") {
          u.searchParams.set("mode", "mgr");
        } else {
          if (xState.driftSelected) u.searchParams.set("fund", xState.driftSelected);
          const qs = (xCache.driftIdx && xCache.driftIdx.quarters) || [];
          const last = qs.length - 1;
          const defFrom = Math.max(0, last - 4);
          if (qs.length >= 2 && !(xState.driftQFrom === defFrom && xState.driftQTo === last)) {
            u.searchParams.set("q1", qs[xState.driftQFrom]);
            u.searchParams.set("q2", qs[xState.driftQTo]);
          }
        }
      }
    },
  };
})();
