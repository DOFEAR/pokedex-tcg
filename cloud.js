/* ==========================================================================
   CLOUD.JS — Centro de Datos en Vivo (Firebase Realtime DB) + Respaldo .TXT
   ========================================================================== */
window.TCG_CLOUD = (() => {
  const DEVICE_ID_KEY = 'pokedex_tcg_device_id';
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }

  let fbApp = null;
  let fbRef = null;
  let pushTimer = null;
  let status = 'local'; // 'local' | 'syncing' | 'live' | 'error'
  let lastRemoteTs = 0;
  let onRemoteUpdateCb = null;
  let onStatusChangeCb = null;
  let sdkLoaded = false;

  function setStatus(next, label = '') {
    status = next;
    if (typeof onStatusChangeCb === 'function') onStatusChangeCb(next, label);
  }

  function sanitizeVaultId(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 48);
  }

  function parseFirebaseUrl(raw) {
    const txt = String(raw || '').trim();
    if (!txt) return '';
    const match = txt.match(/https:\/\/[a-zA-Z0-9-]+\.(?:[a-z0-9-]+\.)?(?:firebaseio\.com|firebasedatabase\.app)/i);
    return match ? match[0].replace(/\/$/, '') : '';
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function ensureFirebaseSDK() {
    if (sdkLoaded && window.firebase?.database) return true;
    await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
    await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js');
    sdkLoaded = true;
    return true;
  }

  function disconnect() {
    if (fbRef) {
      try { fbRef.off(); } catch (_) {}
      fbRef = null;
    }
    setStatus('local', 'Solo en este dispositivo');
  }

  async function connect(rawUrl, rawVaultId, getLocalState, onRemoteUpdate, onStatusChange) {
    onRemoteUpdateCb = onRemoteUpdate;
    onStatusChangeCb = onStatusChange;

    const dbUrl = parseFirebaseUrl(rawUrl);
    const vaultId = sanitizeVaultId(rawVaultId);

    if (!dbUrl || !vaultId) {
      disconnect();
      return false;
    }

    try {
      setStatus('syncing', 'Conectando a tu nube...');
      await ensureFirebaseSDK();

      if (fbApp && fbApp.options?.databaseURL !== dbUrl) {
        try { await fbApp.delete(); } catch (_) {}
        fbApp = null;
      }
      if (!fbApp) {
        const existing = window.firebase.apps.find(a => a.name === 'pokedexVault');
        fbApp = existing || window.firebase.initializeApp({ databaseURL: dbUrl }, 'pokedexVault');
      }

      if (fbRef) fbRef.off();
      const db = window.firebase.database(fbApp);
      fbRef = db.ref(`vaults/${vaultId}`);

      fbRef.on('value', (snap) => {
        const remote = snap.val();
        const local = getLocalState();

        if (!remote || !remote.payload) {
          pushNow(local);
          setStatus('live', 'En vivo · Bóveda inicializada');
          return;
        }

        const remoteTs = Number(remote.updatedAt) || 0;
        const localTs = Number(local.updatedAt) || 0;

        if (remote.deviceId === deviceId) {
          lastRemoteTs = remoteTs;
          setStatus('live', 'Sincronizado en vivo');
          return;
        }

        if (remoteTs > localTs && remoteTs !== lastRemoteTs) {
          lastRemoteTs = remoteTs;
          if (typeof onRemoteUpdateCb === 'function') {
            onRemoteUpdateCb(remote.payload, remoteTs);
          }
          setStatus('live', 'Actualizado desde otro dispositivo');
        } else {
          setStatus('live', 'Sincronizado en vivo');
        }
      }, (err) => {
        console.warn('Firebase sync error:', err);
        setStatus('error', 'Sin permiso o URL inválida');
      });

      return true;
    } catch (err) {
      console.warn('Cloud init failed:', err);
      setStatus('error', 'No se pudo conectar a Firebase');
      return false;
    }
  }

  function stripHeavyData(stateObj) {
    return JSON.parse(JSON.stringify(stateObj));
  }

  async function pushNow(stateObj) {
    if (!fbRef) return false;
    try {
      setStatus('syncing', 'Guardando en la nube...');
      const ts = Date.now();
      stateObj.updatedAt = ts;
      lastRemoteTs = ts;
      await fbRef.set({
        updatedAt: ts,
        deviceId,
        version: 'v91',
        payload: stripHeavyData(stateObj)
      });
      setStatus('live', 'Sincronizado en vivo');
      return true;
    } catch (err) {
      console.warn('Push failed:', err);
      setStatus('error', 'Error al guardar en la nube');
      return false;
    }
  }

  function schedulePush(stateObj) {
    if (!fbRef) return;
    clearTimeout(pushTimer);
    setStatus('syncing', 'Sincronizando...');
    pushTimer = setTimeout(() => pushNow(stateObj), 650);
  }

  async function forcePull() {
    if (!fbRef) return null;
    try {
      setStatus('syncing', 'Descargando de la nube...');
      const snap = await fbRef.once('value');
      const remote = snap.val();
      setStatus('live', 'Sincronizado en vivo');
      return remote?.payload || null;
    } catch {
      setStatus('error', 'Error al descargar');
      return null;
    }
  }

  // =========================================================================
  // RESPALDO INTELIGENTE .TXT (Legible por humanos + bloque de recuperación)
  // =========================================================================
  function buildSmartTXT(stateObj, helpers) {
    const owned = Object.values(stateObj.cards || {}).filter(c => helpers.cardTotal(c) > 0);
    const totalCopies = owned.reduce((s, c) => s + helpers.cardTotal(c), 0);
    const dateStr = new Date().toLocaleString('es-CL');

    let out = `POKÉDEX TCG — BÓVEDA COLECCIONISTA (RESPALDO INTELIGENTE)\n`;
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
    connect,
    disconnect,
    pushNow,
    schedulePush,
    forcePull,
    parseFirebaseUrl,
    sanitizeVaultId,
    getStatus: () => status,
    buildSmartTXT,
    parseSmartTXT
  };
})();
