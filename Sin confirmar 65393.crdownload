/* ==========================================================================
   ENGINES.JS — Motor de Imágenes HD, 3 Mercados de Precios y Escáner IA
   ========================================================================== */
window.TCG_ENGINES = (() => {
  const CACHE_KEY = 'pokedex_tcg_api_cache_v91';
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
  const TCGDEX_BASE = 'https://api.tcgdex.net/v2/en';

  let apiCache = { sets: {}, cards: {}, prices: {}, setsIndex: null, lastPriceSync: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      apiCache = Object.assign(apiCache, saved);
    }
  } catch (_) {}

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(apiCache));
    } catch (_) {
      // Si se llena localStorage, limpiamos la caché de cartas individuales
      apiCache.cards = {};
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(apiCache)); } catch (__) {}
    }
  }

  function padNum(n, len = 3) {
    const s = String(n ?? '');
    return /^\d+$/.test(s) ? s.padStart(len, '0') : s;
  }

  // =========================================================================
  // 1. RENDERIZADOR SVG HD PARA ENERGÍAS (MEE / MEE30) Y TARJETAS SIN ARTE
  // =========================================================================
  function buildEnergyDataUrl(num) {
    const info = window.TCG_DATA.ENERGY_INFO[Number(num)] || {
      name: `Energy #${num}`, short: 'Energy', c1: '#5b8fb9', c2: '#152236'
    };
    const isFoil = !!info.foil;
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 315 440">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${info.c1}"/>
            <stop offset="100%" stop-color="${info.c2}"/>
          </linearGradient>
          <radialGradient id="halo" cx="50%" cy="46%" r="48%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="315" height="440" rx="22" fill="#0d121c"/>
        <rect x="10" y="10" width="295" height="420" rx="16" fill="url(#bg)" stroke="${isFoil ? '#e0bc68' : '#cbd5e1'}" stroke-opacity="0.45" stroke-width="3"/>
        <rect x="10" y="10" width="295" height="420" rx="16" fill="url(#halo)"/>
        <circle cx="157.5" cy="205" r="78" fill="rgba(10,13,18,0.34)" stroke="#ffffff" stroke-opacity="0.42" stroke-width="3"/>
        <polygon points="168,145 123,210 156,210 148,266 193,200 160,200" fill="#eef2f7" fill-opacity="0.92"/>
        <text x="157.5" y="54" text-anchor="middle" fill="#eef2f7" font-family="Inter,sans-serif" font-size="18" font-weight="700" letter-spacing="2">BASIC ENERGY</text>
        <text x="157.5" y="346" text-anchor="middle" fill="#ffffff" font-family="Inter,sans-serif" font-size="22" font-weight="800">${info.short.toUpperCase()}</text>
        <text x="157.5" y="378" text-anchor="middle" fill="#e2e8f0" fill-opacity="0.78" font-family="monospace" font-size="14">${isFoil ? '30TH FOIL · MEE30' : 'MEGA EVOLUTION · MEE'} #${padNum(num)}</text>
      </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg.trim());
  }

  function buildPlaceholderDataUrl(setObj, num, name) {
    const code = setObj?.code || 'TCG';
    const title = (name || `${code} #${padNum(num)}`).slice(0, 26);
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 315 440">
        <defs>
          <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#1c2434"/>
            <stop offset="100%" stop-color="#0d111a"/>
          </linearGradient>
        </defs>
        <rect width="315" height="440" rx="22" fill="url(#pbg)" stroke="#c9a24b" stroke-opacity="0.35" stroke-width="3"/>
        <circle cx="157.5" cy="186" r="56" fill="none" stroke="#c9a24b" stroke-opacity="0.45" stroke-width="4"/>
        <line x1="101.5" y1="186" x2="213.5" y2="186" stroke="#c9a24b" stroke-opacity="0.45" stroke-width="4"/>
        <circle cx="157.5" cy="186" r="16" fill="#0d111a" stroke="#e0bc68" stroke-width="4"/>
        <text x="157.5" y="58" text-anchor="middle" fill="#e0bc68" font-family="monospace" font-size="18" font-weight="700">${code} · #${padNum(num)}</text>
        <text x="157.5" y="308" text-anchor="middle" fill="#eef2f7" font-family="Inter,sans-serif" font-size="19" font-weight="700">${title.replace(/[<>&'"]/g, '')}</text>
        <text x="157.5" y="340" text-anchor="middle" fill="#93a1b5" font-family="Inter,sans-serif" font-size="13">Sin arte oficial aún · Sube tu foto</text>
      </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg.trim());
  }

  // Devuelve { thumb, hd, fallback } para cada carta (máxima nitidez en Long Press)
  function getCardImageSources(setObj, num, cardObj = null) {
    if (cardObj?.customImage) {
      return { thumb: cardObj.customImage, hd: cardObj.customImage, fallback: buildPlaceholderDataUrl(setObj, num, cardObj.name) };
    }
    if (setObj?.id === 'MEE' || setObj?.id === 'MEE30') {
      const url = buildEnergyDataUrl(num);
      return { thumb: url, hd: url, fallback: url };
    }

    const padded = padNum(num, 3);
    const cacheKey = `${setObj?.id}-${num}`;
    const cachedCard = apiCache.cards[cacheKey];
    const fallback = buildPlaceholderDataUrl(setObj, num, cardObj?.name || cachedCard?.name);

    // 1. Si tenemos URL HD guardada en la carta o en caché de TCGdex
    if (cardObj?.hdImage) {
      return { thumb: cardObj.hdImage, hd: cardObj.hdImage, fallback };
    }
    if (cachedCard?.image) {
      const base = cachedCard.image.replace(/\/(low|high)\.(webp|png|jpg)$/i, '');
      return {
        thumb: `${base}/low.webp`,
        hd: `${base}/high.webp`,
        fallback
      };
    }

    // 2. Limitless CDN (rápido y ultra nítido en LG)
    if (setObj?.cdn) {
      return {
        thumb: `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/${setObj.cdn}/${setObj.cdn}_${padded}_R_EN_SM.png`,
        hd: `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/${setObj.cdn}/${setObj.cdn}_${padded}_R_EN_LG.png`,
        fallback
      };
    }

    // 3. TCGdex directo si el set tiene tcgdexId (sets dinámicos o nuevos)
    if (setObj?.tcgdexId) {
      const localId = String(num);
      return {
        thumb: `https://assets.tcgdex.net/en/${setObj.tcgdexSerie || 'sv'}/${setObj.tcgdexId}/${localId}/low.webp`,
        hd: `https://assets.tcgdex.net/en/${setObj.tcgdexSerie || 'sv'}/${setObj.tcgdexId}/${localId}/high.webp`,
        fallback
      };
    }

    return { thumb: fallback, hd: fallback, fallback };
  }

  // =========================================================================
  // 2. CATÁLOGO OFICIAL TCGDEX + MOTOR DE PRECIOS DE 3 MERCADOS
  // =========================================================================
  async function fetchAllOfficialSets() {
    const now = Date.now();
    if (apiCache.setsIndex?.list?.length && (now - apiCache.setsIndex.ts) < CACHE_TTL_MS) {
      return apiCache.setsIndex.list;
    }
    try {
      const res = await fetch(`${TCGDEX_BASE}/sets`);
      if (!res.ok) throw new Error('TCGdex sets error');
      const raw = await res.json();
      const list = (Array.isArray(raw) ? raw : []).map(s => ({
        id: s.id,
        name: s.name,
        total: s.cardCount?.total || s.cardCount?.official || 100,
        official: s.cardCount?.official || s.cardCount?.total || 100,
        logo: s.logo ? `${s.logo}.webp` : '',
        symbol: s.symbol ? `${s.symbol}.webp` : ''
      })).reverse();
      apiCache.setsIndex = { ts: now, list };
      saveCache();
      return list;
    } catch (e) {
      console.warn('Error loading official sets:', e);
      return apiCache.setsIndex?.list || [];
    }
  }

  async function hydrateSetFromTCGdex(setObj) {
    if (!setObj?.tcgdexId) return null;
    const now = Date.now();
    const cached = apiCache.sets[setObj.id];
    if (cached && (now - cached.ts) < CACHE_TTL_MS) return cached;

    try {
      const res = await fetch(`${TCGDEX_BASE}/sets/${encodeURIComponent(setObj.tcgdexId)}`);
      if (!res.ok) return null;
      const data = await res.json();
      const cardsMap = {};
      (data.cards || []).forEach(c => {
        const localNum = /^\d+$/.test(String(c.localId)) ? Number(c.localId) : String(c.localId);
        const key = `${setObj.id}-${localNum}`;
        cardsMap[key] = {
          name: c.name,
          image: c.image || '',
          localId: c.localId,
          tcgdexCardId: c.id
        };
        apiCache.cards[key] = Object.assign(apiCache.cards[key] || {}, cardsMap[key]);
      });

      const entry = {
        ts: now,
        total: data.cardCount?.total || setObj.total || Object.keys(cardsMap).length,
        serieId: data.serie?.id || '',
        name: data.name || setObj.name,
        count: Object.keys(cardsMap).length
      };
      apiCache.sets[setObj.id] = entry;
      saveCache();
      return entry;
    } catch (e) {
      console.warn('Hydrate set error:', setObj.id, e);
      return null;
    }
  }

  // Obtiene precios reales en vivo de una carta desde TCGdex (TCGplayer + Cardmarket)
  async function fetchLiveCardPrice(setObj, num, eurToUsd = 1.09, force = false) {
    const key = `${setObj.id}-${num}`;
    const now = Date.now();
    const existing = apiCache.prices[key];
    if (!force && existing && (now - existing.ts) < CACHE_TTL_MS) {
      return existing;
    }

    const cachedCard = apiCache.cards[key];
    const tcgdexCardId = cachedCard?.tcgdexCardId || (setObj.tcgdexId ? `${setObj.tcgdexId}-${padNum(num, 3)}` : null);
    if (!tcgdexCardId) return null;

    const tryIds = [tcgdexCardId];
    if (setObj.tcgdexId && /^\d+$/.test(String(num))) {
      const unpadded = `${setObj.tcgdexId}-${Number(num)}`;
      if (!tryIds.includes(unpadded)) tryIds.push(unpadded);
    }

    for (const cid of tryIds) {
      try {
        const res = await fetch(`${TCGDEX_BASE}/cards/${encodeURIComponent(cid)}`);
        if (!res.ok) continue;
        const data = await res.json();
        const pricing = data.pricing || {};

        // 1) TCGplayer (USD)
        const tp = pricing.tcgplayer || {};
        const pickTp = (bucket) => bucket?.marketPrice || bucket?.midPrice || bucket?.lowPrice || null;
        const tpNormal = pickTp(tp.normal) || pickTp(tp.holofoil) || pickTp(tp['1st-edition-holofoil']) || null;
        const tpReverse = pickTp(tp['reverse-holofoil']) || null;
        const tpHolo = pickTp(tp.holofoil) || tpNormal;

        // 2) Cardmarket (EUR)
        const cm = pricing.cardmarket || {};
        const cmEur = cm.trend || cm.avg7 || cm.avg30 || cm.avg || cm.low || null;
        const cmRevEur = cm['trend-holo'] || cm['avg7-holo'] || cm['low-holo'] || null;

        // 3) Referencia / eBay estimada (combinación ponderada con margen de liquidez)
        const baseUsd = tpHolo || tpNormal || (cmEur ? cmEur * eurToUsd : null);
        const ebayRefUsd = baseUsd ? Number((baseUsd * 1.06).toFixed(2)) : null;

        if (data.name || data.image) {
          apiCache.cards[key] = Object.assign(apiCache.cards[key] || {}, {
            name: data.name || apiCache.cards[key]?.name,
            rarity: data.rarity || '',
            image: data.image || apiCache.cards[key]?.image || '',
            tcgdexCardId: data.id
          });
        }

        const priceObj = {
          ts: now,
          tcgplayerUsd: tpNormal,
          tcgplayerHoloUsd: tpHolo,
          tcgplayerRevUsd: tpReverse,
          cardmarketEur: cmEur,
          cardmarketRevEur: cmRevEur,
          ebayRefUsd,
          source: (tpNormal || cmEur) ? 'live' : 'fallback'
        };
        apiCache.prices[key] = priceObj;
        apiCache.lastPriceSync = now;
        saveCache();
        return priceObj;
      } catch (_) {}
    }
    return null;
  }

  // Devuelve el desglose completo de 3 mercados para cualquier carta
  function getThreeMarketPrices(cardObj, setObj, eurToUsd = 1.09) {
    const key = `${cardObj.set}-${cardObj.num}`;
    const known = window.TCG_DATA.KNOWN_CARDS[key] || null;
    const live = apiCache.prices[key] || null;
    const isHit = (cardObj.hit || 0) > 0;
    const isRev = (cardObj.reverse || 0) > 0 && !isHit && !(cardObj.promo || 0);

    // Override manual si el usuario fijó un precio
    if (cardObj.manualUsd != null && cardObj.manualUsd !== '' && !isNaN(Number(cardObj.manualUsd))) {
      const mUsd = Number(cardObj.manualUsd);
      return {
        primaryUsd: mUsd,
        tcgplayerUsd: mUsd,
        cardmarketEur: Number((mUsd / eurToUsd).toFixed(2)),
        ebayRefUsd: Number((mUsd * 1.05).toFixed(2)),
        sourceLabel: 'Precio manual',
        isLive: false
      };
    }

    // Cálculo desde datos en vivo
    let tcgUsd = null;
    if (live) {
      if (isRev && live.tcgplayerRevUsd) tcgUsd = live.tcgplayerRevUsd;
      else if (isHit && live.tcgplayerHoloUsd) tcgUsd = live.tcgplayerHoloUsd;
      else tcgUsd = live.tcgplayerUsd || live.tcgplayerHoloUsd || live.tcgplayerRevUsd;
    }

    let cmEur = null;
    if (live) {
      cmEur = (isRev && live.cardmarketRevEur) ? live.cardmarketRevEur : live.cardmarketEur;
    }

    // Respaldo inteligente si no hay dato vivo aún
    let fallbackUsd = 0.15;
    if (cardObj.set === 'MEE') fallbackUsd = 0.08;
    else if (cardObj.set === 'MEE30') fallbackUsd = 0.85;
    else if (known) {
      fallbackUsd = (isRev && known.revUsd) ? known.revUsd : known.usd;
    } else if (isHit) {
      fallbackUsd = 2.00;
    } else if ((cardObj.promo || 0) > 0) {
      fallbackUsd = 1.50;
    } else if (isRev) {
      fallbackUsd = 0.35;
    }

    const finalTcgUsd = tcgUsd != null ? Number(tcgUsd) : (cmEur != null ? Number((cmEur * eurToUsd).toFixed(2)) : fallbackUsd);
    const finalCmEur = cmEur != null ? Number(cmEur) : Number((finalTcgUsd / eurToUsd).toFixed(2));
    const finalEbayUsd = live?.ebayRefUsd != null ? Number(live.ebayRefUsd) : Number((finalTcgUsd * 1.06).toFixed(2));
    const isLive = Boolean(tcgUsd != null || cmEur != null);

    return {
      primaryUsd: finalTcgUsd,
      tcgplayerUsd: finalTcgUsd,
      cardmarketEur: finalCmEur,
      ebayRefUsd: finalEbayUsd,
      sourceLabel: isLive ? 'En vivo (TCGdex)' : 'Referencia base',
      isLive
    };
  }

  async function syncOwnedPrices(cardsDict, allSets, eurToUsd, onProgress) {
    const owned = Object.values(cardsDict).filter(c => (c.normal + c.reverse + c.hit + c.promo) > 0);
    const setMap = Object.fromEntries(allSets.map(s => [s.id, s]));

    // Primero hidrata los sets que tienen tcgdexId
    const neededSets = [...new Set(owned.map(c => c.set))].map(id => setMap[id]).filter(s => s?.tcgdexId);
    for (const s of neededSets) {
      await hydrateSetFromTCGdex(s);
    }

    let updated = 0;
    for (let i = 0; i < owned.length; i++) {
      const c = owned[i];
      const s = setMap[c.set];
      if (s?.tcgdexId) {
        const p = await fetchLiveCardPrice(s, c.num, eurToUsd, true);
        if (p) updated++;
      }
      if (typeof onProgress === 'function') onProgress(i + 1, owned.length, updated);
    }
    apiCache.lastPriceSync = Date.now();
    saveCache();
    return updated;
  }

  function getCachedCardMeta(setId, num) {
    return apiCache.cards[`${setId}-${num}`] || null;
  }

  // =========================================================================
  // 3. ESCÁNER GEMINI VISION (CARTAS + CAJAS SELLADAS + EVALUADOR ESTADO)
  // =========================================================================
  function compressImageFile(fileOrDataUrl, maxSide = 1280, quality = 0.84) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;

      if (typeof fileOrDataUrl === 'string') {
        img.src = fileOrDataUrl;
      } else {
        const reader = new FileReader();
        reader.onload = () => { img.src = reader.result; };
        reader.onerror = reject;
        reader.readAsDataURL(fileOrDataUrl);
      }
    });
  }

  async function callGeminiVision(apiKey, dataUrl, promptText) {
    const cleanKey = String(apiKey || '').replace(/[\s"']+/g, '').trim();
    if (!cleanKey) throw new Error('Falta tu API Key de Gemini en Ajustes.');

    const base64 = dataUrl.split(',')[1];
    const mimeType = (dataUrl.match(/^data:([^;]+);/) || [])[1] || 'image/jpeg';
    // Modelos gratuitos vigentes en Gemini API (con respaldo automático)
    const models = [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite'
    ];

    let lastErr = null;
    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: promptText },
                { inline_data: { mime_type: mimeType, data: base64 } }
              ]
            }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json'
            }
          })
        });

        const json = await res.json();
        if (!res.ok) {
          const msg = json?.error?.message || `Error HTTP ${res.status}`;
          // Si la API Key no es válida, detenemos de inmediato y avisamos claro
          if (/api key not valid|api_key_invalid|permission denied/i.test(msg)) {
            throw new Error('Tu API Key de Gemini no es válida en este dispositivo. Revísala en Ajustes (debe empezar con AIza...) y presiona Guardar.');
          }
          lastErr = new Error(msg);
          continue;
        }
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        return JSON.parse(cleaned);
      } catch (err) {
        if (/API Key de Gemini no es válida/i.test(err.message || '')) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('No se pudo analizar la imagen con Gemini.');
  }

  // Modo A: Escanear carta Pokémon (con detección automática de set nuevo)
  async function scanCardWithAI(apiKey, dataUrl) {
    const prompt = `Eres un experto en Pokémon TCG. Analiza esta foto de una carta Pokémon y devuelve EXCLUSIVAMENTE un JSON válido con estas claves:
{
  "name": "Nombre exacto de la carta en inglés (ej: Mega Lucario ex, Pikachu, Golduck)",
  "setCode": "Código oficial de 3-5 letras en la esquina inferior izquierda (ej: MEG, PFL, MEP, MEP30, 30C, 30CC, DLR, SVI, PAL, OBF, MEW, PAR, TEF, TWM, SFA, SCR, SSP, PRE, JTG, DRI, etc.)",
  "setName": "Nombre completo de la expansión en inglés (ej: Mega Evolution, Phantasmal Flames, 30th Celebration, Delta Reign, Prismatic Evolutions, 151)",
  "number": "Número de la carta sin ceros iniciales si es numérico (ej: 104 o 8 o TG05)",
  "setTotal": 132,
  "variant": "normal | reverse | hit | promo",
  "rarity": "Rareza exacta (ej: Common, Uncommon, Rare, Holo Rare, Double Rare, Illustration Rare, Special Illustration Rare, Black Star Promo)",
  "language": "EN | JP | ES | KR",
  "estimatedUsd": 2.50,
  "confidence": "alta | media | baja",
  "notes": "Detalle breve útil (ej: Cosmos Holo, Full Art, sello 30th)"
}
Reglas:
- Si tiene estrella negra promo o dice MEP/SVP/SWSHP usa variant "promo".
- Si es ex, V, VMAX, VSTAR, IR, SIR, Full Art, Gold o Holo Rare usa variant "hit".
- Si brilla el cuerpo alrededor de la ilustración usa variant "reverse".
- Si es Energía básica del set Mega Evolution usa setCode "MEE" (o "MEE30" si es foil del 30th aniversario).
- Nunca inventes texto fuera del JSON.`;
    return await callGeminiVision(apiKey, dataUrl, prompt);
  }

  // Modo B: Escanear caja / producto sellado con precio de mercado
  async function scanBoxWithAI(apiKey, dataUrl) {
    const prompt = `Eres un tasador experto en productos sellados de Pokémon TCG. Analiza esta foto de una caja, blíster, lata, carpeta o Booster Bundle y devuelve EXCLUSIVAMENTE un JSON válido:
{
  "productName": "Nombre completo del producto sellado",
  "setCode": "Código corto de la expansión principal (ej: 30BINDER, MEP30, 30C, MEG, PFL, DLR, PRE, SVI, etc.)",
  "setName": "Nombre de la expansión asociada",
  "packs": 6,
  "promosIncluded": "Cartas promo o accesorios incluidos (ej: Carpeta 9 bolsillos + 5 sobres)",
  "estimatedMarketUsd": 55.00,
  "estimatedMarketEur": 50.00,
  "estimatedMarketHuf": 20000,
  "verdict": "Opinión corta en español sobre si conviene coleccionarla/abrirla y rango justo de precio",
  "confidence": "alta | media | baja"
}`;
    return await callGeminiVision(apiKey, dataUrl, prompt);
  }

  // Modo C: Evaluador de estado / PSA estimado desde el Inspector
  async function gradeCardWithAI(apiKey, dataUrl, cardLabel) {
    const prompt = `Evalúa visualmente el estado de esta carta Pokémon (${cardLabel}) para coleccionismo. Devuelve SOLO JSON válido:
{
  "condition": "NM | LP | MP | HP",
  "estimatedGrade": "PSA 9–10 | PSA 8–9 | PSA 7–8 | Raw",
  "centering": "Descripción breve del centrado",
  "edgesAndCorners": "Descripción breve de bordes y esquinas",
  "surface": "Descripción breve de superficie",
  "worthGrading": false,
  "advice": "Consejo directo en 1 frase en español"
}`;
    return await callGeminiVision(apiKey, dataUrl, prompt);
  }

  // Empareja o crea automáticamente un set detectado por el escáner
  async function resolveOrCreateSetForScan(scanResult, existingSets) {
    const rawCode = String(scanResult.setCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const rawName = String(scanResult.setName || '').trim();
    const lowerName = rawName.toLowerCase();

    // 1. Coincidencia directa con sets ya existentes (builtin o custom)
    const exact = existingSets.find(s =>
      s.id.toUpperCase() === rawCode ||
      s.code.toUpperCase() === rawCode ||
      (rawName && s.name.toLowerCase() === lowerName)
    );
    if (exact) return { set: exact, created: false };

    // 2. Coincidencia inteligente para alias conocidos
    if (lowerName.includes('30th') && lowerName.includes('binder')) {
      const s = existingSets.find(x => x.id === '30BINDER');
      if (s) return { set: s, created: false };
    }
    if (lowerName.includes('30th') && lowerName.includes('promo')) {
      const s = existingSets.find(x => x.id === 'MEP30');
      if (s) return { set: s, created: false };
    }
    if (lowerName.includes('classic collection')) {
      const s = existingSets.find(x => x.id === '30CC');
      if (s) return { set: s, created: false };
    }
    if (lowerName.includes('30th') || rawCode === '30TH') {
      const s = existingSets.find(x => x.id === '30C');
      if (s) return { set: s, created: false };
    }
    if (lowerName.includes('phantasmal')) {
      const s = existingSets.find(x => x.id === 'PFL');
      if (s) return { set: s, created: false };
    }
    if (lowerName.includes('delta reign')) {
      const s = existingSets.find(x => x.id === 'DLR');
      if (s) return { set: s, created: false };
    }
    if (lowerName.includes('mega evolution') && !lowerName.includes('promo')) {
      const s = existingSets.find(x => x.id === 'MEG');
      if (s) return { set: s, created: false };
    }

    // 3. Buscar en catálogo oficial TCGdex para importar nombre, total y fotos HD reales
    let officialMatch = null;
    try {
      const allOfficial = await fetchAllOfficialSets();
      officialMatch = allOfficial.find(o =>
        o.id.toUpperCase() === rawCode ||
        (lowerName && o.name.toLowerCase() === lowerName) ||
        (lowerName && lowerName.length > 3 && o.name.toLowerCase().includes(lowerName))
      );
    } catch (_) {}

    const newId = rawCode || (officialMatch ? officialMatch.id.toUpperCase() : 'SET' + Date.now().toString().slice(-4));
    const newSet = {
      id: newId,
      code: rawCode || newId.slice(0, 5),
      group: 'custom',
      name: officialMatch?.name || rawName || `Colección ${newId}`,
      subtitle: officialMatch ? `Set oficial TCGdex · ${officialMatch.total} cartas` : 'Agregada automáticamente por escáner',
      total: Number(officialMatch?.total || scanResult.setTotal || 120),
      numOffset: 1,
      accent: 'brass',
      icon: 'pokeball',
      cdn: null,
      tcgdexId: officialMatch?.id || null,
      isCustom: true
    };

    if (newSet.tcgdexId) {
      const hydrated = await hydrateSetFromTCGdex(newSet);
      if (hydrated?.serieId) newSet.tcgdexSerie = hydrated.serieId;
    }

    return { set: newSet, created: true };
  }

  return {
    padNum,
    buildEnergyDataUrl,
    buildPlaceholderDataUrl,
    getCardImageSources,
    fetchAllOfficialSets,
    hydrateSetFromTCGdex,
    fetchLiveCardPrice,
    getThreeMarketPrices,
    syncOwnedPrices,
    getCachedCardMeta,
    getLastPriceSync: () => apiCache.lastPriceSync || 0,
    compressImageFile,
    scanCardWithAI,
    scanBoxWithAI,
    gradeCardWithAI,
    resolveOrCreateSetForScan
  };
})();
