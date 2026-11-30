// token-radar-01 v3 dashboard: dark theme, sortable/filterable table, detail drawer with model recomputation

const RADAR = window.RADAR;
if (!RADAR) throw new Error('RADAR data not loaded');

const { rows, live, model, model_version, as_of, source, floor_usd, watchlist_size, early_size, live_size } = RADAR;

const fmt = (n) => n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const fmtUsd = (n) => '$' + fmt(n);
const fmtPct = (n) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
const badgeClass = (b) => 'badge badge-' + b.toLowerCase().replace(/[^a-z]/g, '-');

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Elements
const modelVersionEl = $('#modelVersion');
const asOfEl = $('#asOf');
const sourceEl = $('#source');
const boardTbody = $('#boardTable tbody');
const liveTbody = $('#liveTable tbody');
const searchInput = $('#search');
const categoryFilter = $('#categoryFilter');
const statusFilter = $('#statusFilter');
const drawer = $('#detail');
const drawerContent = $('.drawer-content', drawer);
const drawerClose = $('.drawer-close', drawer);
const tabs = $$('.tabs button');

// State
let filteredRows = rows;
let currentTab = 'board';

// Init
function init() {
  modelVersionEl.textContent = model_version;
  asOfEl.textContent = as_of;
  sourceEl.textContent = source;

  populateCategoryFilter();
  renderBoard();
  renderLive();
  bindEvents();
}

function populateCategoryFilter() {
  const cats = [...new Set(rows.map(r => r.category).filter(Boolean))].sort();
  for (const cat of cats) {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    categoryFilter.appendChild(opt);
  }
}

function bindEvents() {
  // Tabs
  for (const tab of tabs) {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  }
  // Filters
  searchInput.addEventListener('input', debounce(renderBoard, 150));
  categoryFilter.addEventListener('change', renderBoard);
  statusFilter.addEventListener('change', renderBoard);
  // Drawer close
  drawerClose.addEventListener('click', closeDrawer);
  drawer.addEventListener('click', (e) => { if (e.target === drawer) closeDrawer(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  // Row clicks
  boardTbody.addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-slug]');
    if (row) openDrawer(row.dataset.slug);
  });
}

function switchTab(tab) {
  currentTab = tab;
  for (const t of tabs) t.setAttribute('aria-selected', t.dataset.tab === tab);
  $('#boardPanel').hidden = tab !== 'board';
  $('#livePanel').hidden = tab !== 'live';
  closeDrawer();
}

function filterRows() {
  const q = searchInput.value.toLowerCase().trim();
  const cat = categoryFilter.value;
  const status = statusFilter.value;

  filteredRows = rows.filter(r => {
    if (q && !r.name.toLowerCase().includes(q) && !r.slug.toLowerCase().includes(q)) return false;
    if (cat && r.category !== cat) return false;
    if (status === 'watchlist' && !RADAR.watchlist_slugs?.includes(r.slug)) return false;
    if (status === 'early' && RADAR.watchlist_slugs?.includes(r.slug)) return false;
    return true;
  });
}

function renderBoard() {
  filterRows();
  boardTbody.innerHTML = '';
  for (const row of filteredRows) {
    const tr = document.createElement('tr');
    tr.dataset.slug = row.slug;
    tr.innerHTML = `
      <td class="rank">${row.rank}</td>
      <td class="name">${escapeHtml(row.name)}</td>
      <td class="category">${escapeHtml(row.category || '—')}</td>
      <td class="chains">${escapeHtml(row.chains.join(', ') || '—')}</td>
      <td class="value">${fmtUsd(row.tvl_usd)}</td>
      <td class="value ${row.change_7d !== null && row.change_7d >= 0 ? 'positive' : row.change_7d !== null ? 'negative' : ''}">${row.change_7d !== null ? fmtPct(row.change_7d) : '—'}</td>
      <td class="value">${fmtUsd(row.implied_value_usd)}</td>
      <td class="badges">${row.badges.map(b => `<span class="${badgeClass(b)}">${escapeHtml(b)}</span>`).join('') || '—'}</td>
    `;
    boardTbody.appendChild(tr);
  }
}

function renderLive() {
  liveTbody.innerHTML = '';
  for (const row of live) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="name">${escapeHtml(row.name)}</td>
      <td class="category">${escapeHtml(row.category || '—')}</td>
      <td class="chains">${escapeHtml(row.chains.join(', ') || '—')}</td>
      <td class="value">${fmtUsd(row.tvl_usd)}</td>
      <td class="value">${row.mcap_usd !== null ? fmtUsd(row.mcap_usd) : '—'}</td>
      <td class="value ${row.change_7d !== null && row.change_7d >= 0 ? 'positive' : row.change_7d !== null ? 'negative' : ''}">${row.change_7d !== null ? fmtPct(row.change_7d) : '—'}</td>
    `;
    liveTbody.appendChild(tr);
  }
}

function openDrawer(slug) {
  const row = rows.find(r => r.slug === slug);
  if (!row) return;

  const { implied, growthPct, growthMult, maturityMult, categoryMult, newProtocolMult, riskMult, chainDiversityMult, age } = impliedValue(row, model);

  drawerContent.innerHTML = `
    <h2>${escapeHtml(row.name)} <span style="font-weight:400;color:var(--text-muted);font-size:0.875rem;">(${escapeHtml(row.slug)})</span></h2>
    <div class="protocol-meta">
      Rank ${row.rank} · Category: ${escapeHtml(row.category || '—')} · Chains: ${escapeHtml(row.chains.join(', ') || '—')}
      ${row.age_days !== null ? ` · Age: ${row.age_days} days` : ''}
    </div>
    <div class="model-breakdown">
      <div class="line"><span class="label">TVL</span><span class="value highlight">${fmtUsd(row.tvl_usd)}</span></div>
      <div class="line"><span class="label">Base multiple</span><span class="value">${model.base_multiple}</span></div>
      <div class="line"><span class="label">7d growth</span><span class="value">${growthPct >= 0 ? '+' : ''}${growthPct.toFixed(2)}%</span></div>
      <div class="line"><span class="label">Growth mult</span><span class="value">${growthMult.toFixed(4)}</span></div>
      <div class="line"><span class="label">Maturity mult</span><span class="value">${maturityMult.toFixed(4)}</span></div>
      <div class="line"><span class="label">Category mult</span><span class="value">${categoryMult.toFixed(4)}</span></div>
      <div class="line"><span class="label">New protocol mult</span><span class="value">${newProtocolMult.toFixed(4)}</span></div>
      <div class="line"><span class="label">Risk mult</span><span class="value">${riskMult.toFixed(4)}</span></div>
      <div class="line"><span class="label">Chain diversity mult</span><span class="value">${chainDiversityMult.toFixed(4)}</span></div>
      <div class="line"><span class="label"><strong>Implied value</strong></span><span class="value highlight"><strong>${fmtUsd(implied)}</strong></span></div>
    </div>
    <h3>Farm Plan</h3>
    <ol class="farm-plan">
      ${row.farm_steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
    </ol>
    <h3>Badges</h3>
    <div class="drawer-badges">${row.badges.map(b => `<span class="${badgeClass(b)}">${escapeHtml(b)}</span>`).join('') || '—'}</div>
  `;
  drawer.hidden = false;
  drawer.setAttribute('open', '');
  document.body.style.overflow = 'hidden';
}

function closeDrawer() {
  drawer.hidden = true;
  drawer.removeAttribute('open');
  document.body.style.overflow = '';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": ''' })[c]);
}

function debounce(fn, ms) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// Recompute implied value for detail drawer (matches lib/model.ts exactly)
function impliedValue(protocol, model) {
  const DAY_MS = 86400000;
  const finite = (v, fb) => typeof v === 'number' && Number.isFinite(v) ? v : fb;
  const ageDays = (asOf, listedAt) => {
    if (listedAt === null) return null;
    const a = Date.parse(`${asOf}T00:00:00Z`);
    const b = Date.parse(`${listedAt}T00:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.max(0, Math.floor((a - b) / DAY_MS));
  };

  const CATEGORIES = {
    'Dexs': { growth: 0.16, risk: 0.04, tvl_tiers: [5e9, 1e9, 1e8, 1e7] },
    'Lending': { growth: 0.13, risk: 0.04, tvl_tiers: [3e9, 5e8, 5e7, 5e6] },
    'Yield': { growth: 0.18, risk: 0.05, tvl_tiers: [2e9, 3e8, 3e7, 3e6] },
    'Bridge': { growth: 0.11, risk: 0.12, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'Restaking': { growth: 0.20, risk: 0.06, tvl_tiers: [5e9, 1e9, 1e8, 1e7] },
    'Liquid Staking': { growth: 0.16, risk: 0.04, tvl_tiers: [3e9, 5e8, 5e7, 5e6] },
    'CDP': { growth: 0.14, risk: 0.04, tvl_tiers: [2e9, 3e8, 3e7, 3e6] },
    'Liquid Restaking': { growth: 0.18, risk: 0.06, tvl_tiers: [3e9, 5e8, 5e7, 5e6] },
    'Derivatives': { growth: 0.10, risk: 0.08, tvl_tiers: [2e9, 3e8, 3e7, 3e6] },
    'Options': { growth: 0.08, risk: 0.08, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'Prediction Markets': { growth: 0.05, risk: 0.12, tvl_tiers: [5e8, 1e8, 1e7, 1e6] },
    'RWA': { growth: 0.12, risk: 0.03, tvl_tiers: [2e9, 5e8, 5e7, 5e6] },
    'Insurance': { growth: 0.06, risk: 0.04, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'Privacy': { growth: 0.08, risk: 0.15, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'Cross-Chain': { growth: 0.15, risk: 0.08, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'Interoperability': { growth: 0.15, risk: 0.08, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'AI': { growth: 0.24, risk: 0.20, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'DePIN': { growth: 0.18, risk: 0.08, tvl_tiers: [1e9, 2e8, 2e7, 2e6] },
    'Gaming': { growth: 0.12, risk: 0.12, tvl_tiers: [5e8, 1e8, 1e7, 1e6] },
    'Social': { growth: 0.08, risk: 0.14, tvl_tiers: [5e8, 1e8, 1e7, 1e6] },
    'Infrastructure': { growth: 0.10, risk: 0.02, tvl_tiers: [1e9, 1e8, 1e7, 1e6] },
    'Memes': { growth: 0.03, risk: 0.35, tvl_tiers: [1e8, 1e7, 1e6, 1e5] },
    'NFT Marketplace': { growth: 0.07, risk: 0.12, tvl_tiers: [5e8, 1e8, 1e7, 1e6] },
    'DAO Tooling': { growth: 0.06, risk: 0.08, tvl_tiers: [1e9, 1e8, 1e7, 1e6] },
    'Other': { growth: 0.05, risk: 0.05, tvl_tiers: [1e9, 1e8, 1e7, 1e6] },
  };

  const age = ageDays(RADAR.as_of, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;

  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;

  const cat = CATEGORIES[protocol.category ?? ''] || CATEGORIES.Other;
  const categoryMult = 1 + model.category_growth_weight * cat.growth;

  const isNewProtocol = (age ?? model.unknown_age_days) < model.new_protocol_days;
  const newProtocolMult = isNewProtocol ? model.new_protocol_bonus : 1;

  let riskMult = 1;
  if (model.risk_adjustment_enabled) {
    const riskScore = cat.risk * model.category_risk_scale;
    let tvlRiskReduction = 0;
    if (protocol.tvl_usd >= model.tvl_risk_thresholds[0]) tvlRiskReduction = 0.08;
    else if (protocol.tvl_usd >= model.tvl_risk_thresholds[1]) tvlRiskReduction = 0.04;
    riskMult = 1 - Math.max(0, riskScore - tvlRiskReduction);
  }

  const chainCount = Math.min(protocol.chains.length, model.max_chain_bonus);
  const chainDiversityMult = 1 + chainCount * model.chain_diversity_bonus;

  const base = protocol.tvl_usd * model.base_multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * categoryMult * newProtocolMult * riskMult * chainDiversityMult));

  return { implied, growthPct, growthMult, maturityMult, categoryMult, newProtocolMult, riskMult, chainDiversityMult, age };
}

init();