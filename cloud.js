/* ==========================================================================
   CLOUD.JS — OMNIDEX v95 (Google Auth Abierto + Registro Entrenador + Multi-Bóveda)
   ========================================================================== */
window.TCG_CLOUD = (() => {
  const ADMIN_EMAIL = 'aedocartesm@gmail.com';
  const DEFAULT_ACCOUNTS = [
    { email: 'aedocartesm@gmail.com', label: 'Mi Bóveda (Matías)' },
    { email: 'marceleppes@gmail.com', label: 'Bóveda de Marcelo' }
  ];

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBGz7G9nJT4TSLmFj6rpAkIeU8Faf9uLsk',
    authDomain: 'pokedex-tcg-5c401.firebaseapp.com',
    databaseURL: 'https://pokedex-tcg-5c401-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'pokedex-tcg-5c401',
    storageBucket: 'pokedex-tcg-5c401.firebasestorage.app',
    messagingSenderId: '211363442856',
    appId: '1:211363442856:web:ed18b46f8198bee850129d',
    measurementId: 'G-FP2YYT60Z8'
  };

  const DEVICE_ID_KEY = 'omnidex_device_id';
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }

  let sdkLoaded = false;
  let fbApp = null;
  let fbAuth = null;
  let fbDb = null;
  let activeVaultRef = null;
  let activeVaultKey = null;
  let activeVaultOwnerEmail = null;
  let activeVaultLabel = '';
  let currentUser = null;
  let pushTimer = null;
  let status = 'local';
  let lastRemoteTs = 0;

  let onStatusChangeCb = null;
  let onAuthChangeCb = null;
  let onRemoteUpdateCb = null;
  let getLocalStateCb = null;

  function setStatus(next, label = '') {
    status = next;
    if (typeof onStatusChangeCb === 'function') onStatusChangeCb(next, label);
  }

  function normalizeEmail(raw) {
    return String(raw || '').trim().toLowerCase();
  }

  function emailToVaultKey(email) {
    return normalizeEmail(email).replace(/[^a-z0-9]/g, '_');
  }

  function isAdminEmail(email) {
    return normalizeEmail(email) === ADMIN_EMAIL;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) return resolve();
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensureFirebaseSDK() {
    if (sdkLoaded && window.firebase?.auth && window.firebase?.database) return true;
    await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
    await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js');
    await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js');
    sdkLoaded = true;
    return true;
  }

  async function initAuth(onAuthChange, onStatusChange) {
    onAuthChangeCb = onAuthChange;
    onStatusChangeCb = onStatusChange;

    try {
      setStatus('syncing', 'Iniciando Firebase...');
      await ensureFirebaseSDK();

      const existing = window.firebase.apps.find(a => a.name === 'omnidexApp');
      fbApp = existing || window.firebase.initializeApp(FIREBASE_CONFIG, 'omnidexApp');
      fbAuth = window.firebase.auth(fbApp);
      fbDb = window.firebase.database(fbApp);

      try {
        await fbAuth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
      } catch (_) {}

      try {
        await fbAuth.getRedirectResult();
      } catch (redirErr) {
        console.warn('Auth redirect notice:', redirErr?.message);
      }

      fbAuth.onAuthStateChanged((user) => {
        currentUser = user || null;
        if (!currentUser) {
          disconnectVault();
          setStatus('local', 'Sesión cerrada');
        }
        if (typeof onAuthChangeCb === 'function') {
          onAuthChangeCb(currentUser, currentUser ? isAdminEmail(currentUser.email) : false);
        }
      });

      return true;
    } catch (err) {
      console.error('Firebase init failed:', err);
      setStatus('error', 'Error al cargar Firebase');
      if (typeof onAuthChangeCb === 'function') onAuthChangeCb(null, false, err);
      return false;
    }
  }

  async function signInWithGoogle() {
    await ensureFirebaseSDK();
    if (!fbAuth) throw new Error('Firebase Auth no está inicializado.');
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      await fbAuth.signInWithPopup(provider);
      return true;
    } catch (err) {
      const code = err?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await fbAuth.signInWithRedirect(provider);
        return true;
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Inicio de sesión cancelado.');
      }
      if (code === 'auth/unauthorized-domain') {
        throw new Error('Dominio no autorizado en Firebase Authentication (agrega dofear.github.io).');
      }
      throw new Error(err?.message || 'No se pudo iniciar sesión con Google.');
    }
  }

  async function signOut() {
    disconnectVault();
    if (fbAuth) {
      await fbAuth.signOut();
    }
  }

  async function loadAdminDirectory() {
    const defaults = DEFAULT_ACCOUNTS.map(a => ({
      vaultKey: emailToVaultKey(a.email),
      ownerEmail: normalizeEmail(a.email),
      label: a.label,
      avatar: a.email === ADMIN_EMAIL ? 'jirachi' : 'pikachu'
    }));

    if (!fbDb || !currentUser || !isAdminEmail(currentUser.email)) {
      return defaults;
    }

    try {
      const dirRef = fbDb.ref('omnidex_directory');
      const snap = await dirRef.once('value');
      const remoteDir = snap.val() || {};
      const merged = { ...remoteDir };
      let changed = false;

      defaults.forEach(d => {
        if (!merged[d.vaultKey]) {
          merged[d.vaultKey] = {
            ownerEmail: d.ownerEmail,
            label: d.label,
            avatar: d.avatar,
            createdAt: Date.now()
          };
          changed = true;
        }
      });

      if (changed) {
        await dirRef.set(merged);
      }

      return Object.entries(merged).map(([vaultKey, v]) => ({
        vaultKey,
        ownerEmail: normalizeEmail(v.ownerEmail),
        label: v.label || v.nickname || v.ownerEmail,
        nickname: v.nickname || '',
        avatar: v.avatar || 'jirachi'
      })).sort((a, b) => {
        if (a.ownerEmail === ADMIN_EMAIL) return -1;
        if (b.ownerEmail === ADMIN_EMAIL) return 1;
        return a.label.localeCompare(b.label);
      });
    } catch (err) {
      console.warn('Directory read warning:', err?.message);
      return defaults;
    }
  }

  async function registerUserProfileInDirectory(emailRaw, profile) {
    if (!fbDb || !currentUser) return false;
    const email = normalizeEmail(emailRaw);
    const vaultKey = emailToVaultKey(email);
    const nick = String(profile?.nickname || '').trim() || email.split('@')[0];
    const label = isAdminEmail(email) ? `Mi Bóveda (${nick})` : `Bóveda de ${nick}`;
    try {
      await fbDb.ref(`omnidex_directory/${vaultKey}`).set({
        ownerEmail: email,
        label,
        nickname: nick,
        avatar: profile?.avatar || 'jirachi',
        currency: profile?.currency || 'USD',
        updatedAt: Date.now()
      });
      return true;
    } catch (err) {
      console.warn('Directory self-register notice:', err?.message);
      return false;
    }
  }

  async function createFriendVault(rawEmail, rawLabel, emptyStateObj) {
    if (!fbDb || !currentUser || !isAdminEmail(currentUser.email)) {
      throw new Error('Solo el administrador puede crear bóvedas nuevas.');
    }
    const email = normalizeEmail(rawEmail);
    if (!email || !email.includes('@')) {
      throw new Error('Ingresa un correo Gmail válido.');
    }
    const nick = String(rawLabel || '').trim() || email.split('@')[0];
    const label = /b[oó]veda/i.test(nick) ? nick : `Bóveda de ${nick}`;
    const vaultKey = emailToVaultKey(email);
    const ts = Date.now();

    await fbDb.ref(`omnidex_directory/${vaultKey}`).set({
      ownerEmail: email,
      label,
      nickname: nick,
      avatar: 'pikachu',
      createdAt: ts
    });

    const vRef = fbDb.ref(`omnidex_vaults/${vaultKey}`);
    const existing = (await vRef.once('value')).val();
    if (!existing || !existing.payload) {
      await vRef.set({
        ownerEmail: email,
        label,
        updatedAt: ts,
        deviceId,
        version: 'v95',
        payload: JSON.parse(JSON.stringify(emptyStateObj))
      });
    } else if (!existing.ownerEmail) {
      await vRef.child('ownerEmail').set(email);
    }

    return { vaultKey, ownerEmail: email, label, nickname: nick, avatar: 'pikachu' };
  }

  function disconnectVault() {
    clearTimeout(pushTimer);
    if (activeVaultRef) {
      try { activeVaultRef.off(); } catch (_) {}
      activeVaultRef = null;
    }
    activeVaultKey = null;
    activeVaultOwnerEmail = null;
    activeVaultLabel = '';
  }

  function setActiveVaultLabel(newLabel) {
    if (newLabel) activeVaultLabel = newLabel;
  }

  function connectVault(vaultInfo, getLocalState, onRemoteUpdate, onFirstSync) {
    disconnectVault();
    if (!fbDb || !currentUser || !vaultInfo?.vaultKey) return false;

    getLocalStateCb = getLocalState;
    onRemoteUpdateCb = onRemoteUpdate;
    activeVaultKey = vaultInfo.vaultKey;
    activeVaultOwnerEmail = normalizeEmail(vaultInfo.ownerEmail);
    activeVaultLabel = vaultInfo.label || activeVaultOwnerEmail;
    lastRemoteTs = 0;
    let firstFired = false;

    setStatus('syncing', `Cargando ${activeVaultLabel}...`);
    activeVaultRef = fbDb.ref(`omnidex_vaults/${activeVaultKey}`);

    activeVaultRef.on('value', (snap) => {
      const remote = snap.val();
      const local = typeof getLocalStateCb === 'function' ? getLocalStateCb() : null;

      if (!remote || !remote.payload) {
        if (!firstFired) {
          firstFired = true;
          if (typeof onFirstSync === 'function') onFirstSync(false, null, activeVaultKey);
        }
        if (local) {
          pushNow(local);
        }
        setStatus('live', 'Sincronizado en vivo');
        return;
      }

      const remoteTs = Number(remote.updatedAt) || 0;
      if (!firstFired) {
        firstFired = true;
        if (typeof onFirstSync === 'function') onFirstSync(true, remote.payload, activeVaultKey);
      }

      if (remote.deviceId === deviceId && remoteTs === lastRemoteTs) {
        setStatus('live', 'Sincronizado en vivo');
        return;
      }

      if (remoteTs !== lastRemoteTs) {
        lastRemoteTs = remoteTs;
        if (typeof onRemoteUpdateCb === 'function') {
          onRemoteUpdateCb(remote.payload, remoteTs, activeVaultKey);
        }
      }
      setStatus('live', 'Sincronizado en vivo');
    }, (err) => {
      console.warn('Vault permission/sync error:', err?.message);
      const isPerm = /permission_denied|permission denied/i.test(err?.message || '');
      setStatus('error', isPerm ? 'Actualiza reglas en Firebase' : 'Error de sincronización');
      if (!firstFired) {
        firstFired = true;
        if (typeof onFirstSync === 'function') onFirstSync(false, null, activeVaultKey, err);
      }
    });

    return true;
  }

  async function pushNow(stateObj) {
    if (!activeVaultRef || !activeVaultOwnerEmail) return false;
    try {
      setStatus('syncing', 'Guardando en la nube...');
      const ts = Date.now();
      stateObj.updatedAt = ts;
      lastRemoteTs = ts;
      await activeVaultRef.set({
        ownerEmail: activeVaultOwnerEmail,
        label: activeVaultLabel,
        updatedAt: ts,
        deviceId,
        version: 'v95',
        payload: JSON.parse(JSON.stringify(stateObj))
      });
      setStatus('live', 'Sincronizado en vivo');
      return true;
    } catch (err) {
      console.warn('Push failed:', err?.message);
      setStatus('error', 'Sin permiso para guardar');
      return false;
    }
  }

  function schedulePush(stateObj) {
    if (!activeVaultRef) return;
    clearTimeout(pushTimer);
    setStatus('syncing', 'Sincronizando...');
    pushTimer = setTimeout(() => pushNow(stateObj), 650);
  }

  async function forcePull() {
    if (!activeVaultRef) return null;
    try {
      setStatus('syncing', 'Descargando de la nube...');
      const snap = await activeVaultRef.once('value');
      const remote = snap.val();
      setStatus('live', 'Sincronizado en vivo');
      return remote?.payload || null;
    } catch {
      setStatus('error', 'Error al descargar');
      return null;
    }
  }

  async function pullLegacyVault(rawLegacyId) {
    if (!fbDb || !currentUser || !isAdminEmail(currentUser.email)) return null;
    const cleanId = String(rawLegacyId || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    if (!cleanId) return null;
    try {
      const snap = await fbDb.ref(`vaults/${cleanId}`).once('value');
      const val = snap.val();
      return val?.payload || null;
    } catch {
      return null;
    }
  }

  function buildSmartTXT(stateObj, helpers) {
    const owned = Object.values(stateObj.cards || {}).filter(c => helpers.cardTotal(c) > 0);
    const totalCopies = owned.reduce((s, c) => s + helpers.cardTotal(c), 0);
    const dateStr = new Date().toLocaleString('es-CL');

    let out = `OMNIDEX v95 — BÓVEDA COLECCIONISTA TCG (RESPALDO INTELIGENTE)\n`;
    out += `Entrenador: ${stateObj.profile?.nickname || activeVaultLabel || 'Local'} (${activeVaultOwnerEmail || 'sin cuenta'})\n`;
    out += `Fecha: ${dateStr}\n`;
    out += `Resumen: ${totalCopies} cartas físicas · ${owned.length} casillas únicas · Valor est.: $${helpers.totalUsd.toFixed(2)} USD\n`;
    out += `====================================================================\n\n`;

    helpers.allSets.forEach(s => {
      const list = owned
        .filter(c => c.set === s.id)
        .sort((a, b) => String(a.num).localeCompare(String(b.num), undefined, { numeric: true }));
      if (!list.length) return;
      const copies = list.reduce((sum, c) => sum + helpers.cardTotal(c), 0);
      out += `--- ${s.name.toUpperCase()} (${s.code}: ${copies} cartas) ---\n`;
      list.forEach(c => {
        const vars = [
          c.normal  ? `Norm:${c.normal}`  : '',
          c.reverse ? `Rev:${c.reverse}`  : '',
          c.hit     ? `Hit:${c.hit}`      : '',
          c.promo   ? `Promo:${c.promo}`  : ''
        ].filter(Boolean).join(', ');
        const unitUsd = helpers.getUnitUsd(c);
        out += `[X] ${s.code} ${helpers.formatNum(s.id, c.num)} | ${helpers.getCardName(c.set, c.num)} | x${helpers.cardTotal(c)} (${vars}) | ${c.lang || 'EN'}/${c.cond || 'NM'} | ~$${unitUsd.toFixed(2)} USD${c.notes ? ' · ' + c.notes : ''}\n`;
      });
      out += `\n`;
    });

    if (stateObj.boxes?.length) {
      out += `--- CAJAS Y PRODUCTOS ---\n`;
      stateObj.boxes.forEach(b => {
        out += `• ${b.name} | ${b.packs} sobres | ${Number(b.priceFt || 0).toLocaleString('es-CL')} Ft | ${b.status}\n`;
      });
      out += `\n`;
    }

    const compactPayload = btoa(unescape(encodeURIComponent(JSON.stringify(stateObj))));
    out += `====================================================================\n`;
    out += `NO BORRES LAS LÍNEAS DE ABAJO SI QUIERES RESTAURAR TU CUENTA CON ESTE ARCHIVO\n`;
    out += `---POKEDEX_RECOVERY_START---\n`;
    out += `${compactPayload}\n`;
    out += `---POKEDEX_RECOVERY_END---\n`;
    return out;
  }

  function parseSmartTXT(rawText) {
    const match = String(rawText || '').match(/---POKEDEX_RECOVERY_START---\s*([A-Za-z0-9+/=\r\n]+)\s*---POKEDEX_RECOVERY_END---/);
    if (!match) return null;
    try {
      const cleanB64 = match[1].replace(/\s+/g, '');
      const json = decodeURIComponent(escape(atob(cleanB64)));
      const parsed = JSON.parse(json);
      return parsed && parsed.cards ? parsed : null;
    } catch {
      return null;
    }
  }

  return {
    ADMIN_EMAIL,
    initAuth,
    signInWithGoogle,
    signOut,
    loadAdminDirectory,
    registerUserProfileInDirectory,
    createFriendVault,
    connectVault,
    disconnectVault,
    setActiveVaultLabel,
    pushNow,
    schedulePush,
    forcePull,
    pullLegacyVault,
    emailToVaultKey,
    normalizeEmail,
    isAdminEmail,
    getUser: () => currentUser,
    getActiveVaultKey: () => activeVaultKey,
    getStatus: () => status,
    buildSmartTXT,
    parseSmartTXT
  };
})();
