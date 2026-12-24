/* ==========================================================================
   DATA.JS — Catálogo base, Colecciones, Inventario inicial y Vectores SVG
   ========================================================================== */
window.TCG_DATA = (() => {
  const RATE_EUR = 0.002722;
  const RATE_CLP = 3.032;
  const DEFAULT_EUR_TO_USD = 1.09;

  // Catálogo integrado de sets (los visibles por defecto se controlan en DEFAULT_ACTIVE_SETS)
  const BUILTIN_SETS = [
    // Grupo: 30th Celebration
    {
      id: 'MEP30', code: 'MEP30', group: '30th', name: 'Promos 30th Celebration',
      subtitle: 'Black Star Promos · Ditto MEP 106', total: 10, numOffset: 101,
      accent: 'plum', icon: 'ditto', cdn: null, tcgdexId: null
    },
    {
      id: '30BINDER', code: '30B', group: '30th', name: '30th Binder Collection',
      subtitle: 'Carpeta 9 bolsillos + 5 sobres 30th', total: 161, numOffset: 1,
      accent: 'brass', icon: 'pikachu', cdn: null, tcgdexId: null, is30thPool: true
    },
    {
      id: '30C', code: '30C', group: '30th', name: '30th Celebration (Set Principal)',
      subtitle: '30 Pikachus · Mew RGB · SIR', total: 161, numOffset: 1,
      accent: 'plum', icon: 'pikachu', cdn: null, tcgdexId: null, is30thPool: true
    },
    {
      id: '30CC', code: '30CC', group: '30th', name: 'Classic Collection (30th)',
      subtitle: 'Reimpresiones clásicas foil', total: 30, numOffset: 1,
      accent: 'brass', icon: 'pokeball', cdn: null, tcgdexId: null
    },
    {
      id: 'MEE30', code: 'MEE30', group: '30th', name: 'Energías Foil YOSHIROTTEN',
      subtitle: 'Energías holográficas de aniversario', total: 8, numOffset: 9,
      accent: 'steel', icon: 'energy', cdn: null, tcgdexId: null
    },

    // Grupo: Era Mega Evolution
    {
      id: 'MEG', code: 'MEG', group: 'mega', name: 'Mega Evolution Base',
      subtitle: '#001–#132 Base · #133–#188 Secretas', total: 188, numOffset: 1,
      accent: 'sage', icon: 'megaLucario', cdn: 'MEG', tcgdexId: 'me01'
    },
    {
      id: 'PFL', code: 'PFL', group: 'mega', name: 'Phantasmal Flames',
      subtitle: '#001–#094 Base · #095–#130 Secretas', total: 130, numOffset: 1,
      accent: 'brass', icon: 'megaCharizardX', cdn: 'PFL', tcgdexId: 'me02'
    },
    {
      id: 'MEP', code: 'MEP', group: 'mega', name: 'Promos Mega Evolution',
      subtitle: 'Black Star Promos · Golduck #008', total: 20, numOffset: 1,
      accent: 'steel', icon: 'golduck', cdn: 'MEP', tcgdexId: 'mep'
    },
    {
      id: 'MEE', code: 'MEE', group: 'mega', name: 'Energías Básicas (MEE)',
      subtitle: 'Energías básicas Mega Evolution', total: 8, numOffset: 1,
      accent: 'steel', icon: 'energy', cdn: null, tcgdexId: null
    },
    {
      id: 'DLR', code: 'DLR', group: 'mega', name: 'Delta Reign (ME06)',
      subtitle: 'Expansión Mega Rayquaza ex', total: 160, numOffset: 1,
      accent: 'sage', icon: 'megaRayquaza', cdn: null, tcgdexId: 'me06'
    },

    // Grupo: Otros / Externos
    {
      id: 'EXT', code: 'EXT', group: 'other', name: 'Otros Sets',
      subtitle: 'Cartas sueltas o de colecciones especiales', total: 0, numOffset: 1,
      accent: 'steel', icon: 'pokeball', cdn: null, tcgdexId: null, dynamic: true
    }
  ];

  // Solo las colecciones que realmente tienes al inicio
  const DEFAULT_ACTIVE_SETS = ['MEP30', 'MEG', 'PFL', 'MEP', 'MEE'];

  const GROUP_META = {
    '30th':   { title: '30th Celebration', icon: 'pikachu' },
    'mega':   { title: 'Era Mega Evolution', icon: 'megaLucario' },
    'custom': { title: 'Colecciones Agregadas', icon: 'pokeball' },
    'other':  { title: 'Otros Sets', icon: 'pokeball' }
  };

  // Energías MEE (#001–#008) & MEE30 (#009–#016)
  const ENERGY_INFO = {
    1:  { name: 'Basic Grass Energy',           short: 'Grass',          c1: '#4f9d7a', c2: '#143326' },
    2:  { name: 'Basic Fire Energy',            short: 'Fire',           c1: '#d97745', c2: '#5c2214' },
    3:  { name: 'Basic Water Energy',           short: 'Water',          c1: '#5b8fb9', c2: '#15314b' },
    4:  { name: 'Basic Lightning Energy',       short: 'Lightning',      c1: '#d4b24c', c2: '#4d3b0e' },
    5:  { name: 'Basic Psychic Energy',         short: 'Psychic',        c1: '#9d7bc4', c2: '#351f4d' },
    6:  { name: 'Basic Fighting Energy',        short: 'Fighting',       c1: '#c47b4e', c2: '#4f2812' },
    7:  { name: 'Basic Darkness Energy',        short: 'Darkness',       c1: '#64748b', c2: '#0f172a' },
    8:  { name: 'Basic Metal Energy',           short: 'Metal',          c1: '#9fb0c2', c2: '#243040' },
    9:  { name: 'Grass Energy Foil (30th)',     short: 'Grass 30th',     c1: '#52b788', c2: '#0b2e20', foil: true },
    10: { name: 'Fire Energy Foil (30th)',      short: 'Fire 30th',      c1: '#e07a5f', c2: '#4f1614', foil: true },
    11: { name: 'Water Energy Foil (30th)',     short: 'Water 30th',     c1: '#5fa8d3', c2: '#0c2b45', foil: true },
    12: { name: 'Lightning Energy Foil (30th)', short: 'Lightning 30th', c1: '#e9c46a', c2: '#4f3a0a', foil: true },
    13: { name: 'Psychic Energy Foil (30th)',   short: 'Psychic 30th',   c1: '#b583e0', c2: '#2f154d', foil: true },
    14: { name: 'Fighting Energy Foil (30th)',  short: 'Fighting 30th',  c1: '#d98a5b', c2: '#4f200b', foil: true },
    15: { name: 'Darkness Energy Foil (30th)',  short: 'Darkness 30th',  c1: '#7e8fa6', c2: '#090d16', foil: true },
    16: { name: 'Metal Energy Foil (30th)',     short: 'Metal 30th',     c1: '#cbd5e1', c2: '#1b2433', foil: true }
  };

  // Precios de respaldo en USD
  const KNOWN_CARDS = {
    'MEG-4':   { name: 'Exeggcute', rarity: 'Common', usd: 0.12 },
    'MEG-10':  { name: 'Meganium', rarity: 'Holo Rare ★', usd: 0.85, revUsd: 0.45 },
    'MEG-12':  { name: 'Celebi', rarity: 'Uncommon', usd: 0.25 },
    'MEG-16':  { name: 'Nincada', rarity: 'Common', usd: 0.10 },
    'MEG-24':  { name: 'Pyroar', rarity: 'Uncommon', usd: 0.18 },
    'MEG-25':  { name: 'Volcanion', rarity: 'Uncommon', usd: 0.22 },
    'MEG-53':  { name: 'Heliolisk', rarity: 'Uncommon', usd: 0.15 },
    'MEG-64':  { name: 'Xerneas', rarity: 'Rare', usd: 0.35, revUsd: 0.55 },
    'MEG-88':  { name: 'Yveltal', rarity: 'Holo Rare ★', usd: 0.90 },
    'MEG-91':  { name: 'Shroodle', rarity: 'Common', usd: 0.10 },
    'MEG-104': { name: 'Mega Kangaskhan ex', rarity: 'Double Rare ★★', usd: 2.50 },
    'MEG-128': { name: 'Strange Timepiece', rarity: 'Uncommon Trainer', usd: 0.20, revUsd: 0.40 },
    'MEG-132': { name: "Wally's Compassion", rarity: 'Uncommon Trainer', usd: 0.25 },
    'MEG-133': { name: 'Bulbasaur', rarity: 'Illustration Rare ★', usd: 17.00 },
    'MEG-134': { name: 'Ivysaur', rarity: 'Illustration Rare ★', usd: 15.00 },
    'MEG-138': { name: 'Vulpix', rarity: 'Illustration Rare ★', usd: 15.00 },
    'MEG-177': { name: 'Mega Venusaur ex', rarity: 'Special Illustration Rare ★★', usd: 100.00 },
    'MEG-178': { name: 'Mega Gardevoir ex', rarity: 'Special Illustration Rare ★★', usd: 136.00 },
    'MEG-179': { name: 'Mega Lucario ex', rarity: 'Special Illustration Rare ★★', usd: 137.00 },
    'MEG-180': { name: 'Mega Absol ex', rarity: 'Special Illustration Rare ★★', usd: 38.00 },
    'MEG-181': { name: 'Mega Latias ex', rarity: 'Special Illustration Rare ★★', usd: 53.00 },
    'MEG-182': { name: 'Mega Kangaskhan ex', rarity: 'Special Illustration Rare ★★', usd: 43.00 },
    'MEG-184': { name: "Lillie's Determination", rarity: 'Special Illustration Rare ★★', usd: 43.00 },
    'MEG-187': { name: 'Mega Gardevoir ex', rarity: 'Mega Hyper Rare ★★★', usd: 141.00 },
    'MEG-188': { name: 'Mega Lucario ex', rarity: 'Mega Hyper Rare ★★★', usd: 173.00 },

    'PFL-1':   { name: 'Oddish', rarity: 'Promo Blíster Cosmos Holo', usd: 1.40 },
    'PFL-2':   { name: 'Gloom', rarity: 'Promo Blíster Cosmos Holo', usd: 1.50 },
    'PFL-3':   { name: 'Vileplume', rarity: 'Promo Blíster Cosmos Holo', usd: 2.10 },
    'PFL-56':  { name: 'Mega Gengar ex', rarity: 'Double Rare ★★', usd: 2.50 },
    'PFL-61':  { name: 'Mega Sharpedo ex', rarity: 'Double Rare ★★', usd: 1.50 },
    'PFL-109': { name: 'Mega Charizard X ex', rarity: 'Ultra Rare ★★', usd: 18.00 },
    'PFL-125': { name: 'Mega Charizard X ex', rarity: 'Special Illustration Rare ★★', usd: 504.00 },
    'PFL-127': { name: 'Mega Sharpedo ex', rarity: 'Special Illustration Rare ★★', usd: 15.00 },
    'PFL-129': { name: 'Dawn', rarity: 'Special Illustration Rare ★★', usd: 17.00 },
    'PFL-130': { name: 'Mega Charizard X ex', rarity: 'Mega Hyper Rare ★★★', usd: 181.00 },

    'MEP-8':   { name: 'Golduck', rarity: 'Black Star Promo Cosmos Holo', usd: 2.20 },

    'MEP30-101': { name: 'Pikachu (30th Promo)', rarity: '30th Black Star Promo', usd: 6.50 },
    'MEP30-102': { name: 'Eevee (2-Pack Blister)', rarity: '30th Black Star Promo', usd: 5.00 },
    'MEP30-103': { name: 'Articuno (Poster Promo)', rarity: '30th Black Star Promo', usd: 4.50 },
    'MEP30-104': { name: 'Zapdos (Poster Promo)', rarity: '30th Black Star Promo', usd: 4.50 },
    'MEP30-105': { name: 'Moltres (Poster Promo)', rarity: '30th Black Star Promo', usd: 4.50 },
    'MEP30-106': { name: 'Ditto (Premium Collection)', rarity: '30th Full Art Promo', usd: 14.00 },
    'MEP30-107': { name: 'Nidorina (ETB Promo)', rarity: '30th Full Art Promo', usd: 9.00 },
    'MEP30-108': { name: 'Mewtwo (Figure Collection)', rarity: '30th Holo Promo', usd: 11.00 },
    'MEP30-109': { name: 'Sylveon ex (Tin Promo)', rarity: '30th ex Promo', usd: 8.50 },
    'MEP30-110': { name: 'Greninja ex (Tin Promo)', rarity: '30th ex Promo', usd: 9.50 },

    '30C-149': { name: 'Pikachu ex', rarity: 'Special Illustration Rare ★★', usd: 52.00 },
    '30C-150': { name: 'Pikachu ex', rarity: 'Special Illustration Rare ★★', usd: 48.00 },
    '30C-151': { name: 'Mewtwo ex', rarity: 'Special Illustration Rare ★★', usd: 45.00 },
    '30C-152': { name: 'Mew ex', rarity: 'Special Illustration Rare ★★', usd: 50.00 },
    '30C-153': { name: 'Sylveon ex', rarity: 'Special Illustration Rare ★★', usd: 42.00 },
    '30C-154': { name: 'Gengar ex', rarity: 'Special Illustration Rare ★★', usd: 46.00 },
    '30C-159': { name: 'Mew Red (R/RGB)', rarity: 'Prismatic RGB Rare', usd: 3200.00 },
    '30C-160': { name: 'Mew Green (G/RGB)', rarity: 'Prismatic RGB Rare', usd: 2950.00 },
    '30C-161': { name: 'Mew Blue (B/RGB)', rarity: 'Prismatic RGB Rare', usd: 3850.00 },

    'DLR-138': { name: 'Mega Rayquaza ex', rarity: 'Special Illustration Rare ★★', usd: 295.00 }
  };

  for (let i = 23; i <= 52; i++) {
    const label = `Pikachu (${String(i - 22).padStart(2, '0')}/30)`;
    KNOWN_CARDS[`30C-${i}`] = { name: label, rarity: 'Pikachu Rare ⚡', usd: 1.80 };
    KNOWN_CARDS[`30BINDER-${i}`] = { name: label, rarity: 'Pikachu Rare ⚡', usd: 1.80 };
  }

  const CLASSIC_NAMES = [
    'Pikachu', 'Charizard', 'Blastoise', 'Venusaur', 'Mewtwo',
    'Umbreon', 'Rayquaza', 'Lugia', 'Ho-Oh', 'Gardevoir',
    'Shining Celebi', 'Dark Tyranitar', 'Scizor ex', 'Metagross', 'Palkia LV.X',
    'Gengar', 'Darkrai & Cresselia LEGEND (Top)', 'Darkrai & Cresselia LEGEND (Bottom)', 'N', 'Genesect EX',
    'M Gardevoir EX', 'Greninja BREAK', 'Solgaleo GX', 'Buzzwole GX', 'Pikachu & Zekrom GX',
    'Zacian V', 'Raikou', 'Mew VMAX', 'Arceus VSTAR', 'Magikarp'
  ];
  CLASSIC_NAMES.forEach((n, idx) => {
    const usd = n === 'Charizard' ? 135 : n === 'Lugia' ? 134 : 6.50;
    KNOWN_CARDS[`30CC-${idx + 1}`] = { name: n, rarity: 'Classic Collection Foil', usd };
  });

  function mkCard(set, num, counts = {}, customName = '', extra = {}) {
    return {
      set, num,
      normal:  counts.normal  || 0,
      reverse: counts.reverse || 0,
      hit:     counts.hit     || 0,
      promo:   counts.promo   || 0,
      name: customName,
      notes: extra.notes || '',
      lang: extra.lang || 'EN',
      cond: extra.cond || 'NM',
      customImage: extra.customImage || '',
      hdImage: extra.hdImage || '',
      extSetName: extra.extSetName || '',
      extRarity: extra.extRarity || '',
      manualUsd: extra.manualUsd ?? null
    };
  }

  // Tus 59 cartas verificadas exactas (51 casillas únicas)
  function buildInitialCards() {
    const c = {};
    const add = (set, num, counts, name = '') => { c[`${set}-${num}`] = mkCard(set, num, counts, name); };

    add('MEP', 8, { promo: 1 }, 'Golduck');

    add('PFL', 1,  { promo: 1 }, 'Oddish');
    add('PFL', 2,  { promo: 1 }, 'Gloom');
    add('PFL', 3,  { promo: 1 }, 'Vileplume');
    add('PFL', 27, { normal: 1 });
    add('PFL', 33, { reverse: 1 });
    add('PFL', 38, { normal: 1 });
    add('PFL', 42, { normal: 1 });
    add('PFL', 48, { normal: 1 });
    add('PFL', 51, { normal: 1 });
    add('PFL', 61, { hit: 1 }, 'Mega Sharpedo ex');
    add('PFL', 64, { normal: 1 });
    add('PFL', 81, { reverse: 1 });
    add('PFL', 91, { normal: 1 });

    add('MEG', 4,   { normal: 1 }, 'Exeggcute');
    add('MEG', 10,  { hit: 2, reverse: 1 }, 'Meganium');
    add('MEG', 12,  { normal: 2 }, 'Celebi');
    add('MEG', 16,  { normal: 1 }, 'Nincada');
    add('MEG', 24,  { normal: 1 }, 'Pyroar');
    add('MEG', 25,  { normal: 1 }, 'Volcanion');
    add('MEG', 32,  { normal: 1 });
    add('MEG', 33,  { normal: 1 });
    add('MEG', 41,  { normal: 1 });
    add('MEG', 53,  { normal: 2 }, 'Heliolisk');
    add('MEG', 54,  { normal: 1 });
    add('MEG', 61,  { normal: 1 });
    add('MEG', 64,  { reverse: 2 }, 'Xerneas');
    add('MEG', 65,  { normal: 1 });
    add('MEG', 68,  { normal: 1 });
    add('MEG', 70,  { reverse: 1 });
    add('MEG', 71,  { reverse: 1 });
    add('MEG', 81,  { normal: 1 });
    add('MEG', 84,  { normal: 1 });
    add('MEG', 88,  { hit: 1 }, 'Yveltal');
    add('MEG', 91,  { normal: 1 }, 'Shroodle');
    add('MEG', 93,  { reverse: 1 });
    add('MEG', 96,  { normal: 1 });
    add('MEG', 102, { normal: 1 });
    add('MEG', 103, { normal: 1 });
    add('MEG', 104, { hit: 1 }, 'Mega Kangaskhan ex');
    add('MEG', 106, { normal: 1 });
    add('MEG', 112, { normal: 1 });
    add('MEG', 117, { normal: 1 });
    add('MEG', 121, { normal: 1 });
    add('MEG', 124, { reverse: 1 });
    add('MEG', 128, { normal: 1, reverse: 1 }, 'Strange Timepiece');
    add('MEG', 130, { normal: 1 });
    add('MEG', 132, { normal: 1 }, "Wally's Compassion");

    add('MEE', 2, { normal: 1 }, 'Basic Fire Energy');
    add('MEE', 3, { normal: 1 }, 'Basic Water Energy');
    add('MEE', 8, { normal: 3 }, 'Basic Metal Energy');

    return c;
  }

  const INITIAL_BOXES = [
    { id: 'b1', name: 'Mega Evolution 3-Pack Blister – Golduck', detail: '3 sobres MEG + Promo Golduck MEP 008', packs: 3, priceFt: 8000, status: 'Abierto', defaultSet: 'MEG' },
    { id: 'b2', name: 'Enhanced 2-Pack Blister – Oddish, Gloom & Vileplume', detail: '1 sobre MEG + 1 sobre PFL + 3 promos', packs: 2, priceFt: 6000, status: 'Abierto', defaultSet: 'PFL' },
    { id: 'b3', name: '30th Celebration Ditto Premium Collection', detail: '8 sobres 30th (48 foil) + Ditto Promo MEP 106 + marco acrílico', packs: 8, priceFt: 20000, status: 'Por abrir', defaultSet: 'MEP30' },
    { id: 'b4', name: '30th Celebration Binder Collection', detail: '5 sobres 30th (30 foil) + Carpeta 9 bolsillos 30th', packs: 5, priceFt: 18000, status: 'Por abrir', defaultSet: '30BINDER' }
  ];

  // =========================================================================
  // VECTORES SVG PERSONALIZADOS (Estética Obsidian & Brass — Cero emojis)
  // =========================================================================
  const SVG_ICONS = {
    // Mew con moneda/símbolo de dinero para Calculadora de Intercambio
    mewMoney: (cls = 'w-5 h-5') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M10 11L7.5 4.8C7.2 4 8.2 3.4 8.8 4L14.2 8.8C15.5 8.3 17 8.1 18.5 8.3L23.2 4C23.8 3.4 24.8 4 24.5 4.8L22.2 10.8C24.2 12.6 25.2 15.1 24.8 17.8C24.2 21.8 20.6 24.2 16.4 24.2C11.9 24.2 8.4 21.3 8.4 16.8C8.4 14.5 9 12.4 10 11Z" fill="rgba(157,123,196,0.18)" stroke="#e0bc68" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M13 15.2C13.6 14.5 14.4 14.5 14.9 15.2M18.6 15.2C19.2 14.5 20 14.5 20.5 15.2" stroke="#eef2f7" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M15.8 18.6C16.4 19.3 17.5 19.3 18.1 18.6" stroke="#e0bc68" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M9.2 21.6C5.6 23.2 4.8 27.6 8.2 29.5C11.2 31.2 14.4 29 15.2 26.8" stroke="#c9a24b" stroke-width="1.7" stroke-linecap="round"/>
        <circle cx="26.5" cy="25.5" r="7.2" fill="#111620" stroke="#e0bc68" stroke-width="1.8"/>
        <path d="M26.5 21.4V29.6M28.6 23.3C28.1 22.6 27.3 22.3 26.4 22.3C25.1 22.3 24.3 23 24.3 23.9C24.3 24.9 25.1 25.3 26.5 25.6C27.9 25.9 28.7 26.3 28.7 27.3C28.7 28.3 27.8 29 26.4 29C25.3 29 24.5 28.6 24 27.9" stroke="#e0bc68" stroke-width="1.5" stroke-linecap="round"/>
      </svg>`,

    // Pokébola con lente de cámara para Escanear
    pokeballCam: (cls = 'w-5 h-5') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M5 10V6.5C5 5.7 5.7 5 6.5 5H10M26 5H29.5C30.3 5 31 5.7 31 6.5V10M31 26V29.5C31 30.3 30.3 31 29.5 31H26M10 31H6.5C5.7 31 5 30.3 5 29.5V26" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>
        <circle cx="18" cy="18" r="10.2" stroke="currentColor" stroke-width="2"/>
        <path d="M8.1 17.3A10 10 0 0 1 27.9 17.3H22.2A4.4 4.4 0 0 0 13.8 17.3H8.1Z" fill="currentColor" fill-opacity="0.22"/>
        <path d="M8 18H13.6M22.4 18H28" stroke="currentColor" stroke-width="2"/>
        <circle cx="18" cy="18" r="4.4" fill="#0a0d12" stroke="currentColor" stroke-width="2"/>
        <circle cx="18" cy="18" r="1.9" fill="currentColor"/>
        <circle cx="19.3" cy="16.7" r="0.7" fill="#0a0d12"/>
      </svg>`,

    // Pikachu (30th Celebration & 30th Binder)
    pikachu: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M10.5 14L6.2 4.5C5.9 3.8 6.8 3.2 7.4 3.7L14.5 10.2C16.8 9.6 19.2 9.6 21.5 10.2L28.6 3.7C29.2 3.2 30.1 3.8 29.8 4.5L25.5 14C27.4 16 28.2 18.6 27.8 21.6C27.1 26.8 22.8 30 18 30C13.2 30 8.9 26.8 8.2 21.6C7.8 18.6 8.6 16 10.5 14Z" fill="rgba(224,188,104,0.14)" stroke="#e0bc68" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M6.4 4.7L9.5 7.5L8.2 9.6L6.4 4.7ZM29.6 4.7L26.5 7.5L27.8 9.6L29.6 4.7Z" fill="#e0bc68"/>
        <circle cx="13.8" cy="18.8" r="1.5" fill="#eef2f7"/>
        <circle cx="22.2" cy="18.8" r="1.5" fill="#eef2f7"/>
        <circle cx="11.2" cy="22.8" r="2.1" fill="#d96b6b" opacity="0.85"/>
        <circle cx="24.8" cy="22.8" r="2.1" fill="#d96b6b" opacity="0.85"/>
        <path d="M16 22.4C16.8 23.3 17.5 23 18 22.2C18.5 23 19.2 23.3 20 22.4" stroke="#e0bc68" stroke-width="1.5" stroke-linecap="round"/>
      </svg>`,

    // Ditto (Promos 30th Celebration)
    ditto: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M10.5 11.5C12.2 8.2 15.2 9.6 17.8 9.6C20.4 9.6 22.5 7.5 25 10.2C26.8 12.1 26.2 14.5 28.4 16.5C30.8 18.6 30.6 23.4 27.5 26C24.8 28.2 21.8 27.6 18.4 28.2C15 28.8 10.6 29.2 8 26.4C5.4 23.6 5.6 19.4 7.8 17.2C9.6 15.4 8.9 14.5 10.5 11.5Z" fill="rgba(157,123,196,0.2)" stroke="#b898df" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="14.2" cy="17.2" r="1.2" fill="#eef2f7"/>
        <circle cx="21.8" cy="17.2" r="1.2" fill="#eef2f7"/>
        <path d="M13 21.2C15.5 23.4 20.5 23.4 23 21.2" stroke="#eef2f7" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`,

    // Mega Lucario (Mega Evolution Base)
    megaLucario: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12.5 13L9 4.5L16.2 10.5H19.8L27 4.5L23.5 13L27.5 19.5L23.5 24.5L18 30.5L12.5 24.5L8.5 19.5L12.5 13Z" fill="rgba(79,157,122,0.16)" stroke="#5b8fb9" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M10.5 18L15.5 19.5L18 17.5L20.5 19.5L25.5 18" stroke="#eef2f7" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M13.2 16.8L15.6 17.6M22.8 16.8L20.4 17.6" stroke="#d96b6b" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M18 10.5V15.5" stroke="#e0bc68" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`,

    // Mega Charizard X (Phantasmal Flames)
    megaCharizardX: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M11 13L6 5.5L15 10.5L18 8L21 10.5L30 5.5L25 13L27.5 21L18 29.5L8.5 21L11 13Z" fill="rgba(91,143,185,0.18)" stroke="#5b8fb9" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M12.5 17.2L15.8 18.8M23.5 17.2L20.2 18.8" stroke="#d96b6b" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M10.5 23C7.2 23.4 5.5 26 7.5 28.4C9.2 27.6 10.8 26.2 11.8 24.8M25.5 23C28.8 23.4 30.5 26 28.5 28.4C26.8 27.6 25.2 26.2 24.2 24.8" stroke="#7dd3fc" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`,

    // Golduck (Promos Mega Evolution)
    golduck: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M13 11L11 5.5L16 9.5L18 4.5L20 9.5L25 5.5L23 11C26.2 13.4 27.4 17.8 25.8 22.2C24.4 26 21.4 28.5 18 28.5C14.6 28.5 11.6 26 10.2 22.2C8.6 17.8 9.8 13.4 13 11Z" fill="rgba(91,143,185,0.18)" stroke="#5b8fb9" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="18" cy="14" r="2.2" fill="#d96b6b"/>
        <path d="M13 21.5C15.5 20.2 20.5 20.2 23 21.5L20.5 25.2H15.5L13 21.5Z" fill="rgba(224,188,104,0.22)" stroke="#e0bc68" stroke-width="1.5" stroke-linejoin="round"/>
      </svg>`,

    // Mega Rayquaza (Delta Reign)
    megaRayquaza: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M6 12L14 14L18 6L22 14L30 12L25 20L28 27L18 24L8 27L11 20L6 12Z" fill="rgba(79,157,122,0.18)" stroke="#4f9d7a" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M14 18.5L18 20.5L22 18.5" stroke="#e0bc68" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="18" cy="14" r="2" fill="#e0bc68"/>
      </svg>`,

    // Energía (MEE / MEE30)
    energy: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="12" fill="rgba(91,143,185,0.14)" stroke="#5b8fb9" stroke-width="1.8"/>
        <polygon points="19.5,8.5 12.2,19 17.6,19 16.5,27.5 23.8,17 18.4,17" fill="#e0bc68"/>
      </svg>`,

    // Jirachi — Pokémon Estrella de los Deseos (Carpeta Favoritos y Avatar)
    jirachi: (cls = 'w-5 h-5') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 3.5L21.9 11.6L30.8 12.2L24.2 18.2L26.2 27L18 22.8L9.8 27L11.8 18.2L5.2 12.2L14.1 11.6L18 3.5Z" fill="rgba(224,188,104,0.2)" stroke="#e0bc68" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="18" cy="18.2" r="5.3" fill="#111620" stroke="#eef2f7" stroke-width="1.35"/>
        <circle cx="16.1" cy="17.8" r="1" fill="#eef2f7"/>
        <circle cx="19.9" cy="17.8" r="1" fill="#eef2f7"/>
        <path d="M16.8 20.1C17.4 20.7 18.6 20.7 19.2 20.1" stroke="#e0bc68" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M9.6 13.8L7.2 17.6M26.4 13.8L28.8 17.6" stroke="#5b8fb9" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M18 26.8V31.5" stroke="#e0bc68" stroke-width="1.4" stroke-linecap="round" opacity="0.7"/>
      </svg>`,

    // Gengar (Avatar coleccionista)
    gengar: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M7.5 14.5L6.5 5.5L13.5 10.5L16 8L18 10.2L20 8L22.5 10.5L29.5 5.5L28.5 14.5C30.3 17.4 30.4 21.8 28.2 25.4C25.8 29.2 22.2 30.5 18 30.5C13.8 30.5 10.2 29.2 7.8 25.4C5.6 21.8 5.7 17.4 7.5 14.5Z" fill="rgba(157,123,196,0.22)" stroke="#b898df" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M11.8 16.5L16.2 19L12.6 19.4L11.8 16.5ZM24.2 16.5L19.8 19L23.4 19.4L24.2 16.5Z" fill="#d96b6b"/>
        <path d="M11.5 23.2C14.8 25.8 21.2 25.8 24.5 23.2" stroke="#eef2f7" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M14.5 24.4V25.5M18 24.9V26M21.5 24.4V25.5" stroke="#eef2f7" stroke-width="1.2" stroke-linecap="round"/>
      </svg>`,

    // Pokébola sobria (Sets generales / externos)
    pokeball: (cls = 'w-6 h-6') => `
      <svg class="${cls}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="18" r="12.5" fill="#111620" stroke="#c9a24b" stroke-width="1.9"/>
        <path d="M5.7 17.2A12.4 12.4 0 0 1 30.3 17.2H22.8A4.8 4.8 0 0 0 13.2 17.2H5.7Z" fill="rgba(201,162,75,0.2)"/>
        <path d="M5.6 18H13.1M22.9 18H30.4" stroke="#c9a24b" stroke-width="1.9"/>
        <circle cx="18" cy="18" r="4.2" fill="#0a0d12" stroke="#e0bc68" stroke-width="1.9"/>
        <circle cx="18" cy="18" r="1.5" fill="#e0bc68"/>
      </svg>`
  };

  function getIcon(name, cls = 'w-6 h-6') {
    const fn = SVG_ICONS[name] || SVG_ICONS.pokeball;
    return fn(cls);
  }

  const TRAINER_AVATARS = [
    { id: 'jirachi',        label: 'Jirachi' },
    { id: 'pikachu',        label: 'Pikachu' },
    { id: 'mewMoney',       label: 'Mew' },
    { id: 'gengar',         label: 'Gengar' },
    { id: 'megaCharizardX', label: 'Charizard X' },
    { id: 'megaLucario',    label: 'Lucario' },
    { id: 'megaRayquaza',   label: 'Rayquaza' },
    { id: 'ditto',          label: 'Ditto' }
  ];

  return {
    RATE_EUR,
    RATE_CLP,
    DEFAULT_EUR_TO_USD,
    BUILTIN_SETS,
    DEFAULT_ACTIVE_SETS,
    GROUP_META,
    ENERGY_INFO,
    KNOWN_CARDS,
    mkCard,
    buildInitialCards,
    INITIAL_BOXES,
    TRAINER_AVATARS,
    getIcon
  };
})();
