/* invest.coderli.com/tools/ — 100% Client-Side Static Data Workbench (Zero Origin Load) */
(function () {
  "use strict";

  const BASE = "/data/tools";
  const cache = {
    meta: null,
    index: null,
    shards: {},
    youzi: null,
    thermo: null,
  };

  const state = {
    tab: "fund",
    selectedCode: "",
    selectedFunds: [],
    yzDays: 30,
    yzSelected: "",
    yzQuery: "",
    thList: "top_amt",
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

  async function fetchJson(file) {
    const res = await fetch(`${BASE}/${file}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function updateUrl() {
    const u = new URL(window.location.href);
    u.searchParams.set("tab", state.tab);
    if (state.tab === "fund" && state.selectedCode) {
      u.searchParams.set("code", state.selectedCode);
      u.searchParams.delete("name");
    } else if (state.tab === "youzi" && state.yzSelected) {
      u.searchParams.set("name", state.yzSelected);
      u.searchParams.delete("code");
    } else {
      u.searchParams.delete("code");
      u.searchParams.delete("name");
    }
    window.history.replaceState(null, "", u.pathname + u.search);
  }

  function showToast(msg) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(showToast._tm);
    showToast._tm = setTimeout(() => t.classList.remove("show"), 2000);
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
      if ($("st-youzi")) $("st-youzi").textContent = `${m.youzi_count || 0} 家`;
      if ($("st-lhb")) $("st-lhb").textContent = m.lhb_latest || "—";
      if ($("st-snap")) $("st-snap").textContent = m.snap_date || "—";
      if ($("tab-badge-fund")) $("tab-badge-fund").textContent = `${m.stock_count || 0}股`;
      if ($("tab-badge-youzi")) $("tab-badge-youzi").textContent = `${m.youzi_count || 0}游资`;
      if ($("tab-badge-thermo")) $("tab-badge-thermo").textContent = (m.snap_date || "").slice(5) || "全A";
    } catch (e) {
      if ($("tools-meta-line")) $("tools-meta-line").textContent = "数据加载异常，请刷新重试";
    }
  }

  /* ===================== TAB 1: FUND LOOKUP ===================== */
  async function ensureFundIndex() {
    if (cache.index) return cache.index;
    const tbody = $("fund-rank-tbody");
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="tools-empty">正在加载全市场公募重仓索引...</td></tr>';
    const data = await fetchJson("stock_index.json");
    cache.index = data;
    renderHotChips(data.items.slice(0, 8));
    renderFundTop30(data.items.slice(0, 30));
    const sub = $("fund-rank-sub");
    if (sub) sub.textContent = `${data.period || ""} · 点击任意行查看前50大重仓基金`;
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

  function renderFundTop30(items) {
    const tbody = $("fund-rank-tbody");
    if (!tbody) return;
    tbody.innerHTML = items
      .map((r, i) => {
        const [code, name, ind, cnt, prevCnt, maxR, cp, chg] = r;
        const diff = prevCnt ? cnt - prevCnt : null;
        const diffHtml =
          diff == null
            ? '<span class="flat">—</span>'
            : `<span class="${clsNum(diff)} mono">${fmtSigned(diff, "", 0)}</span>`;
        const priceHtml =
          cp != null
            ? `<span class="mono">${cp.toFixed(2)}</span> <span class="${clsNum(chg)} mono" style="margin-left:4px;">${fmtSigned(chg, "%", 2)}</span>`
            : '<span class="flat">—</span>';
        return `<tr data-code="${esc(code)}">
          <td class="mono muted">${i + 1}</td>
          <td><strong>${esc(name)}</strong> <span class="mono muted" style="font-size:12px;">${esc(code)}</span></td>
          <td><span class="tools-pill-sm">${esc(ind)}</span></td>
          <td class="num mono"><strong>${cnt}</strong></td>
          <td class="num">${diffHtml}</td>
          <td class="num mono">${Number(maxR || 0).toFixed(2)}%</td>
          <td class="num">${priceHtml}</td>
        </tr>`;
      })
      .join("");
    tbody.querySelectorAll("tr[data-code]").forEach((tr) => {
      tr.addEventListener("click", () => selectStock(tr.dataset.code));
    });
  }

  async function selectStock(code) {
    const idxData = await ensureFundIndex();
    const row = idxData.items.find((r) => r[0] === code);
    if (!row) {
      showToast(`未在最新公募重仓数据中找到 ${code}`);
      return;
    }
    state.selectedCode = code;
    $("fund-search-input").value = `${row[1]} (${row[0]})`;
    $("fund-suggest-box").hidden = true;
    $("fund-rank-box").hidden = true;
    $("fund-detail-box").hidden = false;
    $("fund-clear-btn").hidden = false;
    updateUrl();

    const [sym, name, ind, cnt, prevCnt, maxR, cp, chg] = row;
    $("fd-title").textContent = name;
    $("fd-code").textContent = sym;
    $("fd-ind").textContent = ind || "其他";
    $("fd-period").textContent = `数据期：${idxData.period || "最新季报"}${idxData.prev ? "（对比 " + idxData.prev.replace("股票投资明细", "") + "）" : ""}`;

    const diff = prevCnt ? cnt - prevCnt : null;
    $("fd-kpis").innerHTML = `
      <div class="tools-kpi"><div class="tools-kpi-k">重仓公募基金数</div><div class="tools-kpi-v mono">${cnt} 只</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">较上期增减</div><div class="tools-kpi-v mono ${clsNum(diff)}">${diff == null ? "—" : fmtSigned(diff, " 只", 0)}</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">最高单基持仓占比</div><div class="tools-kpi-v mono">${Number(maxR || 0).toFixed(2)}%</div></div>
      <div class="tools-kpi"><div class="tools-kpi-k">最新收盘 / 涨跌</div><div class="tools-kpi-v mono ${clsNum(chg)}">${cp != null ? cp.toFixed(2) + " (" + fmtSigned(chg, "%", 2) + ")" : "—"}</div></div>
    `;

    $("fd-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在从 CDN 拉取该股重仓基金明细...</td></tr>';

    const digit = sym.slice(-1);
    if (!cache.shards[digit]) {
      cache.shards[digit] = await fetchJson(`funds_${digit}.json`);
    }
    const detail = cache.shards[digit][sym];
    const funds = (detail && detail.f) || [];
    state.selectedFunds = funds;
    $("fd-filter-fund").value = "";
    renderStockFunds(funds, cnt);
  }

  function renderStockFunds(funds, totalCnt) {
    const q = ($("fd-filter-fund").value || "").trim().toLowerCase();
    const list = q
      ? funds.filter((f) => `${f[0]} ${f[1]} ${f[4]} ${f[5]}`.toLowerCase().includes(q))
      : funds;
    const hint = $("fd-table-hint");
    if (hint) {
      hint.textContent =
        totalCnt > funds.length
          ? `展示前 ${funds.length} 大重仓基金（全市场共 ${totalCnt} 只，当前匹配 ${list.length} 只）`
          : `共 ${list.length} 只重仓公募基金`;
    }
    const tbody = $("fd-tbody");
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="tools-empty">没有匹配的基金记录</td></tr>';
      return;
    }
    tbody.innerHTML = list
      .map((f, i) => {
        const [fc, fn, ratio, prevR, ftype, mgr] = f;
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
          <td><strong>${esc(fn || fc)}</strong> <span class="mono muted" style="font-size:12px;">${esc(fc)}</span></td>
          <td><span class="tools-pill-sm">${esc(ftype || "—")}</span></td>
          <td style="font-size:13px;">${esc(mgr || "—")}</td>
          <td class="num mono"><strong>${Number(ratio || 0).toFixed(2)}%</strong></td>
          <td class="num">${chgHtml}</td>
        </tr>`;
      })
      .join("");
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

  /* ===================== TAB 2: YOUZI RADAR ===================== */
  async function ensureYouzi() {
    if (!cache.youzi) {
      $("yz-tbody").innerHTML = '<tr><td colspan="6" class="tools-empty">正在加载近 30 日游资龙虎榜数据...</td></tr>';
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

    // Render Youzi leaderboard cards
    const activeYz = (data.youzi || [])
      .filter((y) => y[hKey] > 0)
      .sort((a, b) => b[hKey] - a[hKey] || Math.abs(b[vKey]) - Math.abs(a[vKey]));

    const cardsBox = $("yz-cards");
    cardsBox.innerHTML = activeYz
      .slice(0, 18)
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
        renderYouzi();
        updateUrl();
      });
    });

    // Filter detail records
    const q = (state.yzQuery || "").trim().toLowerCase();
    const recs = (data.records || []).filter((r) => {
      if (!validDates.has(r[0])) return false;
      if (state.yzSelected && r[4] !== state.yzSelected) return false;
      if (q && !`${r[1]} ${r[2]} ${r[3]} ${r[4]} ${r[5]}`.toLowerCase().includes(q)) return false;
      return true;
    });

    $("yz-reset-btn").hidden = !state.yzSelected && !q;
    $("yz-records-title").textContent = state.yzSelected
      ? `「${state.yzSelected}」近 ${days} 交易日龙虎榜明细`
      : `顶级游资近 ${days} 交易日上榜明细（严格并列「该游资净额」与「该股总净额」）`;
    $("yz-records-count").textContent = `匹配 ${recs.length} 条（展示前 ${Math.min(recs.length, 100)} 条）`;

    const tbody = $("yz-tbody");
    if (!recs.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="tools-empty">当前筛选条件下暂无上榜记录</td></tr>';
      return;
    }

    tbody.innerHTML = recs
      .slice(0, 100)
      .map((r) => {
        const [td, sym, sname, ind, yzName, seat, yzNet, stNet, reason] = r;
        const shortSeat = (seat || "").replace(/证券股份有限公司|有限责任公司/g, "");
        return `<tr>
          <td class="mono muted" style="white-space:nowrap;">${esc(td.slice(5))}</td>
          <td>
            <strong>${esc(sname)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(ind)} · ${esc(reason)}</div>
          </td>
          <td>
            <button type="button" class="tools-inline-link" data-pick-yz="${esc(yzName)}">${esc(yzName)}</button>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${esc(shortSeat)}</div>
          </td>
          <td class="num mono ${clsNum(yzNet)}"><strong>${fmtWan(yzNet)}</strong></td>
          <td class="num mono ${clsNum(stNet)}">${fmtWan(stNet)}</td>
          <td><button type="button" class="tools-mini-btn" data-jump-fund="${esc(sym)}">查重仓基金</button></td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-pick-yz]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzSelected = btn.dataset.pickYz;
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
  }

  /* ===================== TAB 3: THERMOMETER ===================== */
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
    const rows = data[state.thList] || [];
    const tbody = $("th-list-tbody");
    tbody.innerHTML = rows
      .map((r, i) => {
        const [sym, nm, ind, cp, chg, amtYi, trn, amp, fcnt] = r;
        const fundBtn =
          fcnt > 0
            ? `<button type="button" class="tools-mini-btn" data-jump-fund="${esc(sym)}">${fcnt} 只 →</button>`
            : '<span class="muted mono">0</span>';
        return `<tr>
          <td class="mono muted">${i + 1}</td>
          <td><strong>${esc(nm)}</strong> <span class="mono muted" style="font-size:12px;">${esc(sym)}</span> <span class="tools-pill-sm">${esc(ind)}</span></td>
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
  }

  /* ===================== WIRE EVENTS & BOOT ===================== */
  function bindEvents() {
    document.querySelectorAll(".tools-tab").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab));
    });

    // Fund search autocomplete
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
        .slice(0, 12);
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

    $("fund-clear-btn").addEventListener("click", clearSelectedStock);
    $("fd-filter-fund").addEventListener("input", () => {
      const idxData = cache.index;
      const row = idxData && idxData.items.find((r) => r[0] === state.selectedCode);
      renderStockFunds(state.selectedFunds, row ? row[3] : state.selectedFunds.length);
    });
    $("fd-jump-youzi").addEventListener("click", async () => {
      const code = state.selectedCode;
      state.yzSelected = "";
      state.yzQuery = code;
      $("yz-search-input").value = code;
      await switchTab("youzi");
    });
    $("fd-copy-link").addEventListener("click", () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(window.location.href).then(() => showToast("已复制直达链接"));
      }
    });

    // Youzi filters
    document.querySelectorAll("[data-yz-days]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yzDays = Number(btn.dataset.yzDays);
        document.querySelectorAll("[data-yz-days]").forEach((b) => b.classList.toggle("active", b === btn));
        renderYouzi();
      });
    });
    $("yz-search-input").addEventListener("input", (e) => {
      state.yzQuery = e.target.value;
      renderYouzi();
    });
    $("yz-reset-btn").addEventListener("click", () => {
      state.yzSelected = "";
      state.yzQuery = "";
      $("yz-search-input").value = "";
      renderYouzi();
      updateUrl();
    });

    // Thermometer list tabs
    document.querySelectorAll("[data-th-list]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.thList = btn.dataset.thList;
        document.querySelectorAll("[data-th-list]").forEach((b) => b.classList.toggle("active", b === btn));
        renderThermoList();
      });
    });
  }

  async function boot() {
    bindEvents();
    loadMeta();
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const code = params.get("code");
    const name = params.get("name");
    if (tab === "youzi" || name) {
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
