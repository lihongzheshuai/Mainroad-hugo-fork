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
    driftShards: {},
    mgrMulti: null,
  };

  const xState = {
    // Tool 6: LHB Stock X-ray
    lhbFilter: "all", // all | inst_buy | youzi_res | retail_trap | quant_dom
    lhbQuery: "",
    lhbSelected: "",
    lhbPage: 1,
    lhbSize: 25,
    // Tool 7: Fund Drift & Manager Multi-Fund
    driftMode: "fund", // fund | mgr
    driftFilter: "all", // all | steady | high_churn | big_shift
    driftQuery: "",
    driftSelected: "",
    driftPage: 1,
    driftSize: 25,
    mgrFilter: "high", // high (>=70) | mid (30-70) | low (<30) | all
    mgrQuery: "",
    mgrExpanded: "",
    mgrPage: 1,
    mgrSize: 25,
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
      if (tb) tb.innerHTML = '<tr><td colspan="9" class="tools-empty">正在加载全年 187+ 交易日龙虎榜索引...</td></tr>';
      xCache.lhbIdx = await fetchJson("lhb_stock_index.json");
      const spanEl = $("lx-span-hint");
      if (spanEl && xCache.lhbIdx) {
        spanEl.textContent = `区间 ${xCache.lhbIdx.start} 至 ${xCache.lhbIdx.end}（${xCache.lhbIdx.days} 交易日 · ${xCache.lhbIdx.count} 只登榜股）`;
      }
      const badge = $("tab-badge-lhbstock");
      if (badge && xCache.lhbIdx) badge.textContent = `${xCache.lhbIdx.days}日`;
    }
    return xCache.lhbIdx;
  }

  async function renderLhbStockList() {
    const idx = await ensureLhbStockIndex();
    if (!idx) return;
    const { esc, fmtWan, clsNum, emStockBadge, renderPager } = core();

    const f = xState.lhbFilter;
    const q = (xState.lhbQuery || "").trim().toLowerCase();
    let rows = (idx.stocks || []).filter((r) => {
      if (f !== "all" && r[12] !== f) return false;
      if (q && !`${r[0]} ${r[1]} ${r[2]} ${r[11]}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (f === "inst_buy") rows = rows.slice().sort((a, b) => (b[5] + b[6]) - (a[5] + a[6]));
    else if (f === "youzi_res") rows = rows.slice().sort((a, b) => (b[5] + b[7]) - (a[5] + a[7]));
    else if (f === "retail_trap") rows = rows.slice().sort((a, b) => b[9] - a[9]);
    else if (f === "quant_dom") rows = rows.slice().sort((a, b) => Math.abs(b[8]) - Math.abs(a[8]));

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / xState.lhbSize));
    if (xState.lhbPage > totalPages) xState.lhbPage = totalPages;
    const offset = (xState.lhbPage - 1) * xState.lhbSize;
    const slice = rows.slice(offset, offset + xState.lhbSize);

    const cntEl = $("lx-list-count");
    if (cntEl) cntEl.textContent = `全量匹配 ${total} 只（点击任意行解剖全年五方明细）`;

    const tbody = $("lx-list-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="tools-empty">当前筛选条件下暂无登榜个股</td></tr>';
      renderPager("lx-list-pager", 0, 1, xState.lhbSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((r, i) => {
        const [sym, nm, ind, days, tot, inst, nb, yz, quant, ret, latest, topYz, sig] = r;
        return `<tr data-lx-pick="${esc(sym)}">
          <td class="mono muted">${offset + i + 1}</td>
          <td>
            <strong>${esc(nm)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span>${emStockBadge(sym)}
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(ind)} · ${sigBadge(sig)}${topYz ? ` · ${esc(topYz)}` : ""}</div>
          </td>
          <td class="num mono"><strong>${days}天</strong><div style="font-size:11px;color:var(--ink-muted);">${esc(latest.slice(5))}</div></td>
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

    $("lx-d-tl-hint").textContent = `按日期倒序展示全部 ${detail.tl.length} 次龙虎榜博弈明细`;
    $("lx-d-tbody").innerHTML = (detail.tl || [])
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

    trackToolUse("lhbstock");
    updateUrl();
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
  async function ensureDriftIndex() {
    const { fetchJson } = core();
    if (!xCache.driftIdx) {
      const tb = $("dr-list-tbody");
      if (tb) tb.innerHTML = '<tr><td colspan="8" class="tools-empty">正在加载全市场主动权益基金 7 季度换手漂移数据...</td></tr>';
      xCache.driftIdx = await fetchJson("fund_drift_index.json");
      const badge = $("tab-badge-drift");
      if (badge && xCache.driftIdx) badge.textContent = "7季体检";
    }
    return xCache.driftIdx;
  }

  async function ensureMgrMulti() {
    const { fetchJson } = core();
    if (!xCache.mgrMulti) {
      const tb = $("mg-list-tbody");
      if (tb) tb.innerHTML = '<tr><td colspan="6" class="tools-empty">正在加载 621 位主动权益基金经理一拖多体检数据...</td></tr>';
      xCache.mgrMulti = await fetchJson("mgr_multi.json");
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
    else await renderDriftFundList();
  }

  async function renderDriftFundList() {
    const idx = await ensureDriftIndex();
    if (!idx) return;
    const { esc, renderPager } = core();

    const f = xState.driftFilter;
    const q = (xState.driftQuery || "").trim().toLowerCase();
    let rows = (idx.funds || []).filter((r) => {
      if (f === "steady" && !(r[4] >= 4 && r[5] <= 20)) return false;
      if (f === "high_churn" && !(r[4] >= 4 && r[5] > 60)) return false;
      if (f === "big_shift" && !(r[4] >= 5 && r[6] <= 10)) return false;
      if (q && !`${r[0]} ${r[1]} ${r[2]} ${r[3]} ${r[8]}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (f === "steady") rows = rows.slice().sort((a, b) => a[5] - b[5] || b[6] - a[6]);
    else if (f === "high_churn") rows = rows.slice().sort((a, b) => b[5] - a[5] || a[6] - b[6]);
    else if (f === "big_shift") rows = rows.slice().sort((a, b) => a[6] - b[6] || b[5] - a[5]);

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / xState.driftSize));
    if (xState.driftPage > totalPages) xState.driftPage = totalPages;
    const offset = (xState.driftPage - 1) * xState.driftSize;
    const slice = rows.slice(offset, offset + xState.driftSize);

    const hintEl = $("dr-list-count");
    if (hintEl) hintEl.textContent = `全量匹配 ${total} 只主动权益基（已去重 A/C 份额 · 点击查看 7 季热力矩阵）`;

    const tbody = $("dr-list-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="tools-empty">未匹配到符合条件的主动权益基金</td></tr>';
      renderPager("dr-list-pager", 0, 1, xState.driftSize, () => {}, () => {});
      return;
    }

    tbody.innerHTML = slice
      .map((r, i) => {
        const [fc, fn, ft, mgr, qc, avgCh, spanOv, sticky, topInd, sc] = r;
        const chCls = avgCh > 60 ? "up" : avgCh <= 20 ? "down" : "";
        return `<tr data-dr-pick="${esc(fc)}">
          <td class="mono muted">${offset + i + 1}</td>
          <td>
            <strong>${esc(fn)}</strong> <span class="mono muted" style="font-size:12px;">${esc(fc)}</span>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(ft)} · 主配 ${esc(topInd)}</div>
          </td>
          <td>${esc(mgr || "—")}</td>
          <td class="num mono">${qc}季</td>
          <td class="num mono ${chCls}"><strong>${avgCh.toFixed(1)}%</strong></td>
          <td class="num mono">${spanOv.toFixed(1)}%</td>
          <td class="num mono">${sticky} 只</td>
          <td>${styleBadge(sc)}</td>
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

  async function selectDriftFund(fc) {
    const idx = await ensureDriftIndex();
    if (!idx || !fc) return;
    const { fetchJson, esc, showToast, trackToolUse, updateUrl, switchTab, selectStock, openOverlapWithFunds } = core();

    const sid = fc.length >= 2 && /^\d{2}$/.test(fc.slice(-2)) ? fc.slice(-2) : "00";
    if (!xCache.driftShards[sid]) {
      xCache.driftShards[sid] = await fetchJson(`drift_shards/drift_${sid}.json`);
    }
    const d = xCache.driftShards[sid][fc];
    if (!d) {
      showToast(`基金 ${fc} 暂无连续多季度主动权益重仓数据`);
      return;
    }

    xState.driftMode = "fund";
    xState.driftSelected = fc;
    $("drift-fund-wrap").hidden = false;
    $("drift-mgr-wrap").hidden = true;
    $("dr-list-box").hidden = true;
    $("dr-detail-box").hidden = false;
    $("dr-clear-btn").hidden = false;

    $("dr-d-title").textContent = d.n;
    $("dr-d-code").textContent = d.c;
    $("dr-d-type").textContent = d.t;
    $("dr-d-style").innerHTML = styleBadge(d.sc);
    $("dr-d-meta").textContent = `基金经理：${d.m || "—"} · 覆盖 ${d.qc} 个季报期 · 最新主配行业：${d.ind}`;
    $("dr-d-em").href = `https://fund.eastmoney.com/${encodeURIComponent(d.c)}.html`;

    const jumpOv = $("dr-d-jump-ov");
    if (jumpOv) {
      jumpOv.onclick = () => openOverlapWithFunds([d.c]);
    }

    $("dr-d-kpis").innerHTML = `
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">季均前十大换手率</span>
        <strong class="tools-kpi-val mono ${d.ch > 60 ? "up" : d.ch <= 20 ? "down" : ""}">${d.ch.toFixed(1)}%</strong>
        <span class="tools-kpi-sub">每季新替换的前十占比均值</span>
      </div>
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">首尾跨期重合度</span>
        <strong class="tools-kpi-val mono">${d.ov.toFixed(1)}%</strong>
        <span class="tools-kpi-sub">最早一期 vs 最新一期前十重合</span>
      </div>
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">全周期铁杆压舱股</span>
        <strong class="tools-kpi-val mono">${d.st} 只</strong>
        <span class="tools-kpi-sub">连续 ${d.qc} 季稳居前十不离场</span>
      </div>
      <div class="tools-kpi-box">
        <span class="tools-kpi-lbl">调仓风格画像</span>
        <strong class="tools-kpi-val" style="font-size:15px;">${styleBadge(d.sc)}</strong>
        <span class="tools-kpi-sub">基于公开季报客观计算</span>
      </div>
    `;

    // Render 7-quarter stock retention heatmap matrix
    const qs = idx.quarters || [];
    $("dr-mat-thead").innerHTML = `<tr>
      <th>重仓股票 / 行业</th>
      <th class="num" style="width:68px;">在榜季数</th>
      ${qs.map((q) => `<th class="num mono">${esc(q)}</th>`).join("")}
    </tr>`;

    $("dr-mat-tbody").innerHTML = (d.mat || [])
      .map((row) => {
        const [sym, snm, sind, cnt, vals] = row;
        const cells = vals
          .map((v) => {
            if (!v || v <= 0) return '<td class="num mono muted heat-0">—</td>';
            const lvl = v >= 7 ? "heat-4" : v >= 4.5 ? "heat-3" : v >= 2.5 ? "heat-2" : "heat-1";
            return `<td class="num mono ${lvl}"><strong>${Number(v).toFixed(1)}%</strong></td>`;
          })
          .join("");
        return `<tr>
          <td>
            <button type="button" class="tools-inline-link" data-dr-stock="${esc(sym)}">${esc(snm)}</button>
            <span class="mono muted" style="font-size:11.5px;">${esc(sym)}</span>
            <span class="tools-pill-sm">${esc(sind)}</span>
          </td>
          <td class="num mono"><strong>${cnt}/${d.qc}</strong></td>
          ${cells}
        </tr>`;
      })
      .join("");

    $("dr-mat-tbody").querySelectorAll("[data-dr-stock]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await switchTab("fund", { skipUrl: true });
        await selectStock(btn.dataset.drStock);
      });
    });

    trackToolUse("drift");
    updateUrl();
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
    const { esc, renderPager, openOverlapWithFunds } = core();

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

    if (f === "low") rows = rows.slice().sort((a, b) => a.avg - b.avg || b.cnt - a.cnt);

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
        navigator.clipboard.writeText(window.location.href).then(() => core().showToast("已复制基金 7 季体检链接"));
      });
    }

    document.querySelectorAll("[data-mg-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        xState.mgrFilter = btn.dataset.mgFilter;
        xState.mgrPage = 1;
        xState.mgrExpanded = "";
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
    fillUrl(u, tab) {
      if (tab === "lhbstock" && xState.lhbSelected) {
        u.searchParams.set("code", xState.lhbSelected);
      } else if (tab === "drift") {
        if (xState.driftMode === "mgr") u.searchParams.set("mode", "mgr");
        else if (xState.driftSelected) u.searchParams.set("fund", xState.driftSelected);
      }
    },
  };
})();
