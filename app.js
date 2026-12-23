/* ==========================================================================
   APP.JS — OMNIDEX v94 (Multi-Bóveda Segura con Google Auth + PWA Auto-Update)
   ========================================================================== */
(() => {
  const DATA = window.TCG_DATA;
  const CLOUD = window.TCG_CLOUD;
  const ENG = window.TCG_ENGINES;

  const LEGACY_STATE_KEY = 'pokedex_tcg_state_v91';
  const CFG_KEY = 'pokedex_tcg_device_cfg_v91';

  // =========================================================================
  // 1. ESTADO POR BÓVEDA + CONFIGURACIÓN DE DISPOSITIVO
  // =========================================================================
  function createEmptyVaultState() {
    return {
      updatedAt: Date.now(),
      cards: {},
      boxes: [],
      activeSets: ['MEG', 'PFL', 'MEP'],
      customSets: [],
      collapsedGroups: {},
      binderPages: [Array(9).fill(null)],
      gridCols: 3,
      eurToUsd: DATA.DEFAULT_EUR_TO_USD
    };
  }

  function createAdminDefaultState() {
    return {
      updatedAt: Date.now(),
      cards: DATA.buildInitialCards(),
      boxes: JSON.parse(JSON.stringify(DATA.INITIAL_BOXES)),
      activeSets: [...DATA.DEFAULT_ACTIVE_SETS],
      customSets: [],
      collapsedGroups: {},
      binderPages: [Array(9).fill(null)],
      gridCols: 3,
      eurToUsd: DATA.DEFAULT_EUR_TO_USD
    };
  }

  function stateStorageKey(vaultKey) {
    return `omnidex_vault_cache_${vaultKey}`;
  }

  function normalizeState(raw, isAdminOwnVault) {
    const base = isAdminOwnVault ? createAdminDefaultState() : createEmptyVaultState();
    if (!raw || typeof raw !== 'object') return base;
    return Object.assign(base, raw, {
      cards: raw.cards && typeof raw.cards === 'object' ? raw.cards : base.cards,
      boxes: Array.isArray(raw.boxes) ? raw.boxes : base.boxes,
      activeSets: Array.isArray(raw.activeSets) ? raw.activeSets : base.activeSets,
      customSets: Array.isArray(raw.customSets) ? raw.customSets : [],
      collapsedGroups: raw.collapsedGroups || {},
      binderPages: Array.isArray(raw.binderPages) && raw.binderPages.length ? raw.binderPages : base.binderPages,
      gridCols: [2, 3, 4].includes(Number(raw.gridCols)) ? Number(raw.gridCols) : 3
    });
  }

  function loadLocalVaultState(vaultKey, ownerEmail) {
    const isAdminOwn = CLOUD.isAdminEmail(ownerEmail);
    try {
      const saved = JSON.parse(localStorage.getItem(stateStorageKey(vaultKey)) || 'null');
      if (saved && saved.cards) return normalizeState(saved, isAdminOwn);
    } catch (_) {}

    // Si es la bóveda principal de Matías y tiene datos locales de v91-v93, los migra automáticamente
    if (isAdminOwn) {
      try {
        const legacy = JSON.parse(localStorage.getItem(LEGACY_STATE_KEY) || 'null');
        if (legacy && legacy.cards) return normalizeState(legacy, true);
      } catch (_) {}
      return createAdminDefaultState();
    }

    return createEmptyVaultState();
  }

  function loadDeviceCfg() {
    try {
      return Object.assign({ geminiKey: '', lastAdminVaultKey: '' }, JSON.parse(localStorage.getItem(CFG_KEY) || '{}'));
    } catch (_) {
      return { geminiKey: '', lastAdminVaultKey: '' };
    }
  }

  let deviceCfg = loadDeviceCfg();
  let state = createEmptyVaultState();
  let adminDirectory = [];
  let activeVault = null; // { vaultKey, ownerEmail, label }
  let deferredInstallPrompt = null;

  let ui = {
    tab: 'cards',
    selectedSet: 'ALL',
    ownFilter: 'owned',
    search: '',
    sort: 'num',
    binderMode: false,
    binderPage: 0,
    binderTargetSlot: null,
    inspectorKey: null,
    scanMode: 'card',
    scanStream: null,
    scanDataUrl: '',
    tradeGive: [],
    tradeGet: []
  };

  const navHistory = [];

  function snapshotNav() {
    return { tab: ui.tab, selectedSet: ui.selectedSet, ownFilter: ui.ownFilter, binderMode: ui.binderMode };
  }

  function pushNavHistory() {
    const snap = snapshotNav();
    const last = navHistory[navHistory.length - 1];
    if (last && last.tab === snap.tab && last.selectedSet === snap.selectedSet && last.ownFilter === snap.ownFilter && last.binderMode === snap.binderMode) return;
    navHistory.push(snap);
    if (navHistory.length > 25) navHistory.shift();
  }

  function isAtRootHome() {
    return ui.tab === 'cards' && ui.selectedSet === 'ALL' && !ui.binderMode;
  }

  function updateBackButton() {
    const backBtn = document.getElementById('btn-header-back');
    const logoSlot = document.getElementById('brand-logo-slot');
    const shouldShow = navHistory.length > 0 || !isAtRootHome();
    backBtn.classList.toggle('hidden', !shouldShow);
    logoSlot.classList.toggle('hidden', shouldShow);
    logoSlot.classList.toggle('sm:flex', shouldShow);
  }

  function goBack() {
    if (navHistory.length > 0) {
      const prev = navHistory.pop();
      ui.selectedSet = prev.selectedSet;
      ui.ownFilter = prev.ownFilter;
      ui.binderMode = prev.binderMode;
      switchTab(prev.tab, false);
    } else {
      ui.selectedSet = 'ALL';
      ui.binderMode = false;
      switchTab('cards', false);
    }
  }

  function saveState(pushCloud = true) {
    state.updatedAt = Date.now();
    if (activeVault?.vaultKey) {
      try { localStorage.setItem(stateStorageKey(activeVault.vaultKey), JSON.stringify(state)); } catch (_) {}
    }
    if (pushCloud) CLOUD.schedulePush(state);
  }

  function saveDeviceCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(deviceCfg)); } catch (_) {}
  }

  // =========================================================================
  // 2. HELPERS DE SETS, CARTAS Y FORMATO
  // =========================================================================
  function getAllSets() {
    const map = new Map();
    DATA.BUILTIN_SETS.forEach(s => map.set(s.id, s));
    (state.customSets || []).forEach(s => map.set(s.id, s));
    return Array.from(map.values());
  }

  function getSetById(id) {
    return getAllSets().find(s => s.id === id) || null;
  }

  function cardTotal(c) {
    if (!c) return 0;
    return (Number(c.normal) || 0) + (Number(c.reverse) || 0) + (Number(c.hit) || 0) + (Number(c.promo) || 0);
  }

  function getVisibleSets() {
    const ownedSetIds = new Set(Object.values(state.cards).filter(c => cardTotal(c) > 0).map(c => c.set));
    const activeSetIds = new Set(state.activeSets || []);
    return getAllSets().filter(s => ownedSetIds.has(s.id) || activeSetIds.has(s.id));
  }

  function activateSet(setObjOrId) {
    if (!setObjOrId) return;
    if (typeof setObjOrId === 'object') {
      const exists = getAllSets().some(s => s.id === setObjOrId.id);
      if (!exists) {
        state.customSets = state.customSets || [];
        state.customSets.push(setObjOrId);
      }
      if (!state.activeSets.includes(setObjOrId.id)) state.activeSets.push(setObjOrId.id);
    } else {
      if (!state.activeSets.includes(setObjOrId)) state.activeSets.push(setObjOrId);
    }
  }

  function formatNum(setId, num) {
    return '#' + ENG.padNum(num, 3);
  }

  function getCardName(setId, num) {
    const key = `${setId}-${num}`;
    const c = state.cards[key];
    if (c?.name) return c.name;
    const cached = ENG.getCachedCardMeta(setId, num);
    if (cached?.name) return cached.name;
    if (setId === 'MEE' || setId === 'MEE30') return DATA.ENERGY_INFO[Number(num)]?.name || `Basic Energy #${num}`;
    const known = DATA.KNOWN_CARDS[key];
    if (known?.name) return known.name;
    return `${setId} ${formatNum(setId, num)}`;
  }

  function getCardRarity(setId, num) {
    const key = `${setId}-${num}`;
    const c = state.cards[key];
    if (c?.extRarity) return c.extRarity;
    const cached = ENG.getCachedCardMeta(setId, num);
    if (cached?.rarity) return cached.rarity;
    const known = DATA.KNOWN_CARDS[key];
    if (known?.rarity) return known.rarity;
    if (setId === 'MEE' || setId === 'MEE30') return 'Basic Energy';
    if (c?.promo > 0) return 'Promo';
    if (c?.hit > 0) return 'Holo / Hit';
    if (c?.reverse > 0) return 'Reverse Holo';
    return 'Estándar';
  }

  function getUnitUsd(cardObj) {
    const s = getSetById(cardObj.set);
    return ENG.getThreeMarketPrices(cardObj, s, state.eurToUsd).primaryUsd;
  }

  function getPortfolioTotalUsd() {
    return Object.values(state.cards).reduce((sum, c) => {
      const qty = cardTotal(c);
      return qty > 0 ? sum + getUnitUsd(c) * qty : sum;
    }, 0);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  // =========================================================================
  // 3. LONG-PRESS ULTRA HD
  // =========================================================================
  const hdOverlay = document.getElementById('hd-preview-overlay');
  const hdImg = document.getElementById('hd-preview-img');
  const hdTitle = document.getElementById('hd-preview-title');
  const hdSub = document.getElementById('hd-preview-sub');

  let pressTimer = null;
  let hdActive = false;
  let pressStartX = 0;
  let pressStartY = 0;

  function openHdPreview(setId, num) {
    const s = getSetById(setId);
    const c = state.cards[`${setId}-${num}`] || DATA.mkCard(setId, num);
    const imgs = ENG.getCardImageSources(s, num, c);
    hdImg.onerror = () => { hdImg.onerror = null; hdImg.src = imgs.fallback; };
    hdImg.src = imgs.hd;
    hdTitle.textContent = getCardName(setId, num);
    const p = ENG.getThreeMarketPrices(c, s, state.eurToUsd);
    hdSub.textContent = `${s?.code || setId} ${formatNum(setId, num)} · ~$${p.primaryUsd.toFixed(2)} USD`;
    hdOverlay.classList.add('active');
    hdOverlay.setAttribute('aria-hidden', 'false');
    hdActive = true;
    if (navigator.vibrate) { try { navigator.vibrate(14); } catch (_) {} }
  }

  function closeHdPreview() {
    if (!hdActive) return;
    hdOverlay.classList.remove('active');
    hdOverlay.setAttribute('aria-hidden', 'true');
    hdActive = false;
  }

  window.addEventListener('touchend', () => { clearTimeout(pressTimer); closeHdPreview(); }, { passive: true });
  window.addEventListener('touchcancel', () => { clearTimeout(pressTimer); closeHdPreview(); }, { passive: true });
  window.addEventListener('pointerup', () => { clearTimeout(pressTimer); closeHdPreview(); });
  hdOverlay.addEventListener('click', closeHdPreview);

  function bindCardInteractions(tileEl, setId, num) {
    let openedHdThisPress = false;
    tileEl.addEventListener('contextmenu', (e) => e.preventDefault());

    tileEl.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target.closest('button')) return;
      openedHdThisPress = false;
      pressStartX = e.clientX;
      pressStartY = e.clientY;
      tileEl.classList.add('pressing');
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        openedHdThisPress = true;
        tileEl.classList.remove('pressing');
        openHdPreview(setId, num);
      }, 340);
    });

    tileEl.addEventListener('pointermove', (e) => {
      const rect = tileEl.getBoundingClientRect();
      tileEl.style.setProperty('--gx', `${((e.clientX - rect.left) / rect.width) * 100}%`);
      tileEl.style.setProperty('--gy', `${((e.clientY - rect.top) / rect.height) * 100}%`);
      if (Math.hypot(e.clientX - pressStartX, e.clientY - pressStartY) > 12) {
        clearTimeout(pressTimer);
        tileEl.classList.remove('pressing');
      }
    });

    tileEl.addEventListener('pointerup', (e) => {
      if (e.target.closest('button')) return;
      clearTimeout(pressTimer);
      tileEl.classList.remove('pressing');
      if (!openedHdThisPress && !hdActive) openInspector(setId, num);
    });

    tileEl.addEventListener('pointerleave', () => {
      clearTimeout(pressTimer);
      tileEl.classList.remove('pressing');
    });
  }

  // =========================================================================
  // 4. GESTIÓN DE CUENTAS GOOGLE Y MULTI-BÓVEDA
  // =========================================================================
  function selectVault(vaultInfo) {
    if (!vaultInfo) return;
    activeVault = vaultInfo;
    ui.selectedSet = 'ALL';
    ui.binderMode = false;
    ui.binderPage = 0;

    state = loadLocalVaultState(vaultInfo.vaultKey, vaultInfo.ownerEmail);

    const user = CLOUD.getUser();
    const isAdmin = user && CLOUD.isAdminEmail(user.email);
    const isFriendVault = isAdmin && !CLOUD.isAdminEmail(vaultInfo.ownerEmail);

    if (isAdmin) {
      deviceCfg.lastAdminVaultKey = vaultInfo.vaultKey;
      saveDeviceCfg();

      const bar = document.getElementById('admin-vault-bar');
      const badge = document.getElementById('admin-vault-badge');
      const hint = document.getElementById('admin-vault-hint');
      const sel = document.getElementById('admin-vault-select');

      bar.classList.remove('hidden');
      sel.value = vaultInfo.vaultKey;

      if (isFriendVault) {
        bar.className = 'border-t border-[#9d7bc4]/45 bg-[#1a1428]/95';
        badge.className = 'px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase shrink-0 bg-[#9d7bc4]/25 text-[#d7beff] border border-[#9d7bc4]/45';
        badge.textContent = 'AMIGO';
        hint.textContent = `Editando bóveda de ${vaultInfo.label}`;
      } else {
        bar.className = 'border-t border-slate-800/80 bg-[#111620]/95';
        badge.className = 'px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase shrink-0 bg-[#c9a24b]/20 text-[#e0bc68] border border-[#c9a24b]/35';
        badge.textContent = 'ADMIN';
        hint.textContent = 'Tu bóveda principal';
      }
      renderAdminVaultsList();
    }

    document.getElementById('vault-owner-title').textContent = `OMNIDEX · ${vaultInfo.label}`;
    document.getElementById('scanner-target-vault-sub').textContent = `Guardará directamente en: ${vaultInfo.label}`;

    renderAllViews();

    CLOUD.connectVault(
      vaultInfo,
      () => state,
      (remotePayload, remoteTs, incomingKey) => {
        if (!activeVault || activeVault.vaultKey !== incomingKey) return;
        state = normalizeState(remotePayload, CLOUD.isAdminEmail(activeVault.ownerEmail));
        state.updatedAt = remoteTs;
        try { localStorage.setItem(stateStorageKey(incomingKey), JSON.stringify(state)); } catch (_) {}
        renderAllViews();
      }
    );
  }

  function renderAdminVaultsList() {
    const sel = document.getElementById('admin-vault-select');
    const listWrap = document.getElementById('admin-vaults-list');

    sel.innerHTML = adminDirectory.map(v =>
      `<option value="${escapeHtml(v.vaultKey)}">${escapeHtml(v.label)}</option>`
    ).join('');
    if (activeVault) sel.value = activeVault.vaultKey;

    listWrap.innerHTML = adminDirectory.map(v => {
      const isActive = activeVault?.vaultKey === v.vaultKey;
      return `
        <div class="rounded-xl bg-[#0d121b] border ${isActive ? 'border-[#c9a24b]' : 'border-slate-800'} px-3 py-2 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-bold text-slate-100 truncate">${escapeHtml(v.label)}</div>
            <div class="text-[10px] font-mono text-slate-400 truncate">${escapeHtml(v.ownerEmail)}</div>
          </div>
          <button type="button" data-switch-vault="${escapeHtml(v.vaultKey)}"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${isActive ? 'bg-[#c9a24b] text-[#0a0d12]' : 'bg-[#161c28] border border-slate-700 text-slate-200 hover:border-[#c9a24b]'}">
            ${isActive ? 'Activa' : 'Abrir'}
          </button>
        </div>`;
    }).join('');

    listWrap.querySelectorAll('[data-switch-vault]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = adminDirectory.find(x => x.vaultKey === btn.dataset.switchVault);
        if (target) {
          selectVault(target);
          showToast(`Cambiado a ${target.label}`);
        }
      });
    });
  }

  async function handleAuthChanged(user, isAdmin, initErr) {
    const gate = document.getElementById('auth-gate');
    const loadingBox = document.getElementById('auth-loading-box');
    const actionsBox = document.getElementById('auth-actions-box');
    const errBox = document.getElementById('auth-error-msg');

    if (initErr) {
      loadingBox.classList.add('hidden');
      actionsBox.classList.remove('hidden');
      errBox.textContent = initErr.message || 'No se pudo conectar con Firebase.';
      errBox.classList.remove('hidden');
      return;
    }

    if (!user) {
      gate.classList.remove('hidden');
      loadingBox.classList.add('hidden');
      actionsBox.classList.remove('hidden');
      document.getElementById('admin-vault-bar').classList.add('hidden');
      document.getElementById('settings-admin-panel').classList.add('hidden');
      return;
    }

    // Usuario autenticado con Google
    gate.classList.add('hidden');
    document.getElementById('settings-user-name').textContent = user.displayName || 'Coleccionista';
    document.getElementById('settings-user-email').textContent = user.email || '';
    if (user.photoURL) document.getElementById('settings-user-avatar').src = user.photoURL;

    if (isAdmin) {
      document.getElementById('settings-admin-panel').classList.remove('hidden');
      adminDirectory = await CLOUD.loadAdminDirectory();
      renderAdminVaultsList();
      const preferred = adminDirectory.find(v => v.vaultKey === deviceCfg.lastAdminVaultKey) || adminDirectory[0];
      selectVault(preferred);
    } else {
      document.getElementById('admin-vault-bar').classList.add('hidden');
      document.getElementById('settings-admin-panel').classList.add('hidden');
      const email = CLOUD.normalizeEmail(user.email);
      selectVault({
        vaultKey: CLOUD.emailToVaultKey(email),
        ownerEmail: email,
        label: user.displayName ? `Bóveda de ${user.displayName.split(' ')[0]}` : email
      });
    }
  }

  // =========================================================================
  // 5. RENDER VISTA 1: CARTAS + CARPETA LIBRE 3×3
  // =========================================================================
  function renderSetFilterPills() {
    const wrap = document.getElementById('set-filter-pills');
    const vis = getVisibleSets();
    const isAll = ui.selectedSet === 'ALL';

    let html = `
      <button type="button" data-set-pill="ALL"
        class="px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition ${isAll ? 'bg-[#c9a24b] text-[#0a0d12] border-[#c9a24b]' : 'bg-[#0d121b] text-slate-300 border-slate-800 hover:border-slate-600'}">
        Todos
      </button>`;

    vis.forEach(s => {
      const active = ui.selectedSet === s.id;
      html += `
        <button type="button" data-set-pill="${escapeHtml(s.id)}"
          class="px-2.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 border flex items-center gap-1.5 transition ${active ? 'bg-[#c9a24b]/20 text-[#e0bc68] border-[#c9a24b]' : 'bg-[#0d121b] text-slate-300 border-slate-800 hover:border-slate-600'}">
          <span class="w-4 h-4 flex items-center">${DATA.getIcon(s.icon, 'w-4 h-4')}</span>
          <span>${escapeHtml(s.code)}</span>
        </button>`;
    });

    html += `
      <button type="button" id="pill-add-set-btn"
        class="px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 border border-dashed border-[#c9a24b]/45 text-[#e0bc68] hover:bg-[#c9a24b]/10 transition">
        + Set
      </button>`;

    wrap.innerHTML = html;
    wrap.querySelectorAll('[data-set-pill]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (ui.selectedSet !== btn.dataset.setPill) pushNavHistory();
        ui.selectedSet = btn.dataset.setPill;
        if (ui.selectedSet !== 'ALL') {
          const s = getSetById(ui.selectedSet);
          if (s?.tcgdexId) ENG.hydrateSetFromTCGdex(s).then(() => renderCardsView());
        }
        updateBackButton();
        renderCardsView();
      });
    });
    document.getElementById('pill-add-set-btn')?.addEventListener('click', openAddSetModal);
  }

  function buildCardEntriesForCurrentView() {
    const visibleSets = getVisibleSets();
    const targetSets = ui.selectedSet === 'ALL' ? visibleSets : visibleSets.filter(s => s.id === ui.selectedSet);
    const entries = [];

    if (ui.ownFilter === 'all' && ui.selectedSet !== 'ALL' && targetSets.length === 1) {
      const s = targetSets[0];
      const start = s.numOffset || 1;
      const total = s.total || 0;
      const seen = new Set();

      for (let i = 0; i < total; i++) {
        const num = start + i;
        const key = `${s.id}-${num}`;
        seen.add(key);
        entries.push({ set: s, num, card: state.cards[key] || DATA.mkCard(s.id, num) });
      }
      Object.values(state.cards).forEach(c => {
        const key = `${c.set}-${c.num}`;
        if (c.set === s.id && !seen.has(key) && cardTotal(c) > 0) entries.push({ set: s, num: c.num, card: c });
      });
    } else if (ui.ownFilter === 'all' && ui.selectedSet === 'ALL') {
      const seen = new Set();
      Object.values(state.cards).forEach(c => {
        if (cardTotal(c) > 0) {
          const s = getSetById(c.set);
          if (s) {
            seen.add(`${c.set}-${c.num}`);
            entries.push({ set: s, num: c.num, card: c });
          }
        }
      });
      targetSets.forEach(s => {
        const start = s.numOffset || 1;
        const cap = Math.min(s.total || 0, 200);
        for (let i = 0; i < cap; i++) {
          const num = start + i;
          const key = `${s.id}-${num}`;
          if (!seen.has(key)) entries.push({ set: s, num, card: DATA.mkCard(s.id, num) });
        }
      });
    } else {
      const allowedIds = new Set(targetSets.map(s => s.id));
      Object.values(state.cards).forEach(c => {
        if (!allowedIds.has(c.set)) return;
        const qty = cardTotal(c);
        if (qty <= 0) return;
        if (ui.ownFilter === 'hits' && !(c.hit > 0 || c.promo > 0)) return;
        const s = getSetById(c.set);
        if (s) entries.push({ set: s, num: c.num, card: c });
      });
    }

    const q = ui.search.trim().toLowerCase();
    let filtered = entries;
    if (q) {
      filtered = entries.filter(e => {
        const name = getCardName(e.set.id, e.num).toLowerCase();
        const code = `${e.set.code} ${e.num} #${ENG.padNum(e.num)}`.toLowerCase();
        return name.includes(q) || code.includes(q);
      });
    }
    if (ui.sort === 'dupes') filtered = filtered.filter(e => cardTotal(e.card) >= 2);

    filtered.sort((a, b) => {
      if (ui.sort === 'value') return getUnitUsd(b.card) - getUnitUsd(a.card);
      if (ui.sort === 'hits') {
        const ha = (a.card.hit || 0) * 3 + (a.card.promo || 0) * 2 + (a.card.reverse || 0);
        const hb = (b.card.hit || 0) * 3 + (b.card.promo || 0) * 2 + (b.card.reverse || 0);
        if (hb !== ha) return hb - ha;
        return getUnitUsd(b.card) - getUnitUsd(a.card);
      }
      if (ui.sort === 'dupes') return cardTotal(b.card) - cardTotal(a.card);
      if (a.set.id !== b.set.id) return a.set.id.localeCompare(b.set.id);
      return String(a.num).localeCompare(String(b.num), undefined, { numeric: true });
    });

    return filtered;
  }

  function renderCardsView() {
    renderSetFilterPills();

    document.querySelectorAll('.grid-col-btn').forEach(btn => {
      const active = Number(btn.dataset.gridCols) === state.gridCols && !ui.binderMode;
      btn.className = `grid-col-btn px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition ${active ? 'bg-[#c9a24b] text-[#0a0d12]' : 'text-slate-400 hover:text-white'}`;
    });

    const bBtn = document.getElementById('btn-toggle-binder');
    bBtn.textContent = ui.binderMode ? 'Salir Carpeta' : 'Carpeta 3×3';
    bBtn.className = `px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${ui.binderMode ? 'bg-[#c9a24b] border-[#c9a24b] text-[#0a0d12] font-bold' : 'border-slate-700/80 bg-[#141a26] text-slate-300 hover:text-white'}`;

    const filterDrawer = document.getElementById('cards-filter-drawer');
    document.getElementById('btn-toggle-filters').classList.toggle('hidden', ui.binderMode);
    filterDrawer.classList.toggle('hidden', ui.binderMode);

    document.querySelectorAll('.own-filter-btn').forEach(btn => {
      const active = btn.dataset.ownFilter === ui.ownFilter;
      btn.className = `own-filter-btn px-3 py-1 rounded-lg text-xs font-semibold transition ${active ? 'bg-[#c9a24b] text-[#0a0d12]' : 'text-slate-400 hover:text-white'}`;
    });

    const sortLabels = { num: '# Número', value: 'Mayor $', hits: 'Hits', dupes: 'Repetidas' };
    document.getElementById('sort-menu-label').textContent = sortLabels[ui.sort] || '# Número';
    document.querySelectorAll('.sort-opt').forEach(opt => {
      const active = opt.dataset.sort === ui.sort;
      opt.classList.toggle('bg-[#c9a24b]/15', active);
      opt.classList.toggle('text-[#e0bc68]', active);
      opt.querySelector('.sort-check').textContent = active ? '✓' : '';
    });

    const activeSetObj = ui.selectedSet === 'ALL' ? null : getSetById(ui.selectedSet);
    document.getElementById('active-set-subtitle').textContent = ui.binderMode
      ? 'Modo Álbum 9 bolsillos'
      : (activeSetObj ? activeSetObj.name : 'Todas las colecciones');

    const gridWrap = document.getElementById('cards-grid-container');
    const binderWrap = document.getElementById('binder-view-container');

    if (ui.binderMode) {
      gridWrap.classList.add('hidden');
      binderWrap.classList.remove('hidden');
      renderBinderView();
      return;
    }

    binderWrap.classList.add('hidden');
    gridWrap.classList.remove('hidden');
    gridWrap.className = `cards-grid cols-${state.gridCols}`;

    const list = buildCardEntriesForCurrentView();
    const totalCopies = list.reduce((s, e) => s + cardTotal(e.card), 0);
    document.getElementById('cards-count-badge').textContent =
      ui.ownFilter === 'all' ? `${list.length} casillas` : `${totalCopies} cartas · ${list.length} únicas`;

    if (!list.length) {
      gridWrap.innerHTML = `
        <div class="col-span-full panel rounded-2xl p-8 text-center space-y-2">
          <div class="text-sm font-bold text-slate-200">No hay cartas con este filtro</div>
          <p class="text-xs text-slate-400">Usa el botón dorado <strong>Escanear</strong> arriba para sumar cartas a esta bóveda o cambia a "Todas".</p>
        </div>`;
      return;
    }

    gridWrap.innerHTML = '';
    const frag = document.createDocumentFragment();

    list.forEach(({ set, num, card }) => {
      const qty = cardTotal(card);
      const owned = qty > 0;
      const imgs = ENG.getCardImageSources(set, num, card);
      const name = getCardName(set.id, num);
      const usd = getUnitUsd(card);

      let glowCls = 'border-slate-800/90';
      if (owned) {
        if (card.hit > 0) glowCls = 'glow-hit';
        else if (card.promo > 0) glowCls = 'glow-promo';
        else if (card.reverse > 0) glowCls = 'glow-reverse';
      }

      const tile = document.createElement('div');
      tile.className = `card-tile card-press-zone rounded-2xl overflow-hidden bg-[#121824] border ${glowCls} cursor-pointer flex flex-col`;

      const badgeQty = owned
        ? `<span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[#0a0d12]/85 border border-[#c9a24b]/45 text-[10px] font-mono font-bold text-[#e0bc68]">×${qty}</span>`
        : '';

      const pills = [];
      if (card.hit > 0) pills.push(`<span class="px-1 py-0.5 rounded bg-[#c9a24b]/20 text-[#e0bc68] text-[9px] font-mono">HIT</span>`);
      if (card.promo > 0) pills.push(`<span class="px-1 py-0.5 rounded bg-[#9d7bc4]/20 text-[#c9b0eb] text-[9px] font-mono">PROMO</span>`);
      if (card.reverse > 0) pills.push(`<span class="px-1 py-0.5 rounded bg-[#5b8fb9]/20 text-[#8ec1e8] text-[9px] font-mono">REV</span>`);

      tile.innerHTML = `
        <div class="relative card-aspect bg-[#0b0f17] overflow-hidden">
          <img src="${imgs.thumb}" alt="${escapeHtml(name)}" loading="lazy"
            class="w-full h-full object-cover ${owned ? '' : 'card-missing-art'}" />
          <span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[#0a0d12]/80 text-[9px] font-mono text-slate-300">${escapeHtml(set.code)} ${ENG.padNum(num)}</span>
          ${badgeQty}
        </div>
        <div class="p-2 flex flex-col gap-0.5 bg-[#121824]">
          <div class="card-name-txt text-xs font-bold text-slate-100 truncate">${escapeHtml(name)}</div>
          <div class="card-meta-sub flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>$${usd.toFixed(2)}</span>
            <span>${escapeHtml(card.lang || 'EN')}</span>
          </div>
          ${pills.length ? `<div class="card-pills-row flex items-center gap-1 pt-0.5">${pills.join('')}</div>` : ''}
        </div>`;

      const imgEl = tile.querySelector('img');
      imgEl.onerror = () => { imgEl.onerror = null; imgEl.src = imgs.fallback; };

      bindCardInteractions(tile, set.id, num);
      frag.appendChild(tile);
    });

    gridWrap.appendChild(frag);
  }

  // =========================================================================
  // 6. CARPETA LIBRE 3×3
  // =========================================================================
  function getAllBinderPlacedKeys() {
    const used = new Set();
    (state.binderPages || []).forEach(p => (p || []).forEach(k => { if (k) used.add(k); }));
    return used;
  }

  function renderBinderView() {
    if (!state.binderPages.length) state.binderPages = [Array(9).fill(null)];
    ui.binderPage = Math.max(0, Math.min(ui.binderPage, state.binderPages.length - 1));

    document.getElementById('binder-page-label').textContent = `Página ${ui.binderPage + 1} / ${state.binderPages.length}`;
    const grid = document.getElementById('binder-page-grid');
    grid.innerHTML = '';

    const page = state.binderPages[ui.binderPage];
    page.forEach((slotKey, idx) => {
      const cell = document.createElement('div');
      if (slotKey && state.cards[slotKey] && cardTotal(state.cards[slotKey]) > 0) {
        const c = state.cards[slotKey];
        const s = getSetById(c.set);
        const imgs = ENG.getCardImageSources(s, c.num, c);
        cell.className = 'card-press-zone card-aspect rounded-xl overflow-hidden border border-[#c9a24b]/45 relative bg-[#0a0d12] cursor-pointer';
        cell.innerHTML = `
          <img src="${imgs.thumb}" alt="${escapeHtml(getCardName(c.set, c.num))}" class="w-full h-full object-cover" />
          <button type="button" data-clear-slot="${idx}" title="Quitar de este bolsillo"
            class="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/80 border border-slate-700 text-[11px] text-slate-200 hover:text-red-300 flex items-center justify-center z-10">✕</button>
          <span class="absolute bottom-1 left-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-slate-200 truncate text-center">${escapeHtml(getCardName(c.set, c.num))}</span>`;
        const img = cell.querySelector('img');
        img.onerror = () => { img.onerror = null; img.src = imgs.fallback; };
        cell.querySelector('[data-clear-slot]').addEventListener('click', (e) => {
          e.stopPropagation();
          state.binderPages[ui.binderPage][idx] = null;
          saveState();
          renderBinderView();
        });
        bindCardInteractions(cell, c.set, c.num);
      } else {
        cell.className = 'card-aspect rounded-xl border border-dashed border-slate-700/80 hover:border-[#c9a24b] bg-[#0d121b]/65 hover:bg-[#c9a24b]/5 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-[#e0bc68] text-[10px] font-mono p-2 text-center cursor-pointer transition active:scale-95';
        cell.innerHTML = `
          <span class="w-8 h-8 rounded-full bg-[#141a26] border border-slate-700 flex items-center justify-center text-base font-bold text-[#e0bc68]">+</span>
          <span>Espacio ${idx + 1}</span>`;
        cell.addEventListener('click', () => openBinderPicker(idx));
      }
      grid.appendChild(cell);
    });
  }

  function openBinderPicker(slotIdx) {
    ui.binderTargetSlot = slotIdx;
    document.getElementById('binder-picker-title').textContent = `Elegir carta · Pág. ${ui.binderPage + 1} · Espacio ${slotIdx + 1}`;
    document.getElementById('binder-picker-search').value = '';
    renderBinderPickerGrid('');
    document.getElementById('modal-binder-picker').classList.remove('hidden');
  }

  function renderBinderPickerGrid(query) {
    const q = query.trim().toLowerCase();
    const placed = getAllBinderPlacedKeys();
    const owned = Object.values(state.cards)
      .filter(c => cardTotal(c) > 0)
      .filter(c => {
        if (!q) return true;
        const name = getCardName(c.set, c.num).toLowerCase();
        const code = `${c.set} ${c.num} #${ENG.padNum(c.num)}`.toLowerCase();
        return name.includes(q) || code.includes(q);
      })
      .sort((a, b) => getUnitUsd(b) - getUnitUsd(a));

    const grid = document.getElementById('binder-picker-grid');
    if (!owned.length) {
      grid.innerHTML = `<div class="col-span-3 text-center text-xs text-slate-400 py-6">No se encontraron cartas en esta bóveda</div>`;
      return;
    }

    grid.innerHTML = '';
    owned.forEach(c => {
      const key = `${c.set}-${c.num}`;
      const s = getSetById(c.set);
      const imgs = ENG.getCardImageSources(s, c.num, c);
      const isPlaced = placed.has(key);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = `rounded-xl overflow-hidden bg-[#0d121b] border ${isPlaced ? 'border-[#4f9d7a]/60' : 'border-slate-800 hover:border-[#c9a24b]'} text-left flex flex-col transition active:scale-95`;
      item.innerHTML = `
        <div class="relative card-aspect w-full bg-[#080b10]">
          <img src="${imgs.thumb}" alt="${escapeHtml(getCardName(c.set, c.num))}" loading="lazy" class="w-full h-full object-cover" />
          ${isPlaced ? `<span class="absolute top-1 right-1 px-1 py-0.5 rounded bg-[#4f9d7a]/90 text-[8px] font-mono font-bold text-white">EN CARPETA</span>` : ''}
        </div>
        <div class="p-1.5">
          <div class="text-[10px] font-bold text-slate-100 truncate">${escapeHtml(getCardName(c.set, c.num))}</div>
          <div class="text-[9px] font-mono text-[#e0bc68]">${escapeHtml(s?.code || c.set)} · $${getUnitUsd(c).toFixed(2)}</div>
        </div>`;

      const img = item.querySelector('img');
      img.onerror = () => { img.onerror = null; img.src = imgs.fallback; };
      item.addEventListener('click', () => {
        if (ui.binderTargetSlot === null) return;
        state.binderPages[ui.binderPage][ui.binderTargetSlot] = key;
        saveState();
        document.getElementById('modal-binder-picker').classList.add('hidden');
        renderBinderView();
        showToast(`${getCardName(c.set, c.num)} colocada en Espacio ${ui.binderTargetSlot + 1}`);
      });
      grid.appendChild(item);
    });
  }

  function autofillCurrentBinderPage() {
    const page = state.binderPages[ui.binderPage];
    const used = getAllBinderPlacedKeys();
    const candidates = Object.values(state.cards)
      .filter(c => cardTotal(c) > 0 && !used.has(`${c.set}-${c.num}`))
      .sort((a, b) => {
        const scoreA = (a.hit > 0 ? 1000 : 0) + (a.promo > 0 ? 500 : 0) + getUnitUsd(a);
        const scoreB = (b.hit > 0 ? 1000 : 0) + (b.promo > 0 ? 500 : 0) + getUnitUsd(b);
        return scoreB - scoreA;
      });

    let added = 0;
    for (let i = 0; i < 9 && candidates.length; i++) {
      if (!page[i]) {
        const next = candidates.shift();
        page[i] = `${next.set}-${next.num}`;
        added++;
      }
    }
    if (added > 0) {
      saveState();
      renderBinderView();
      showToast(`${added} cartas colocadas en tu página ${ui.binderPage + 1}`);
    } else {
      showToast('Esta página ya está llena o no quedan cartas libres');
    }
  }

  // =========================================================================
  // 7. RENDER VISTA 2: BÓVEDA
  // =========================================================================
  function renderVaultView() {
    const owned = Object.values(state.cards).filter(c => cardTotal(c) > 0);
    const totalCopies = owned.reduce((s, c) => s + cardTotal(c), 0);
    const totalHits = owned.reduce((s, c) => s + (c.hit || 0) + (c.promo || 0), 0);
    const totalUsd = getPortfolioTotalUsd();
    const totalEur = totalUsd / state.eurToUsd;
    const totalHuf = totalEur / DATA.RATE_EUR;
    const totalClp = totalHuf * DATA.RATE_CLP;
    const spentFt = state.boxes.reduce((s, b) => s + (Number(b.priceFt) || 0), 0);

    document.getElementById('vault-total-usd').textContent = `$${totalUsd.toFixed(2)} USD`;
    document.getElementById('vault-total-multi').textContent =
      `${totalEur.toFixed(2)} € · ${Math.round(totalHuf).toLocaleString('es-CL')} Ft · $${Math.round(totalClp).toLocaleString('es-CL')} CLP`;
    document.getElementById('vault-stat-copies').textContent = totalCopies;
    document.getElementById('vault-stat-hits').textContent = totalHits;
    document.getElementById('vault-stat-spent').textContent = `${spentFt.toLocaleString('es-CL')} Ft`;

    const top10 = [...owned].sort((a, b) => getUnitUsd(b) - getUnitUsd(a)).slice(0, 10);
    const carousel = document.getElementById('vault-top10-carousel');
    if (!top10.length) {
      carousel.innerHTML = `<div class="panel rounded-2xl p-5 text-xs text-slate-400 w-full text-center">Escanea o agrega cartas para construir tu Top 10</div>`;
    } else {
      carousel.innerHTML = '';
      top10.forEach((c, idx) => {
        const s = getSetById(c.set);
        const imgs = ENG.getCardImageSources(s, c.num, c);
        const usd = getUnitUsd(c);
        const cardEl = document.createElement('div');
        cardEl.className = 'card-press-zone shrink-0 w-32 sm:w-36 rounded-2xl overflow-hidden bg-[#141a26] border border-[#c9a24b]/35 cursor-pointer flex flex-col';
        cardEl.innerHTML = `
          <div class="relative card-aspect bg-[#0b0f17]">
            <img src="${imgs.thumb}" alt="${escapeHtml(getCardName(c.set, c.num))}" class="w-full h-full object-cover" />
            <span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[#c9a24b] text-[#0a0d12] text-[10px] font-mono font-extrabold">#${idx + 1}</span>
          </div>
          <div class="p-2 bg-[#141a26]">
            <div class="text-[11px] font-bold text-slate-100 truncate">${escapeHtml(getCardName(c.set, c.num))}</div>
            <div class="flex items-center justify-between text-[10px] font-mono mt-0.5">
              <span class="text-slate-400">${escapeHtml(s?.code || c.set)}</span>
              <span class="text-[#e0bc68] font-bold">$${usd.toFixed(2)}</span>
            </div>
          </div>`;
        const img = cardEl.querySelector('img');
        img.onerror = () => { img.onerror = null; img.src = imgs.fallback; };
        bindCardInteractions(cardEl, c.set, c.num);
        carousel.appendChild(cardEl);
      });
    }

    const visibleSets = getVisibleSets();
    const groups = {};
    visibleSets.forEach(s => {
      const g = s.group || 'custom';
      if (!groups[g]) groups[g] = [];
      groups[g].push(s);
    });

    const container = document.getElementById('vault-collections-container');
    container.innerHTML = '';

    const groupOrder = ['30th', 'mega', 'custom', 'other'].filter(g => groups[g]?.length);
    const anyExpanded = groupOrder.some(g => !state.collapsedGroups[g]);
    document.getElementById('btn-toggle-all-accordions').textContent = anyExpanded ? 'Minimizar' : 'Expandir';

    groupOrder.forEach(gKey => {
      const meta = DATA.GROUP_META[gKey] || { title: gKey, icon: 'pokeball' };
      const setsInGroup = groups[gKey];
      const collapsed = !!state.collapsedGroups[gKey];

      let groupCopies = 0;
      let groupUsd = 0;
      setsInGroup.forEach(s => {
        Object.values(state.cards).forEach(c => {
          if (c.set === s.id) {
            const q = cardTotal(c);
            groupCopies += q;
            groupUsd += getUnitUsd(c) * q;
          }
        });
      });

      const block = document.createElement('div');
      block.className = `panel rounded-2xl overflow-hidden ${collapsed ? 'accordion-collapsed' : ''}`;
      block.innerHTML = `
        <button type="button" data-toggle-group="${gKey}"
          class="w-full px-3.5 py-3 flex items-center justify-between gap-2 hover:bg-white/[0.02] transition">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-[#0d121b] border border-slate-800 flex items-center justify-center shrink-0">
              ${DATA.getIcon(meta.icon, 'w-5 h-5')}
            </div>
            <div class="text-left min-w-0">
              <div class="text-xs sm:text-sm font-bold text-slate-100 truncate">${escapeHtml(meta.title)}</div>
              <div class="text-[10px] font-mono text-slate-400">${setsInGroup.length} colecciones · ${groupCopies} cartas · $${groupUsd.toFixed(2)}</div>
            </div>
          </div>
          <svg class="accordion-chevron w-4 h-4 text-slate-400 shrink-0" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
          </svg>
        </button>
        <div class="${collapsed ? 'hidden' : 'grid'} grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 pt-0" data-group-body="${gKey}"></div>`;

      block.querySelector('[data-toggle-group]').addEventListener('click', () => {
        state.collapsedGroups[gKey] = !state.collapsedGroups[gKey];
        saveState();
        renderVaultView();
      });

      const body = block.querySelector(`[data-group-body="${gKey}"]`);
      setsInGroup.forEach(s => {
        const setCards = Object.values(state.cards).filter(c => c.set === s.id && cardTotal(c) > 0);
        const unique = setCards.length;
        const copies = setCards.reduce((acc, c) => acc + cardTotal(c), 0);
        const valUsd = setCards.reduce((acc, c) => acc + getUnitUsd(c) * cardTotal(c), 0);
        const pct = s.total > 0 ? Math.min(100, Math.round((unique / s.total) * 100)) : (unique > 0 ? 100 : 0);

        const row = document.createElement('div');
        row.className = 'rounded-xl bg-[#0d121b] border border-slate-800/90 hover:border-[#c9a24b]/50 p-3 flex flex-col gap-2 cursor-pointer transition';
        row.innerHTML = `
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-10 h-10 rounded-xl bg-[#141a26] border border-slate-700/70 flex items-center justify-center shrink-0">
                ${DATA.getIcon(s.icon, 'w-7 h-7')}
              </div>
              <div class="min-w-0">
                <div class="text-xs font-bold text-slate-100 truncate">${escapeHtml(s.name)}</div>
                <div class="text-[10px] text-slate-400 truncate">${escapeHtml(s.subtitle || s.code)}</div>
              </div>
            </div>
            <button type="button" data-hide-set="${escapeHtml(s.id)}" title="Ocultar colección"
              class="w-6 h-6 rounded-lg text-slate-500 hover:text-red-300 hover:bg-red-950/40 text-xs flex items-center justify-center shrink-0">✕</button>
          </div>
          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10px] font-mono">
              <span class="text-slate-400">${unique}${s.total ? '/' + s.total : ''} únicas · ${copies} físicas</span>
              <span class="text-[#e0bc68] font-bold">$${valUsd.toFixed(2)}</span>
            </div>
            <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div class="h-full rounded-full bg-gradient-to-r from-[#c9a24b] to-[#e0bc68]" style="width:${pct}%"></div>
            </div>
          </div>`;

        row.addEventListener('click', () => {
          pushNavHistory();
          ui.selectedSet = s.id;
          ui.ownFilter = unique > 0 ? 'owned' : 'all';
          ui.binderMode = false;
          switchTab('cards', false);
        });

        row.querySelector('[data-hide-set]').addEventListener('click', (e) => {
          e.stopPropagation();
          if (copies > 0) {
            showToast(`Tienes ${copies} cartas en ${s.code}. Ponlas en 0 primero para ocultarla.`);
            return;
          }
          state.activeSets = state.activeSets.filter(id => id !== s.id);
          if (ui.selectedSet === s.id) ui.selectedSet = 'ALL';
          saveState();
          renderVaultView();
          showToast(`Colección ${s.name} ocultada de esta bóveda`);
        });

        body.appendChild(row);
      });

      container.appendChild(block);
    });
  }

  // =========================================================================
  // 8. RENDER VISTA 3: CAJAS
  // =========================================================================
  function renderBoxesView() {
    const totalFt = state.boxes.reduce((s, b) => s + (Number(b.priceFt) || 0), 0);
    const totalPacks = state.boxes.reduce((s, b) => s + (Number(b.packs) || 0), 0);
    const eur = totalFt * DATA.RATE_EUR;
    const clp = totalFt * DATA.RATE_CLP;

    document.getElementById('boxes-total-ft').textContent = `${totalFt.toLocaleString('es-CL')} Ft`;
    document.getElementById('boxes-total-sub').textContent = `${eur.toFixed(2)} € · $${Math.round(clp).toLocaleString('es-CL')} CLP · ${totalPacks} sobres`;

    const wrap = document.getElementById('boxes-list-container');
    wrap.innerHTML = '';

    if (!state.boxes.length) {
      wrap.innerHTML = `<div class="col-span-full panel rounded-2xl p-8 text-center text-xs text-slate-400">Aún no hay cajas registradas en esta bóveda.</div>`;
      return;
    }

    state.boxes.forEach(b => {
      const isOpen = b.status === 'Abierto';
      const el = document.createElement('div');
      el.className = 'panel rounded-2xl p-4 flex flex-col justify-between gap-3';
      el.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h4 class="text-sm font-bold text-slate-100">${escapeHtml(b.name)}</h4>
            <p class="text-xs text-slate-400 mt-0.5">${escapeHtml(b.detail || '')}</p>
          </div>
          <button type="button" data-toggle-box="${b.id}"
            class="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${isOpen ? 'bg-[#4f9d7a]/15 text-[#7cd4aa] border-[#4f9d7a]/40' : 'bg-[#c9a24b]/15 text-[#e0bc68] border-[#c9a24b]/40'}">
            ${escapeHtml(b.status)}
          </button>
        </div>
        <div class="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs font-mono">
          <span class="text-slate-300 font-bold">${Number(b.priceFt || 0).toLocaleString('es-CL')} Ft <span class="text-slate-500 font-normal">(${(Number(b.priceFt || 0) * DATA.RATE_EUR).toFixed(1)} €)</span></span>
          <div class="flex items-center gap-2">
            <span class="text-slate-400">${b.packs} sobres</span>
            <button type="button" data-del-box="${b.id}" class="text-slate-500 hover:text-red-400">✕</button>
          </div>
        </div>`;

      el.querySelector('[data-toggle-box]').addEventListener('click', () => {
        b.status = b.status === 'Abierto' ? 'Por abrir' : 'Abierto';
        saveState();
        renderBoxesView();
      });
      el.querySelector('[data-del-box]').addEventListener('click', () => {
        if (!confirm(`¿Eliminar "${b.name}"?`)) return;
        state.boxes = state.boxes.filter(x => x.id !== b.id);
        saveState();
        renderBoxesView();
        renderVaultView();
      });
      wrap.appendChild(el);
    });
  }

  // =========================================================================
  // 9. INSPECTOR 3D DE CARTA
  // =========================================================================
  function openInspector(setId, num) {
    const key = `${setId}-${num}`;
    ui.inspectorKey = key;
    const s = getSetById(setId);
    const c = state.cards[key] || DATA.mkCard(setId, num);
    const imgs = ENG.getCardImageSources(s, num, c);

    document.getElementById('insp-set-tag').textContent = `${s?.name || setId} · ${formatNum(setId, num)}`;
    document.getElementById('insp-title').textContent = getCardName(setId, num);
    document.getElementById('insp-rarity').textContent = getCardRarity(setId, num);

    const imgEl = document.getElementById('insp-img');
    imgEl.onerror = () => { imgEl.onerror = null; imgEl.src = imgs.fallback; };
    imgEl.src = imgs.hd;

    document.getElementById('insp-lang').value = c.lang || 'EN';
    document.getElementById('insp-cond').value = c.cond || 'NM';
    document.getElementById('insp-notes').value = c.notes || '';
    document.getElementById('insp-manual-usd').value = c.manualUsd ?? '';
    document.getElementById('insp-ai-grade-box').classList.add('hidden');

    renderInspectorPrices(c, s);
    renderInspectorVariants(setId, num);
    document.getElementById('modal-inspector').classList.remove('hidden');

    if (s?.tcgdexId) {
      ENG.fetchLiveCardPrice(s, num, state.eurToUsd, false).then((live) => {
        if (live && ui.inspectorKey === key) renderInspectorPrices(state.cards[key] || c, s);
      });
    }
  }

  function renderInspectorPrices(c, s) {
    const p = ENG.getThreeMarketPrices(c, s, state.eurToUsd);
    document.getElementById('insp-p-tcg').textContent = `$${p.tcgplayerUsd.toFixed(2)}`;
    document.getElementById('insp-p-cm').textContent = `${p.cardmarketEur.toFixed(2)} €`;
    document.getElementById('insp-p-ebay').textContent = `$${p.ebayRefUsd.toFixed(2)}`;
    document.getElementById('insp-price-source').textContent = p.sourceLabel;
  }

  function ensureCardInState(setId, num) {
    const key = `${setId}-${num}`;
    if (!state.cards[key]) state.cards[key] = DATA.mkCard(setId, num);
    return state.cards[key];
  }

  function renderInspectorVariants(setId, num) {
    const key = `${setId}-${num}`;
    const c = state.cards[key] || DATA.mkCard(setId, num);
    const defs = [
      { field: 'normal',  label: 'Normal',       color: 'text-slate-200' },
      { field: 'reverse', label: 'Reverse Holo', color: 'text-[#8ec1e8]' },
      { field: 'hit',     label: 'Hit / Holo',   color: 'text-[#e0bc68]' },
      { field: 'promo',   label: 'Promo',        color: 'text-[#c9b0eb]' }
    ];

    const grid = document.getElementById('insp-variants-grid');
    grid.innerHTML = defs.map(d => `
      <div class="rounded-xl bg-[#0d121b] border border-slate-800 p-2.5 flex items-center justify-between">
        <span class="text-xs font-semibold ${d.color}">${d.label}</span>
        <div class="flex items-center gap-1.5">
          <button type="button" data-var-step="${d.field}" data-delta="-1" class="w-7 h-7 rounded-lg bg-[#161c28] border border-slate-700 text-xs font-bold">−</button>
          <span class="w-5 text-center text-xs font-mono font-bold text-white">${c[d.field] || 0}</span>
          <button type="button" data-var-step="${d.field}" data-delta="1" class="w-7 h-7 rounded-lg bg-[#c9a24b]/20 border border-[#c9a24b]/40 text-[#e0bc68] text-xs font-bold">+</button>
        </div>
      </div>`).join('');

    grid.querySelectorAll('[data-var-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = ensureCardInState(setId, num);
        const f = btn.dataset.varStep;
        card[f] = Math.max(0, (Number(card[f]) || 0) + Number(btn.dataset.delta));
        if (cardTotal(card) > 0) activateSet(setId);
        saveState();
        renderInspectorVariants(setId, num);
        renderInspectorPrices(card, getSetById(setId));
        renderAllViews();
      });
    });
  }

  const holoCard = document.getElementById('insp-holo-card');
  holoCard.addEventListener('pointermove', (e) => {
    const r = holoCard.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    holoCard.classList.add('touching');
    holoCard.style.setProperty('--mx', `${px * 100}%`);
    holoCard.style.setProperty('--my', `${py * 100}%`);
    holoCard.style.transform = `rotateX(${(0.5 - py) * 18}deg) rotateY(${(px - 0.5) * 18}deg)`;
  });
  const resetHolo = () => { holoCard.classList.remove('touching'); holoCard.style.transform = 'rotateX(0) rotateY(0)'; };
  holoCard.addEventListener('pointerleave', resetHolo);
  holoCard.addEventListener('pointerup', resetHolo);

  // =========================================================================
  // 10. ESCÁNER IA
  // =========================================================================
  function stopCamera() {
    if (ui.scanStream) {
      ui.scanStream.getTracks().forEach(t => t.stop());
      ui.scanStream = null;
    }
    document.getElementById('scan-video').classList.add('hidden');
    document.getElementById('btn-scan-capture').classList.add('hidden');
  }

  function setScanMode(mode) {
    ui.scanMode = mode;
    document.querySelectorAll('.scan-mode-btn').forEach(b => {
      const active = b.dataset.scanMode === mode;
      b.className = `scan-mode-btn py-2 rounded-lg text-xs font-bold transition ${active ? 'bg-[#c9a24b] text-[#0a0d12]' : 'text-slate-400 hover:text-white'}`;
    });

    const aiPanel = document.getElementById('scan-ai-panel');
    const manForm = document.getElementById('scan-manual-form');
    document.getElementById('scan-result-box').classList.add('hidden');
    document.getElementById('scan-status').classList.add('hidden');

    if (mode === 'manual') {
      stopCamera();
      aiPanel.classList.add('hidden');
      manForm.classList.remove('hidden');
      document.getElementById('man-set').innerHTML = getAllSets().map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`).join('');
    } else {
      manForm.classList.add('hidden');
      aiPanel.classList.remove('hidden');
      document.getElementById('scan-placeholder-text').textContent =
        mode === 'box'
          ? 'Saca una foto a la caja o producto sellado para conocer su precio y agregarla'
          : 'Saca una foto a cualquier carta Pokémon (si es de un set nuevo, se agrega solo)';
    }
  }

  async function processScanImage(dataUrl) {
    ui.scanDataUrl = dataUrl;
    const prev = document.getElementById('scan-preview-img');
    prev.src = dataUrl;
    prev.classList.remove('hidden');
    document.getElementById('scan-placeholder').classList.add('hidden');
    document.getElementById('scan-video').classList.add('hidden');
    document.getElementById('btn-scan-capture').classList.add('hidden');

    const laser = document.getElementById('scan-laser');
    const status = document.getElementById('scan-status');
    const resBox = document.getElementById('scan-result-box');

    laser.classList.remove('hidden');
    status.classList.remove('hidden');
    resBox.classList.add('hidden');
    status.textContent = ui.scanMode === 'box' ? 'Analizando caja y precio de mercado...' : 'Identificando carta y colección...';

    try {
      if (ui.scanMode === 'box') {
        const res = await ENG.scanBoxWithAI(deviceCfg.geminiKey, dataUrl);
        laser.classList.add('hidden');
        status.classList.add('hidden');
        const priceFt = Number(res.estimatedMarketHuf) || Math.round((Number(res.estimatedMarketEur) || (Number(res.estimatedMarketUsd || 40) / state.eurToUsd)) / DATA.RATE_EUR);
        resBox.classList.remove('hidden');
        resBox.innerHTML = `
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] font-mono text-[#e0bc68] uppercase">Producto detectado (${escapeHtml(res.confidence || 'alta')})</div>
                <div class="text-sm font-extrabold text-white">${escapeHtml(res.productName)}</div>
                <div class="text-xs text-slate-400">${escapeHtml(res.setName || '')} · ${res.packs || 0} sobres</div>
              </div>
              <div class="text-right font-mono">
                <div class="text-sm font-extrabold text-[#e0bc68]">~$${Number(res.estimatedMarketUsd || 0).toFixed(0)} USD</div>
                <div class="text-[10px] text-slate-400">~${priceFt.toLocaleString('es-CL')} Ft</div>
              </div>
            </div>
            <p class="text-xs text-slate-300 bg-[#141a26] rounded-xl p-2.5">${escapeHtml(res.verdict || res.promosIncluded || '')}</p>
            <button id="btn-confirm-scan-box" type="button" class="w-full h-10 rounded-xl bg-[#c9a24b] text-[#0a0d12] text-xs font-extrabold">
              Guardar en ${escapeHtml(activeVault?.label || 'Bóveda')}
            </button>
          </div>`;

        document.getElementById('btn-confirm-scan-box').addEventListener('click', async () => {
          const resolved = await ENG.resolveOrCreateSetForScan({ setCode: res.setCode, setName: res.setName, setTotal: 120 }, getAllSets());
          activateSet(resolved.set);
          state.boxes.unshift({
            id: 'b_' + Date.now(),
            name: res.productName || 'Producto sellado',
            detail: res.promosIncluded || `${res.packs || 0} sobres`,
            packs: Number(res.packs) || 0,
            priceFt,
            status: 'Por abrir',
            defaultSet: resolved.set.id
          });
          saveState();
          renderAllViews();
          closeScannerModal();
          showToast(`Caja agregada a ${activeVault?.label || 'tu bóveda'}`);
        });
      } else {
        const res = await ENG.scanCardWithAI(deviceCfg.geminiKey, dataUrl);
        const resolved = await ENG.resolveOrCreateSetForScan(res, getAllSets());
        laser.classList.add('hidden');
        status.classList.add('hidden');

        const isNewToVault = !state.activeSets.includes(resolved.set.id);
        const variantLabel = { normal: 'Normal', reverse: 'Reverse Holo', hit: 'Hit / Holo', promo: 'Promo' }[res.variant] || 'Normal';

        resBox.classList.remove('hidden');
        resBox.innerHTML = `
          <div class="space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] font-mono text-[#e0bc68] uppercase">${escapeHtml(resolved.set.code)} #${ENG.padNum(res.number)} · ${escapeHtml(res.language || 'EN')}</div>
                <div class="text-base font-extrabold text-white">${escapeHtml(res.name)}</div>
                <div class="text-xs text-slate-400">${escapeHtml(resolved.set.name)} · ${escapeHtml(res.rarity || variantLabel)}</div>
              </div>
              <div class="text-right font-mono">
                <div class="text-sm font-extrabold text-[#4f9d7a]">~$${Number(res.estimatedUsd || 0).toFixed(2)}</div>
                <div class="text-[10px] text-slate-400">${variantLabel}</div>
              </div>
            </div>
            ${isNewToVault ? `<div class="rounded-xl bg-[#c9a24b]/15 border border-[#c9a24b]/40 px-3 py-2 text-[11px] text-[#e0bc68]">✨ Colección nueva: se agregará <strong>${escapeHtml(resolved.set.name)}</strong> automáticamente.</div>` : ''}
            <label class="flex items-center gap-2 text-xs text-slate-300">
              <input id="chk-save-scan-photo" type="checkbox" class="accent-[#c9a24b]" />
              <span>Guardar mi foto como imagen de esta carta</span>
            </label>
            <button id="btn-confirm-scan-card" type="button" class="w-full h-10 rounded-xl bg-[#c9a24b] text-[#0a0d12] text-xs font-extrabold">
              Confirmar y guardar en ${escapeHtml(activeVault?.label || 'Bóveda')}
            </button>
          </div>`;

        document.getElementById('btn-confirm-scan-card').addEventListener('click', () => {
          activateSet(resolved.set);
          const cleanNum = /^\d+$/.test(String(res.number)) ? Number(res.number) : String(res.number || '1');
          const card = ensureCardInState(resolved.set.id, cleanNum);
          const v = ['normal', 'reverse', 'hit', 'promo'].includes(res.variant) ? res.variant : 'normal';
          card[v] = (Number(card[v]) || 0) + 1;
          if (res.name) card.name = res.name;
          if (res.language) card.lang = res.language;
          if (res.rarity) card.extRarity = res.rarity;
          if (res.notes && !card.notes) card.notes = res.notes;
          if (res.estimatedUsd && !DATA.KNOWN_CARDS[`${resolved.set.id}-${cleanNum}`] && !resolved.set.tcgdexId) {
            card.manualUsd = Number(res.estimatedUsd);
          }
          if (document.getElementById('chk-save-scan-photo').checked) card.customImage = ui.scanDataUrl;
          saveState();
          renderAllViews();
          closeScannerModal();
          showToast(`Guardada en ${activeVault?.label || 'Bóveda'}: ${res.name}`);
        });
      }
    } catch (err) {
      laser.classList.add('hidden');
      status.textContent = err.message || 'Error al analizar la foto';
    }
  }

  function openScannerModal(initialMode = 'card') {
    document.getElementById('modal-scanner').classList.remove('hidden');
    setScanMode(initialMode);
  }
  function closeScannerModal() {
    stopCamera();
    document.getElementById('modal-scanner').classList.add('hidden');
  }

  // =========================================================================
  // 11. MODAL AGREGAR COLECCIÓN (+) Y CALCULADORA DE INTERCAMBIO
  // =========================================================================
  let officialSetsCache = [];

  async function openAddSetModal() {
    document.getElementById('modal-add-set').classList.remove('hidden');
    renderBuiltinHiddenSets();
    const resWrap = document.getElementById('official-set-results');
    resWrap.innerHTML = `<div class="text-xs text-slate-400 py-2">Cargando catálogo oficial TCGdex...</div>`;
    officialSetsCache = await ENG.fetchAllOfficialSets();
    renderOfficialSetSearch('');
  }

  function renderBuiltinHiddenSets() {
    const activeIds = new Set(state.activeSets);
    const hidden = DATA.BUILTIN_SETS.filter(s => !activeIds.has(s.id) && s.id !== 'EXT');
    const wrap = document.getElementById('add-set-builtin-wrap');
    const list = document.getElementById('add-set-builtin-list');

    if (!hidden.length) { wrap.classList.add('hidden'); return; }
    wrap.classList.remove('hidden');
    list.innerHTML = hidden.map(s => `
      <div class="rounded-xl bg-[#0d121b] border border-slate-800 px-3 py-2 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-6 h-6 flex items-center shrink-0">${DATA.getIcon(s.icon, 'w-6 h-6')}</span>
          <div class="min-w-0">
            <div class="text-xs font-bold text-slate-100 truncate">${escapeHtml(s.name)}</div>
            <div class="text-[10px] text-slate-400 truncate">${escapeHtml(s.subtitle)}</div>
          </div>
        </div>
        <button type="button" data-enable-set="${escapeHtml(s.id)}" class="px-2.5 py-1 rounded-lg bg-[#c9a24b] text-[#0a0d12] text-[11px] font-extrabold shrink-0">+ Sumar</button>
      </div>`).join('');

    list.querySelectorAll('[data-enable-set]').forEach(b => {
      b.addEventListener('click', () => {
        activateSet(b.dataset.enableSet);
        saveState();
        renderAllViews();
        renderBuiltinHiddenSets();
        showToast('Colección agregada');
      });
    });
  }

  function renderOfficialSetSearch(query) {
    const q = query.trim().toLowerCase();
    const resWrap = document.getElementById('official-set-results');
    const matches = officialSetsCache.filter(s => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)).slice(0, 24);
    if (!matches.length) {
      resWrap.innerHTML = `<div class="text-xs text-slate-500 py-2">Sin resultados para "${escapeHtml(query)}"</div>`;
      return;
    }

    resWrap.innerHTML = matches.map(s => `
      <div class="rounded-xl bg-[#0d121b] border border-slate-800 px-3 py-2 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-xs font-bold text-slate-100 truncate">${escapeHtml(s.name)}</div>
          <div class="text-[10px] font-mono text-slate-400">${escapeHtml(s.id.toUpperCase())} · ${s.total} cartas</div>
        </div>
        <button type="button" data-add-official="${escapeHtml(s.id)}" class="px-2.5 py-1 rounded-lg bg-[#161c28] border border-[#c9a24b]/40 text-[#e0bc68] text-[11px] font-bold shrink-0">+ Agregar</button>
      </div>`).join('');

    resWrap.querySelectorAll('[data-add-official]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const off = officialSetsCache.find(x => x.id === btn.dataset.addOfficial);
        if (!off) return;
        const setObj = {
          id: off.id.toUpperCase(),
          code: off.id.toUpperCase().slice(0, 6),
          group: 'custom',
          name: off.name,
          subtitle: `Set oficial · ${off.total} cartas`,
          total: off.total || 100,
          numOffset: 1,
          accent: 'brass',
          icon: 'pokeball',
          cdn: null,
          tcgdexId: off.id,
          isCustom: true
        };
        const h = await ENG.hydrateSetFromTCGdex(setObj);
        if (h?.serieId) setObj.tcgdexSerie = h.serieId;
        activateSet(setObj);
        saveState();
        renderAllViews();
        document.getElementById('modal-add-set').classList.add('hidden');
        showToast(`Colección "${off.name}" agregada`);
      });
    });
  }

  function renderTradeModal() {
    const owned = Object.values(state.cards).filter(c => cardTotal(c) > 0).sort((a, b) => getUnitUsd(b) - getUnitUsd(a));
    document.getElementById('trade-give-select').innerHTML = `<option value="">+ Elegir carta tuya...</option>` +
      owned.map(c => `<option value="${c.set}-${c.num}">${escapeHtml(getCardName(c.set, c.num))} (${c.set} #${ENG.padNum(c.num)}) · $${getUnitUsd(c).toFixed(2)}</option>`).join('');

    const giveTotal = ui.tradeGive.reduce((s, x) => s + x.usd, 0);
    const getTotal = ui.tradeGet.reduce((s, x) => s + x.usd, 0);
    document.getElementById('trade-give-total').textContent = `$${giveTotal.toFixed(2)}`;
    document.getElementById('trade-get-total').textContent = `$${getTotal.toFixed(2)}`;

    document.getElementById('trade-give-list').innerHTML = ui.tradeGive.map((x, i) => `
      <div class="flex items-center justify-between text-xs bg-[#141a26] rounded-lg px-2.5 py-1.5">
        <span class="truncate text-slate-200">${escapeHtml(x.name)}</span>
        <span class="font-mono text-[#e0bc68] flex items-center gap-1.5">$${x.usd.toFixed(2)} <button type="button" data-rm-give="${i}" class="text-slate-500">✕</button></span>
      </div>`).join('');

    document.getElementById('trade-get-list').innerHTML = ui.tradeGet.map((x, i) => `
      <div class="flex items-center justify-between text-xs bg-[#141a26] rounded-lg px-2.5 py-1.5">
        <span class="truncate text-slate-200">${escapeHtml(x.name)}</span>
        <span class="font-mono text-[#7cd4aa] flex items-center gap-1.5">$${x.usd.toFixed(2)} <button type="button" data-rm-get="${i}" class="text-slate-500">✕</button></span>
      </div>`).join('');

    document.querySelectorAll('[data-rm-give]').forEach(b => b.addEventListener('click', () => { ui.tradeGive.splice(Number(b.dataset.rmGive), 1); renderTradeModal(); }));
    document.querySelectorAll('[data-rm-get]').forEach(b => b.addEventListener('click', () => { ui.tradeGet.splice(Number(b.dataset.rmGet), 1); renderTradeModal(); }));

    const diff = getTotal - giveTotal;
    const banner = document.getElementById('trade-verdict-banner');
    if (giveTotal === 0 && getTotal === 0) banner.innerHTML = `<div class="text-xs text-slate-400">Agrega cartas en ambos lados para evaluar el trato</div>`;
    else if (Math.abs(diff) <= Math.max(0.75, giveTotal * 0.08)) banner.innerHTML = `<div class="text-xs font-extrabold text-[#e0bc68]">Trato parejo · Diferencia $${Math.abs(diff).toFixed(2)} USD</div>`;
    else if (diff > 0) banner.innerHTML = `<div class="text-xs font-extrabold text-[#7cd4aa]">Te favorece por +$${diff.toFixed(2)} USD</div>`;
    else banner.innerHTML = `<div class="text-xs font-extrabold text-[#d96b6b]">Das $${Math.abs(diff).toFixed(2)} USD de más</div>`;
  }

  // =========================================================================
  // 12. NAVEGACIÓN, PWA AUTO-UPDATE Y LISTENERS
  // =========================================================================
  function switchTab(tab, recordHistory = true) {
    if (recordHistory && ui.tab !== tab) pushNavHistory();
    ui.tab = tab;
    ['cards', 'vault', 'boxes', 'settings'].forEach(t => document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab));
    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.className = `nav-tab-btn flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${active ? 'text-[#e0bc68]' : 'text-slate-500 hover:text-slate-300'}`;
    });
    updateBackButton();
    if (tab === 'cards') renderCardsView();
    if (tab === 'vault') renderVaultView();
    if (tab === 'boxes') renderBoxesView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderAllViews() {
    renderCardsView();
    renderVaultView();
    renderBoxesView();
  }

  function updateCloudUI(status, label) {
    const dot = document.getElementById('cloud-dot');
    const txt = document.getElementById('cloud-status-text');
    const badge = document.getElementById('settings-cloud-badge');
    dot.className = `cloud-dot ${status}`;
    txt.textContent = label || (status === 'live' ? 'En vivo' : status === 'syncing' ? 'Sincronizando...' : 'Local');
    badge.textContent = status === 'live' ? 'En vivo' : status === 'syncing' ? 'Sincronizando' : status === 'error' ? 'Error' : 'Local';
  }

  async function runPriceSync() {
    showToast('Actualizando precios de 3 mercados...');
    const updated = await ENG.syncOwnedPrices(state.cards, getAllSets(), state.eurToUsd);
    const ts = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('settings-price-sync-info').textContent = `Última sincronización: hoy ${ts} (${updated} cartas actualizadas)`;
    renderAllViews();
    showToast(updated > 0 ? `Precios actualizados (${updated} cartas en vivo)` : 'Precios al día');
  }

  function registerPWA() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js?v=94').catch((e) => console.warn('SW register:', e));
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      document.getElementById('btn-install-pwa').classList.remove('hidden');
    });
  }

  function initIcons() {
    document.getElementById('brand-logo-slot').innerHTML = DATA.getIcon('pokeball', 'w-6 h-6');
    document.getElementById('icon-mew-money').innerHTML = DATA.getIcon('mewMoney', 'w-5 h-5');
    document.getElementById('icon-pokeball-cam').innerHTML = DATA.getIcon('pokeballCam', 'w-5 h-5');
    document.getElementById('scan-placeholder-icon').innerHTML = DATA.getIcon('pokeballCam', 'w-12 h-12');
    document.getElementById('trade-header-icon').innerHTML = DATA.getIcon('mewMoney', 'w-7 h-7');
  }

  function bindGlobalEvents() {
    // Login & Logout con Google
    document.getElementById('btn-google-login').addEventListener('click', async () => {
      const errBox = document.getElementById('auth-error-msg');
      errBox.classList.add('hidden');
      try {
        await CLOUD.signInWithGoogle();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });

    document.getElementById('btn-google-logout').addEventListener('click', async () => {
      if (!confirm('¿Cerrar tu sesión de Google en OMNIDEX?')) return;
      await CLOUD.signOut();
      showToast('Sesión cerrada');
    });

    // Instalar PWA
    document.getElementById('btn-install-pwa').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      document.getElementById('btn-install-pwa').classList.add('hidden');
    });

    // Selector de bóveda en barra superior de Admin
    document.getElementById('admin-vault-select').addEventListener('change', (e) => {
      const target = adminDirectory.find(v => v.vaultKey === e.target.value);
      if (target) {
        selectVault(target);
        showToast(`Cambiado a ${target.label}`);
      }
    });

    // Crear bóveda nueva de amigo (Admin)
    document.getElementById('admin-add-friend-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('friend-name-input').value.trim();
      const email = document.getElementById('friend-email-input').value.trim();
      try {
        const created = await CLOUD.createFriendVault(email, name, createEmptyVaultState());
        adminDirectory = await CLOUD.loadAdminDirectory();
        renderAdminVaultsList();
        e.target.reset();
        selectVault(created);
        showToast(`Bóveda "${created.label}" creada y abierta`);
      } catch (err) {
        showToast(err.message || 'No se pudo crear la bóveda');
      }
    });

    // Importar bóveda antigua v91-v93 (Admin)
    document.getElementById('btn-import-legacy').addEventListener('click', async () => {
      const oldId = document.getElementById('legacy-vault-id-input').value.trim();
      if (!oldId) return showToast('Escribe la clave anterior (ej: boveda-dofear-99)');
      const legacy = await CLOUD.pullLegacyVault(oldId);
      if (!legacy || !legacy.cards) return showToast('No se encontraron datos con esa clave anterior');
      if (!confirm(`Se encontraron ${Object.keys(legacy.cards).length} cartas en "${oldId}". ¿Cargarlas en "${activeVault?.label}"?`)) return;
      state = normalizeState(legacy, CLOUD.isAdminEmail(activeVault?.ownerEmail));
      saveState(true);
      renderAllViews();
      showToast('Bóveda anterior migrada con éxito');
    });

    // Botón Retorno + Navegación inferior
    document.getElementById('btn-header-back').addEventListener('click', goBack);
    document.querySelectorAll('.nav-tab-btn').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab, true)));
    document.getElementById('cloud-status-pill').addEventListener('click', () => switchTab('settings', true));

    // Grilla 2x2 / 3x3 / 4x4
    document.querySelectorAll('.grid-col-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (ui.binderMode) pushNavHistory();
        state.gridCols = Number(btn.dataset.gridCols);
        ui.binderMode = false;
        saveState();
        updateBackButton();
        renderCardsView();
      });
    });

    // Carpeta 3x3 y Filtros
    document.getElementById('btn-toggle-binder').addEventListener('click', () => {
      pushNavHistory();
      ui.binderMode = !ui.binderMode;
      updateBackButton();
      renderCardsView();
    });
    document.getElementById('btn-toggle-filters').addEventListener('click', () => {
      document.getElementById('cards-filter-drawer').classList.toggle('drawer-hidden');
    });

    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
      if (ui.tab !== 'cards' || ui.binderMode) return;
      const drawer = document.getElementById('cards-filter-drawer');
      const curY = window.scrollY;
      if (curY > 140 && curY - lastY > 18) drawer.classList.add('drawer-hidden');
      else if (lastY - curY > 22 || curY < 30) drawer.classList.remove('drawer-hidden');
      lastY = curY;
    }, { passive: true });

    document.querySelectorAll('.own-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => { ui.ownFilter = btn.dataset.ownFilter; renderCardsView(); });
    });

    document.getElementById('card-search-input').addEventListener('input', (e) => { ui.search = e.target.value; renderCardsView(); });

    const sortPop = document.getElementById('sort-popover');
    document.getElementById('btn-sort-menu').addEventListener('click', (e) => { e.stopPropagation(); sortPop.classList.toggle('hidden'); });
    document.querySelectorAll('.sort-opt').forEach(opt => {
      opt.addEventListener('click', () => { ui.sort = opt.dataset.sort; sortPop.classList.add('hidden'); renderCardsView(); });
    });
    document.addEventListener('click', () => sortPop.classList.add('hidden'));

    // Carpeta 3x3
    document.getElementById('btn-binder-prev').addEventListener('click', () => { ui.binderPage = Math.max(0, ui.binderPage - 1); renderBinderView(); });
    document.getElementById('btn-binder-next').addEventListener('click', () => { ui.binderPage = Math.min(state.binderPages.length - 1, ui.binderPage + 1); renderBinderView(); });
    document.getElementById('btn-binder-autofill').addEventListener('click', autofillCurrentBinderPage);
    document.getElementById('btn-binder-add-page').addEventListener('click', () => {
      state.binderPages.push(Array(9).fill(null));
      ui.binderPage = state.binderPages.length - 1;
      saveState();
      renderBinderView();
    });
    document.getElementById('btn-binder-del-page').addEventListener('click', () => {
      if (state.binderPages.length <= 1) state.binderPages[0] = Array(9).fill(null);
      else { state.binderPages.splice(ui.binderPage, 1); ui.binderPage = Math.max(0, ui.binderPage - 1); }
      saveState();
      renderBinderView();
    });
    document.getElementById('btn-close-binder-picker').addEventListener('click', () => document.getElementById('modal-binder-picker').classList.add('hidden'));
    document.getElementById('binder-picker-search').addEventListener('input', (e) => renderBinderPickerGrid(e.target.value));

    // Bóveda
    document.getElementById('btn-open-add-set').addEventListener('click', openAddSetModal);
    document.getElementById('btn-close-add-set').addEventListener('click', () => document.getElementById('modal-add-set').classList.add('hidden'));
    document.getElementById('btn-vault-sync-prices').addEventListener('click', runPriceSync);
    document.getElementById('btn-toggle-all-accordions').addEventListener('click', () => {
      const keys = ['30th', 'mega', 'custom', 'other'];
      const anyOpen = keys.some(k => !state.collapsedGroups[k]);
      keys.forEach(k => { state.collapsedGroups[k] = anyOpen; });
      saveState();
      renderVaultView();
    });

    document.getElementById('official-set-search').addEventListener('input', (e) => renderOfficialSetSearch(e.target.value));
    document.getElementById('custom-set-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('cset-name').value.trim();
      const code = document.getElementById('cset-code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      const total = Number(document.getElementById('cset-total').value) || 100;
      if (!name || !code) return;
      activateSet({ id: code, code, group: 'custom', name, subtitle: `${total} cartas`, total, numOffset: 1, accent: 'brass', icon: 'pokeball', isCustom: true });
      saveState();
      renderAllViews();
      document.getElementById('modal-add-set').classList.add('hidden');
      e.target.reset();
      showToast(`Colección ${name} creada`);
    });

    // Inspector
    document.getElementById('btn-close-inspector').addEventListener('click', () => document.getElementById('modal-inspector').classList.add('hidden'));
    ['insp-lang', 'insp-cond', 'insp-notes', 'insp-manual-usd'].forEach(id => {
      document.getElementById(id).addEventListener('change', () => {
        if (!ui.inspectorKey) return;
        const [setId, ...rest] = ui.inspectorKey.split('-');
        const num = rest.join('-');
        const c = ensureCardInState(setId, /^\d+$/.test(num) ? Number(num) : num);
        c.lang = document.getElementById('insp-lang').value;
        c.cond = document.getElementById('insp-cond').value;
        c.notes = document.getElementById('insp-notes').value.trim();
        const m = document.getElementById('insp-manual-usd').value;
        c.manualUsd = m === '' ? null : Number(m);
        saveState();
        renderInspectorPrices(c, getSetById(setId));
        renderAllViews();
      });
    });

    document.getElementById('btn-insp-refresh-price').addEventListener('click', async () => {
      if (!ui.inspectorKey) return;
      const [setId, ...rest] = ui.inspectorKey.split('-');
      const num = rest.join('-');
      const s = getSetById(setId);
      showToast('Consultando precios en vivo...');
      await ENG.fetchLiveCardPrice(s, num, state.eurToUsd, true);
      renderInspectorPrices(state.cards[ui.inspectorKey] || DATA.mkCard(setId, num), s);
      renderAllViews();
    });

    document.getElementById('insp-photo-upload').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !ui.inspectorKey) return;
      const [setId, ...rest] = ui.inspectorKey.split('-');
      const num = rest.join('-');
      const dataUrl = await ENG.compressImageFile(file, 1000, 0.82);
      const c = ensureCardInState(setId, /^\d+$/.test(num) ? Number(num) : num);
      c.customImage = dataUrl;
      saveState();
      document.getElementById('insp-img').src = dataUrl;
      renderAllViews();
      showToast('Foto personalizada guardada');
    });

    document.getElementById('btn-insp-to-binder').addEventListener('click', () => {
      if (!ui.inspectorKey) return;
      let placed = false;
      for (const page of state.binderPages) {
        const idx = page.findIndex(x => !x);
        if (idx !== -1) { page[idx] = ui.inspectorKey; placed = true; break; }
      }
      if (!placed) {
        const np = Array(9).fill(null);
        np[0] = ui.inspectorKey;
        state.binderPages.push(np);
      }
      saveState();
      if (ui.binderMode) renderBinderView();
      showToast('Carta agregada a tu Carpeta 3×3');
    });

    document.getElementById('btn-insp-grade-ai').addEventListener('click', async () => {
      if (!ui.inspectorKey) return;
      const c = state.cards[ui.inspectorKey];
      const box = document.getElementById('insp-ai-grade-box');
      if (!c?.customImage) return showToast('Primero sube una foto real de tu carta para evaluar su estado');
      box.classList.remove('hidden');
      box.textContent = 'Evaluando centrado, bordes y superficie con Gemini Vision...';
      try {
        const g = await ENG.gradeCardWithAI(deviceCfg.geminiKey, c.customImage, getCardName(c.set, c.num));
        box.innerHTML = `
          <div class="font-bold text-[#e0bc68]">${escapeHtml(g.condition)} · ${escapeHtml(g.estimatedGrade)}</div>
          <div>Centrado: ${escapeHtml(g.centering)}</div>
          <div>Bordes: ${escapeHtml(g.edgesAndCorners)}</div>
          <div class="text-slate-200 pt-1">${escapeHtml(g.advice)}</div>`;
      } catch (err) {
        box.textContent = err.message;
      }
    });

    // Escáner
    document.getElementById('btn-open-scanner').addEventListener('click', () => openScannerModal('card'));
    document.getElementById('btn-scan-box-shortcut').addEventListener('click', () => openScannerModal('box'));
    document.getElementById('btn-close-scanner').addEventListener('click', closeScannerModal);
    document.querySelectorAll('.scan-mode-btn').forEach(b => b.addEventListener('click', () => setScanMode(b.dataset.scanMode)));

    document.getElementById('scan-file-input').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      stopCamera();
      const dataUrl = await ENG.compressImageFile(f, 1280, 0.84);
      processScanImage(dataUrl);
      e.target.value = '';
    });

    document.getElementById('btn-scan-camera').addEventListener('click', async () => {
      try {
        stopCamera();
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        ui.scanStream = stream;
        const v = document.getElementById('scan-video');
        v.srcObject = stream;
        v.classList.remove('hidden');
        document.getElementById('scan-preview-img').classList.add('hidden');
        document.getElementById('scan-placeholder').classList.add('hidden');
        document.getElementById('btn-scan-capture').classList.remove('hidden');
      } catch {
        showToast('No se pudo abrir la cámara. Usa "Tomar / Subir Foto".');
      }
    });

    document.getElementById('btn-scan-capture').addEventListener('click', () => {
      const v = document.getElementById('scan-video');
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth || 960;
      canvas.height = v.videoHeight || 1280;
      canvas.getContext('2d').drawImage(v, 0, 0);
      stopCamera();
      processScanImage(canvas.toDataURL('image/jpeg', 0.85));
    });

    document.getElementById('scan-manual-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const setId = document.getElementById('man-set').value;
      const rawNum = document.getElementById('man-num').value.trim();
      const num = /^\d+$/.test(rawNum) ? Number(rawNum) : rawNum;
      const name = document.getElementById('man-name').value.trim();
      const variant = document.getElementById('man-variant').value;
      const lang = document.getElementById('man-lang').value;
      activateSet(setId);
      const c = ensureCardInState(setId, num);
      c[variant] = (Number(c[variant]) || 0) + 1;
      if (name) c.name = name;
      c.lang = lang;
      saveState();
      renderAllViews();
      closeScannerModal();
      e.target.reset();
      showToast(`Carta ${setId} #${ENG.padNum(num)} agregada`);
    });

    // Calculadora Cambio
    document.getElementById('btn-open-trade').addEventListener('click', () => { renderTradeModal(); document.getElementById('modal-trade').classList.remove('hidden'); });
    document.getElementById('btn-close-trade').addEventListener('click', () => document.getElementById('modal-trade').classList.add('hidden'));
    document.getElementById('trade-give-select').addEventListener('change', (e) => {
      const key = e.target.value;
      if (!key || !state.cards[key]) return;
      const c = state.cards[key];
      ui.tradeGive.push({ name: `${getCardName(c.set, c.num)} (${c.set})`, usd: getUnitUsd(c) });
      e.target.value = '';
      renderTradeModal();
    });
    document.getElementById('btn-trade-add-get').addEventListener('click', () => {
      const name = document.getElementById('trade-get-name').value.trim() || 'Carta externa';
      const usd = Number(document.getElementById('trade-get-usd').value) || 0;
      if (usd <= 0) return;
      ui.tradeGet.push({ name, usd });
      document.getElementById('trade-get-name').value = '';
      document.getElementById('trade-get-usd').value = '';
      renderTradeModal();
    });
    document.getElementById('btn-trade-clear').addEventListener('click', () => { ui.tradeGive = []; ui.tradeGet = []; renderTradeModal(); });

    // Cajas
    document.getElementById('btn-add-box').addEventListener('click', () => document.getElementById('modal-box').classList.remove('hidden'));
    document.getElementById('btn-close-box').addEventListener('click', () => document.getElementById('modal-box').classList.add('hidden'));
    document.getElementById('box-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.boxes.unshift({
        id: 'b_' + Date.now(),
        name: document.getElementById('box-name').value.trim(),
        detail: document.getElementById('box-detail').value.trim(),
        packs: Number(document.getElementById('box-packs').value) || 0,
        priceFt: Number(document.getElementById('box-price').value) || 0,
        status: document.getElementById('box-status').value
      });
      saveState();
      renderAllViews();
      document.getElementById('modal-box').classList.add('hidden');
      e.target.reset();
      showToast('Caja registrada');
    });

    // Ajustes nube, Gemini, precios y .TXT
    document.getElementById('input-gemini-key').value = deviceCfg.geminiKey || '';

    document.getElementById('btn-cloud-push').addEventListener('click', async () => {
      const ok = await CLOUD.pushNow(state);
      showToast(ok ? 'Bóveda guardada en la nube' : 'No se pudo guardar en la nube');
    });

    document.getElementById('btn-cloud-pull').addEventListener('click', async () => {
      const remote = await CLOUD.forcePull();
      if (remote && remote.cards) {
        state = normalizeState(remote, CLOUD.isAdminEmail(activeVault?.ownerEmail));
        saveState(false);
        renderAllViews();
        showToast('Bóveda recargada desde la nube');
      } else {
        showToast('No hay respaldo en la nube para esta bóveda aún');
      }
    });

    document.getElementById('btn-save-gemini').addEventListener('click', () => {
      const cleaned = document.getElementById('input-gemini-key').value.replace(/[\s"']+/g, '').trim();
      deviceCfg.geminiKey = cleaned;
      document.getElementById('input-gemini-key').value = cleaned;
      saveDeviceCfg();
      if (cleaned && !cleaned.startsWith('AIza')) showToast('Ojo: una API Key válida de Gemini suele empezar con AIza...');
      else showToast('API Key de Gemini guardada en este dispositivo');
    });

    document.getElementById('btn-settings-sync-prices').addEventListener('click', runPriceSync);

    document.getElementById('btn-export-txt').addEventListener('click', () => {
      const txt = CLOUD.buildSmartTXT(state, {
        cardTotal,
        totalUsd: getPortfolioTotalUsd(),
        allSets: getAllSets(),
        getUnitUsd,
        formatNum,
        getCardName
      });
      const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const slug = activeVault?.vaultKey || 'local';
      a.download = `omnidex-${slug}-${new Date().toISOString().slice(0, 10)}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
      showToast('Respaldo .TXT descargado');
    });

    document.getElementById('input-import-txt').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = CLOUD.parseSmartTXT(reader.result);
        if (!parsed) return showToast('Archivo .TXT sin bloque de recuperación válido');
        state = normalizeState(parsed, CLOUD.isAdminEmail(activeVault?.ownerEmail));
        saveState();
        renderAllViews();
        showToast('Bóveda restaurada correctamente');
      };
      reader.readAsText(f);
      e.target.value = '';
    });

    document.getElementById('btn-reset-app').addEventListener('click', () => {
      const isOwn = CLOUD.isAdminEmail(activeVault?.ownerEmail);
      const msg = isOwn
        ? '¿Restablecer tu bóveda a las 59 cartas y 4 cajas base?'
        : `¿Vaciar todas las cartas y cajas de "${activeVault?.label}"?`;
      if (!confirm(msg)) return;
      state = isOwn ? createAdminDefaultState() : createEmptyVaultState();
      saveState();
      renderAllViews();
      showToast('Bóveda restablecida');
    });
  }

  // Arranque OMNIDEX v94
  initIcons();
  bindGlobalEvents();
  registerPWA();
  switchTab('cards', false);
  CLOUD.initAuth(handleAuthChanged, updateCloudUI);

  ['MEG', 'PFL', 'MEP'].forEach(id => {
    const s = getSetById(id);
    if (s?.tcgdexId) ENG.hydrateSetFromTCGdex(s).then(() => { if (ui.tab === 'cards') renderCardsView(); });
  });
})();
