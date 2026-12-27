// Furniture Gallery — Live Supabase + Local Fallback Application Logic
const CFG = window.FG_CONFIG;
const IMG = window.FG_IMAGES;

function waSvg(cls = 'w-4 h-4') {
  return `<svg class="${cls} shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .09 5.37.09 11.97c0 2.11.55 4.17 1.6 5.99L0 24l6.21-1.63a11.93 11.93 0 0 0 5.85 1.49h.01c6.6 0 11.97-5.37 11.97-11.97 0-3.2-1.25-6.2-3.52-8.41ZM12.07 21.84h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.68.97.98-3.59-.24-.37a9.87 9.87 0 0 1-1.52-5.29c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.87-9.93 9.87Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.48-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.88.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35Z"/></svg>`;
}

// Supabase Client (optional until URL + Key are pasted in supabase-config.js)
const sbCfg = window.FG_SUPABASE_CONFIG || {};
const sb = (window.supabase && sbCfg.url && sbCfg.anonKey && sbCfg.url.startsWith('http'))
  ? window.supabase.createClient(sbCfg.url, sbCfg.anonKey)
  : null;

function todayKey() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  } catch (e) {
    return new Date().toISOString().slice(0, 10);
  }
}

let categories = (window.FG_CATEGORIES || []).map((c, i) => ({
  id: 'cat_' + i,
  name: c.name,
  img: c.img,
  sort_order: i
}));
let products = (window.FG_PRODUCTS || []).map(p => ({ ...p, img: IMG[p.imgKey] || p.img || IMG.hero }));
let socialLinks = [...(window.FG_DEFAULT_SOCIALS || [])];
let analytics = {
  visitors: 0,
  visitorsToday: 0,
  visitorsDate: todayKey(),
  totalClicks: 0,
  totalWish: 0,
  totalWa: 0,
  itemStats: {}
};

let adminPin = CFG.defaultAdminPin || '2026';
let categoryPicLimit = 15;
let offersBannerText = 'Limited-time showroom offers — tap WhatsApp for pricing.';
let prebuiltWaMsg = `Assalam-o-Alaikum ${CFG.brandName}! Please share prices and available stock for your Pre-Built furniture designs.`;

let customUploadedFile = null;
let customUploadedDataUrl = '';
let adminUploadedFile = null;
let adminUploadedDataUrl = '';
let deletedProductIds = [];
let productOverrides = {};
let welcomeAudio = null;

let state = {
  view: 'home',
  mainTab: 'Pre-Built',
  categoryFilter: 'All',
  sofaSubFilter: 'All',
  wishlist: [],
  adminUnlocked: false,
  isAudioPlaying: false,
  theme: 'dark'
};

// Restore local fallback state safely
function loadLocalFallback() {
  try {
    const sw = localStorage.getItem('fg_live_wishlist'); if (sw) state.wishlist = JSON.parse(sw);
    const ss = localStorage.getItem('fg_live_socials'); if (ss) socialLinks = JSON.parse(ss);
    const sa = localStorage.getItem('fg_live_analytics_v2'); if (sa) analytics = { ...analytics, ...JSON.parse(sa) };
    const sc = localStorage.getItem('fg_live_categories'); if (sc) categories = JSON.parse(sc);
    const sdel = localStorage.getItem('fg_deleted_products'); if (sdel) deletedProductIds = JSON.parse(sdel);
    const sov = localStorage.getItem('fg_product_overrides'); if (sov) productOverrides = JSON.parse(sov);

    if (deletedProductIds.length) products = products.filter(p => !deletedProductIds.includes(p.id));
    products = products.map(p => productOverrides[p.id] ? { ...p, ...productOverrides[p.id] } : p);

    const sp = localStorage.getItem('fg_live_custom_products');
    if (sp) {
      const extras = JSON.parse(sp);
      if (Array.isArray(extras) && extras.length) {
        const existingIds = new Set(products.map(p => p.id));
        products = [...extras.filter(x => !existingIds.has(x.id)), ...products];
      }
    }

    const savedPin = localStorage.getItem('fg_admin_pin'); if (savedPin) adminPin = savedPin;
    const savedLimit = parseInt(localStorage.getItem('fg_cat_pic_limit') || '15', 10);
    if (!isNaN(savedLimit) && savedLimit >= 1) categoryPicLimit = savedLimit;
    const savedBanner = localStorage.getItem('fg_offers_banner'); if (savedBanner) offersBannerText = savedBanner;
    const savedPbMsg = localStorage.getItem('fg_prebuilt_wa_msg'); if (savedPbMsg) prebuiltWaMsg = savedPbMsg;
  } catch (e) {}
}

function saveLocal() {
  try {
    localStorage.setItem('fg_live_wishlist', JSON.stringify(state.wishlist));
    localStorage.setItem('fg_live_socials', JSON.stringify(socialLinks));
    localStorage.setItem('fg_live_analytics_v2', JSON.stringify(analytics));
    localStorage.setItem('fg_live_categories', JSON.stringify(categories));
    localStorage.setItem('fg_deleted_products', JSON.stringify(deletedProductIds));
    localStorage.setItem('fg_product_overrides', JSON.stringify(productOverrides));
    const customOnly = products.filter(p => String(p.id).startsWith('u_'));
    localStorage.setItem('fg_live_custom_products', JSON.stringify(customOnly));
    localStorage.setItem('fg_admin_pin', adminPin);
    localStorage.setItem('fg_cat_pic_limit', String(categoryPicLimit));
    localStorage.setItem('fg_offers_banner', offersBannerText);
    localStorage.setItem('fg_prebuilt_wa_msg', prebuiltWaMsg);
  } catch (e) {
    showToast('Local storage full — connect Supabase for unlimited live sync');
  }
}

function updateSyncBadge(text, ok) {
  const b = document.getElementById('sb-status-badge');
  if (!b) return;
  b.textContent = text;
  b.className = `inline-flex items-center gap-1.5 text-[10px] tracking-[0.18em] uppercase px-3 py-1 border ${ok ? 'border-[#25D366]/50 text-[#59E48C]' : 'border-subtle text-muted-theme'}`;
}

// ==================== SUPABASE LIVE SYNC ====================
async function initSupabaseAndSync() {
  if (!sb) {
    updateSyncBadge('Local Mode (Add Supabase Keys)', false);
    recordVisitLocal();
    return;
  }
  updateSyncBadge('Connecting Supabase...', false);
  try {
    // 1. Settings
    const { data: setRows } = await sb.from('fg_settings').select('key, value');
    if (setRows && setRows.length) {
      setRows.forEach(r => {
        if (r.key === 'offers_banner') offersBannerText = r.value;
        if (r.key === 'prebuilt_wa_msg') prebuiltWaMsg = r.value;
        if (r.key === 'cat_pic_limit') categoryPicLimit = parseInt(r.value, 10) || 15;
        if (r.key === 'admin_pin') adminPin = r.value;
      });
    }

    // 2. Categories (auto-seed once if table empty)
    const { data: catRows } = await sb.from('fg_categories').select('*').order('sort_order', { ascending: true });
    if (catRows && catRows.length) {
      categories = catRows.map(c => ({ id: c.id, name: c.name, img: c.img, sort_order: c.sort_order || 0 }));
    } else {
      const seedCats = categories.map((c, idx) => ({ id: c.id || ('cat_' + idx), name: c.name, img: c.img, sort_order: idx }));
      await sb.from('fg_categories').upsert(seedCats);
    }

    // 3. Products (auto-seed once if table empty)
    const { data: prodRows } = await sb.from('fg_products').select('*').order('created_at', { ascending: false });
    if (prodRows && prodRows.length) {
      products = prodRows.map(r => ({
        id: r.id,
        title: r.title,
        category: r.category,
        subCategory: r.sub_category || '',
        style: r.style || 'Modern',
        collectionType: r.collection_type || 'Pre-Built',
        isOffer: !!r.is_offer,
        material: r.material || 'Solid Wood & Custom Finish',
        dimensions: r.dimensions || 'Standard & Custom Sizes',
        img: r.img || IMG.hero,
        desc: r.description || ''
      }));
    } else {
      const seedProds = products.map(p => ({
        id: p.id,
        title: p.title,
        category: p.category,
        sub_category: p.subCategory || '',
        style: p.style || 'Modern',
        collection_type: p.collectionType || 'Pre-Built',
        is_offer: !!p.isOffer,
        material: p.material || 'Solid Wood & Custom Finish',
        dimensions: p.dimensions || 'Standard & Custom Sizes',
        img: p.img || IMG.hero,
        description: p.desc || ''
      }));
      await sb.from('fg_products').upsert(seedProds);
    }

    // 4. Socials (auto-seed once if table empty)
    const { data: socRows } = await sb.from('fg_socials').select('*').order('sort_order', { ascending: true });
    if (socRows && socRows.length) {
      socialLinks = socRows.map(s => ({ id: s.id, platform: s.platform, label: s.label, url: s.url }));
    } else {
      const seedSocs = socialLinks.map((s, i) => ({ id: s.id, platform: s.platform, label: s.label, url: s.url, sort_order: i }));
      await sb.from('fg_socials').upsert(seedSocs);
    }

    // 5. Global & per-item analytics
    const { data: anaRow } = await sb.from('fg_analytics').select('*').eq('id', 'main').single();
    const today = todayKey();
    if (anaRow) {
      analytics.visitors = anaRow.visitors_total || 0;
      analytics.visitorsToday = anaRow.visitors_date === today ? (anaRow.visitors_today || 0) : 0;
      analytics.visitorsDate = today;
      analytics.totalClicks = anaRow.total_clicks || 0;
      analytics.totalWish = anaRow.total_wish || 0;
      analytics.totalWa = anaRow.total_wa || 0;
    }

    const { data: statRows } = await sb.from('fg_item_stats').select('*');
    if (statRows && statRows.length) {
      analytics.itemStats = {};
      statRows.forEach(s => {
        analytics.itemStats[s.item_id] = { clicks: s.clicks || 0, wish: s.wish || 0, wa: s.wa || 0 };
      });
    }

    // Count unique session visit in Supabase
    if (!sessionStorage.getItem('fg_visit_counted')) {
      sessionStorage.setItem('fg_visit_counted', '1');
      analytics.visitors += 1;
      analytics.visitorsToday += 1;
      await sb.from('fg_analytics').upsert({
        id: 'main',
        visitors_total: analytics.visitors,
        visitors_today: analytics.visitorsToday,
        visitors_date: today,
        total_clicks: analytics.totalClicks,
        total_wish: analytics.totalWish,
        total_wa: analytics.totalWa,
        updated_at: new Date().toISOString()
      });
    }

    updateSyncBadge('Live · Supabase Connected', true);
    renderAll();
  } catch (err) {
    console.warn('Supabase sync issue:', err);
    updateSyncBadge('Offline Fallback (Check Keys)', false);
    recordVisitLocal();
  }
}

function recordVisitLocal() {
  const today = todayKey();
  if (analytics.visitorsDate !== today) {
    analytics.visitorsDate = today;
    analytics.visitorsToday = 0;
  }
  if (!sessionStorage.getItem('fg_visit_counted')) {
    sessionStorage.setItem('fg_visit_counted', '1');
    analytics.visitors += 1;
    analytics.visitorsToday += 1;
    saveLocal();
  }
}

async function sbUpsertSetting(key, value) {
  if (!sb) return;
  try {
    await sb.from('fg_settings').upsert({ key, value: String(value), updated_at: new Date().toISOString() });
  } catch (e) {}
}

async function uploadImageToSupabaseOrFallback(file, dataUrlFallback) {
  if (!sb || !file) return dataUrlFallback;
  try {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `uploads/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from('fg-images').upload(path, file, { upsert: true, contentType: file.type || 'image/jpeg' });
    if (error) return dataUrlFallback;
    const { data } = sb.storage.from('fg-images').getPublicUrl(path);
    return (data && data.publicUrl) ? data.publicUrl : dataUrlFallback;
  } catch (e) {
    return dataUrlFallback;
  }
}

function buildWaUrl(text) {
  return `https://wa.me/${CFG.whatsappNumber}?text=${encodeURIComponent(text)}`;
}

function syncDirectWaLinks() {
  const generalMsg = `Assalam-o-Alaikum ${CFG.brandName}! I visited your website and would like pricing and showroom details.`;
  ['floating-wa-btn', 'top-wa-link', 'contact-wa-btn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.href = buildWaUrl(generalMsg);
  });
  const homePb = document.getElementById('home-prebuilt-wa');
  if (homePb) homePb.href = buildWaUrl(prebuiltWaMsg);
  const offerWa = document.getElementById('offers-banner-wa');
  if (offerWa) offerWa.href = buildWaUrl(`Assalam-o-Alaikum ${CFG.brandName}! Please share details and prices for your current Special Offers.`);
  const wishBtn = document.getElementById('wishlist-wa-all-btn');
  if (wishBtn && state.wishlist.length) {
    const lines = products.filter(p => state.wishlist.includes(p.id)).map((p, i) => `${i + 1}. ${p.title} (${p.category})`).join('\n');
    wishBtn.href = buildWaUrl(`Assalam-o-Alaikum ${CFG.brandName}! Please share prices for my saved wishlist:\n${lines}`);
  }
}

// ==================== ANALYTICS ====================
async function syncAnalyticsToSupabase(itemId) {
  if (!sb) return;
  try {
    await sb.from('fg_analytics').upsert({
      id: 'main',
      visitors_total: analytics.visitors,
      visitors_today: analytics.visitorsToday,
      visitors_date: todayKey(),
      total_clicks: analytics.totalClicks,
      total_wish: analytics.totalWish,
      total_wa: analytics.totalWa,
      updated_at: new Date().toISOString()
    });
    if (itemId && analytics.itemStats[itemId]) {
      const s = analytics.itemStats[itemId];
      await sb.from('fg_item_stats').upsert({
        item_id: itemId,
        clicks: s.clicks || 0,
        wish: s.wish || 0,
        wa: s.wa || 0,
        updated_at: new Date().toISOString()
      });
    }
  } catch (e) {}
}

function trackItemClick(id) {
  analytics.totalClicks += 1;
  if (!analytics.itemStats[id]) analytics.itemStats[id] = { clicks: 0, wish: 0, wa: 0 };
  analytics.itemStats[id].clicks += 1;
  saveLocal();
  syncAnalyticsToSupabase(id);
}

function trackWishAdd(id) {
  analytics.totalWish += 1;
  if (!analytics.itemStats[id]) analytics.itemStats[id] = { clicks: 0, wish: 0, wa: 0 };
  analytics.itemStats[id].wish += 1;
  saveLocal();
  syncAnalyticsToSupabase(id);
}

function trackWaClick(label, id) {
  analytics.totalWa += 1;
  if (id) {
    if (!analytics.itemStats[id]) analytics.itemStats[id] = { clicks: 0, wish: 0, wa: 0 };
    analytics.itemStats[id].wa += 1;
  }
  saveLocal();
  syncAnalyticsToSupabase(id);
  if (state.view === 'admin' && state.adminUnlocked) renderInsights();
}

// ==================== ADMIN PASSCODE LOCK ====================
function unlockAdmin(e) {
  e.preventDefault();
  const input = document.getElementById('admin-pin-input');
  const err = document.getElementById('admin-pin-error');
  if (input.value.trim() === adminPin) {
    state.adminUnlocked = true;
    err.classList.add('hidden');
    input.value = '';
    renderAdminLockState();
    renderAdminAll();
    if (window.lucide) lucide.createIcons();
    showToast('Admin Panel Unlocked');
  } else {
    err.classList.remove('hidden');
    input.value = '';
    input.focus();
  }
}

function lockAdmin() {
  state.adminUnlocked = false;
  renderAdminLockState();
  showToast('Admin Panel Locked');
}

async function changeAdminPin(e) {
  e.preventDefault();
  const curr = document.getElementById('pin-current').value.trim();
  const next = document.getElementById('pin-new').value.trim();
  if (curr !== adminPin) { showToast('Current passcode is incorrect'); return; }
  if (next.length < 4) { showToast('New passcode must be at least 4 characters'); return; }
  adminPin = next;
  saveLocal();
  await sbUpsertSetting('admin_pin', adminPin);
  e.target.reset();
  showToast('Passcode updated!');
}

function renderAdminLockState() {
  const lockCard = document.getElementById('admin-lock-screen');
  const dash = document.getElementById('admin-dashboard-content');
  if (!lockCard || !dash) return;
  lockCard.classList.toggle('hidden', state.adminUnlocked);
  dash.classList.toggle('hidden', !state.adminUnlocked);
}

// ==================== IMAGE COMPRESSION HELPER ====================
function compressImageFile(file, maxW, quality, cb) {
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let w = img.width, h = img.height;
      if (w > maxW) { h = Math.round(h * (maxW / w)); w = maxW; }
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      cb(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function handleAdminPhotoSelect(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  adminUploadedFile = file;
  compressImageFile(file, 900, 0.78, dataUrl => {
    adminUploadedDataUrl = dataUrl;
    const prev = document.getElementById('adm-photo-preview');
    const wrap = document.getElementById('adm-photo-preview-wrap');
    if (prev && wrap) { prev.src = dataUrl; wrap.classList.remove('hidden'); }
    showToast('Image ready to publish');
  });
}

function clearAdminPhoto() {
  adminUploadedFile = null;
  adminUploadedDataUrl = '';
  const inp = document.getElementById('adm-photo-file');
  if (inp) inp.value = '';
  document.getElementById('adm-photo-preview-wrap')?.classList.add('hidden');
}

function handleCustomPhotoSelect(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  customUploadedFile = file;
  compressImageFile(file, 1000, 0.8, dataUrl => {
    customUploadedDataUrl = dataUrl;
    const prev = document.getElementById('co-photo-preview');
    const wrap = document.getElementById('co-photo-preview-wrap');
    const fname = document.getElementById('co-photo-name');
    if (prev && wrap) { prev.src = dataUrl; wrap.classList.remove('hidden'); }
    if (fname) fname.textContent = file.name;
    showToast('Reference photo attached');
  });
}

function clearCustomPhoto() {
  customUploadedFile = null;
  customUploadedDataUrl = '';
  const inp = document.getElementById('co-photo-file');
  if (inp) inp.value = '';
  document.getElementById('co-photo-preview-wrap')?.classList.add('hidden');
}

function downloadCustomPhoto() {
  if (!customUploadedDataUrl) return;
  const a = document.createElement('a');
  a.href = customUploadedDataUrl;
  a.download = customUploadedFile?.name || 'furniture-reference.jpg';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  showToast('Photo saved — attach it in WhatsApp');
}

// ==================== NAVIGATION ====================
function switchView(v) {
  state.view = v;
  document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
  const t = document.getElementById('view-' + v);
  if (t) {
    t.classList.remove('hidden');
    t.style.animation = 'none';
    t.offsetHeight;
    t.style.animation = '';
  }
  document.querySelectorAll('.nav-btn').forEach(b => {
    const a = b.dataset.nav === v;
    b.classList.toggle('bg-[#C8A267]/15', a);
    b.classList.toggle('text-brass', a);
    b.classList.toggle('text-muted-theme', !a);
  });
  document.querySelectorAll('.mnav-btn').forEach(b => {
    const a = b.dataset.mnav === v;
    b.classList.toggle('text-brass', a);
    b.classList.toggle('text-muted-theme', !a);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
  setTimeout(observeReveals, 70);
}

function toggleMobileDrawer() {
  const d = document.getElementById('mobile-drawer'), o = document.getElementById('mobile-drawer-overlay');
  const closed = d.classList.contains('-translate-x-full');
  d.classList.toggle('-translate-x-full', !closed);
  o.classList.toggle('hidden', !closed);
}

// ==================== RENDERERS ====================
function syncCategoryDropdowns() {
  const admSel = document.getElementById('adm-category');
  if (admSel) {
    const prev = admSel.value;
    admSel.innerHTML = categories.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
    if (categories.some(c => c.name === prev)) admSel.value = prev;
  }
  const coSel = document.getElementById('co-category');
  if (coSel) {
    const prev = coSel.value;
    const opts = [];
    categories.forEach(c => {
      if (c.name === 'Sofas') {
        opts.push('Sofas - Corner L-Shape', 'Sofas - Couch', 'Sofas - Simple 5-Seater');
      } else {
        opts.push(c.name);
      }
    });
    coSel.innerHTML = opts.map(o => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('');
    if (opts.includes(prev)) coSel.value = prev;
  }
}

function renderAdminAll() {
  renderInsights();
  renderSocialLinks();
  renderAdminOffersManager();
  renderAdminCategoriesManager();
  renderAdminLinksManager();
}

function renderAll() {
  syncCategoryDropdowns();
  renderHomeCategories();
  renderCollectionFilters();
  renderCollectionsGrid();
  renderWishlist();
  renderAdminLockState();
  if (state.adminUnlocked) {
    renderAdminAll();
  } else {
    renderPublicSocialLinks();
  }
  updateWishlistBadges();
  syncDirectWaLinks();
  if (window.lucide) lucide.createIcons();
}

function createProductCard(item) {
  const isW = state.wishlist.includes(item.id);
  const waHref = buildWaUrl(`Assalam-o-Alaikum ${CFG.brandName}! Please share the price and details for:\n• ${item.title}\n• Category: ${item.category}${item.subCategory ? ' (' + item.subCategory + ')' : ''}\n• Style: ${item.style}`);
  return `
    <article class="gallery-card group flex flex-col overflow-hidden">
      <div class="relative aspect-[4/3] overflow-hidden cursor-pointer" onclick="openProductModal('${item.id}')">
        <img src="${item.img}" alt="${escapeHtml(item.title)}" loading="lazy" class="w-full h-full object-cover" />
        <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20"></div>
        <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
          <span class="px-2 py-0.5 text-[9px] tracking-[0.16em] uppercase bg-black/70 text-[#F4EFE6] border border-white/10">${escapeHtml(item.style)}</span>
          ${item.isOffer ? `<span class="px-2 py-0.5 text-[9px] tracking-[0.16em] uppercase font-semibold bg-[#C8A267] text-[#0A0A09]">Offer</span>` : ''}
        </div>
        <button onclick="event.stopPropagation(); toggleWishlist('${item.id}')" class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center ${isW ? 'text-[#C8A267]' : 'text-white/80 hover:text-[#C8A267]'}" aria-label="Save to wishlist">
          <i data-lucide="heart" class="w-3.5 h-3.5" ${isW ? 'fill="currentColor"' : ''}></i>
        </button>
        <div class="card-action-bar hidden sm:flex absolute bottom-2.5 left-2.5 right-2.5 gap-2">
          <button onclick="event.stopPropagation(); openProductModal('${item.id}')" class="flex-1 py-2 text-[10px] tracking-[0.16em] uppercase bg-black/75 text-[#F4EFE6] border border-white/20 hover:border-[#C8A267]">Details</button>
          <a href="${waHref}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation(); trackWaClick('${escapeHtml(item.title)}', '${item.id}')" class="flex-1 py-2 text-[10px] tracking-[0.16em] uppercase font-semibold bg-[#25D366] text-[#0A0A09] flex items-center justify-center gap-1.5">${waSvg('w-3.5 h-3.5')} WhatsApp</a>
        </div>
      </div>
      <div class="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between gap-2 text-[9px] tracking-[0.2em] uppercase mb-1">
            <span class="text-brass truncate">${escapeHtml(item.category)}${item.subCategory ? ' · ' + escapeHtml(item.subCategory) : ''}</span>
            <span class="text-muted-theme shrink-0">${item.isOffer ? 'Special Offer' : 'Pre-Built'}</span>
          </div>
          <h3 onclick="openProductModal('${item.id}')" class="font-serif-display text-xl sm:text-2xl leading-snug cursor-pointer hover:text-brass transition-colors">${escapeHtml(item.title)}</h3>
          <p class="text-[11px] text-muted-theme mt-1.5 leading-relaxed line-clamp-2">${escapeHtml(item.desc)}</p>
        </div>
        <div class="mt-3.5 pt-3 border-t border-subtle flex items-center justify-between gap-2">
          <span class="text-[10px] tracking-[0.12em] uppercase text-muted-theme flex items-center gap-1.5 text-[#59E48C]">${waSvg('w-3.5 h-3.5 text-[#25D366]')} <span class="text-muted-theme">Price on WhatsApp</span></span>
          <a href="${waHref}" target="_blank" rel="noopener noreferrer" onclick="trackWaClick('${escapeHtml(item.title)}', '${item.id}')" class="text-[10px] tracking-[0.16em] uppercase text-brass font-medium hover:underline">Inquire →</a>
        </div>
      </div>
    </article>`;
}

// Home Categories: ONLY image + category name (NO piece count numbers!)
function renderHomeCategories() {
  const el = document.getElementById('home-categories-grid');
  if (!el) return;
  el.innerHTML = categories.map(cat => `
    <button onclick="openCollectionByCategory('${escapeHtml(cat.name)}')" class="group relative h-36 sm:h-44 overflow-hidden text-left border border-subtle hover:border-hairline transition-all">
      <img src="${cat.img}" alt="${escapeHtml(cat.name)}" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
      <div class="absolute inset-0 bg-gradient-to-t from-black/88 via-black/32 to-black/10"></div>
      <div class="absolute bottom-3.5 left-3.5 right-3.5">
        <div class="font-serif-display text-lg sm:text-xl text-[#F4EFE6] leading-tight">${escapeHtml(cat.name)}</div>
      </div>
    </button>`).join('');
}

function renderCollectionFilters() {
  document.querySelectorAll('.main-tab-pill').forEach(b => {
    const a = b.dataset.tab === state.mainTab;
    b.classList.toggle('bg-[#C8A267]', a);
    b.classList.toggle('text-[#0A0A09]', a);
    b.classList.toggle('font-semibold', a);
    b.classList.toggle('text-muted-theme', !a);
  });
  const bar = document.getElementById('category-filter-bar');
  if (!bar) return;
  const names = ['All', ...categories.map(c => c.name)];
  bar.innerHTML = names.map(name => {
    const a = state.categoryFilter === name;
    return `<button onclick="setCategoryFilter('${escapeHtml(name)}')" class="shrink-0 px-3.5 py-2 text-[11px] tracking-[0.14em] uppercase border transition-all ${a ? 'bg-[#C8A267] text-[#0A0A09] border-[#C8A267] font-semibold' : 'surface-elevated border-subtle text-muted-theme hover:border-hairline hover:text-brass'}">${escapeHtml(name)}</button>`;
  }).join('');
  const subBar = document.getElementById('sofa-subfilter-bar');
  if (subBar) {
    subBar.classList.toggle('hidden', state.categoryFilter !== 'Sofas');
    subBar.classList.toggle('flex', state.categoryFilter === 'Sofas');
  }
  document.querySelectorAll('.sub-pill').forEach(b => {
    const a = b.dataset.sub === state.sofaSubFilter;
    b.classList.toggle('bg-[#C8A267]/20', a);
    b.classList.toggle('border-brass', a);
    b.classList.toggle('text-brass', a);
    b.classList.toggle('text-muted-theme', !a);
  });
}

function renderCollectionsGrid() {
  const el = document.getElementById('collections-grid');
  const countEl = document.getElementById('collections-count');
  if (!el) return;
  const list = products.filter(p => {
    if (state.mainTab === 'Offers' && !p.isOffer) return false;
    if (state.mainTab === 'Pre-Built' && p.collectionType && p.collectionType !== 'Pre-Built' && !p.isOffer) return false;
    if (state.categoryFilter !== 'All' && p.category !== state.categoryFilter) return false;
    if (state.categoryFilter === 'Sofas' && state.sofaSubFilter !== 'All' && p.subCategory !== state.sofaSubFilter) return false;
    return true;
  });
  const offerBar = document.getElementById('offers-banner-bar');
  const offerTxt = document.getElementById('offers-banner-text');
  if (offerBar) offerBar.classList.toggle('hidden', state.mainTab !== 'Offers');
  if (offerTxt) offerTxt.textContent = offersBannerText;
  if (countEl) countEl.textContent = `Showing ${list.length} ${list.length === 1 ? 'design' : 'designs'}`;
  el.innerHTML = list.length ? list.map(createProductCard).join('') : `<div class="col-span-full py-16 text-center surface-elevated border border-subtle"><p class="font-serif-display text-2xl mb-2">No items match this filter</p><button onclick="state.mainTab='Pre-Built'; state.categoryFilter='All'; renderAll();" class="text-xs uppercase tracking-widest text-brass underline">Reset Filters</button></div>`;
}

function renderWishlist() {
  const el = document.getElementById('wishlist-grid');
  const waBtn = document.getElementById('wishlist-wa-all-btn');
  if (!el) return;
  const items = products.filter(p => state.wishlist.includes(p.id));
  waBtn.classList.toggle('hidden', !items.length);
  el.innerHTML = items.length ? items.map(createProductCard).join('') : `<div class="col-span-full py-16 text-center surface-elevated border border-subtle"><p class="font-serif-display text-2xl mb-2">Your wishlist is empty</p><button onclick="openCollectionWithMainTab('Pre-Built')" class="px-6 py-2.5 bg-[#C8A267] text-[#0A0A09] text-xs font-semibold uppercase tracking-widest mt-2">Explore Pre-Built</button></div>`;
}

// 100% REAL LIVE INSIGHTS (zero hardcoded percentages!)
function renderInsights() {
  const v = document.getElementById('ins-visitors');
  const vt = document.getElementById('ins-visitors-today');
  if (!v) return;
  if (vt) vt.textContent = (analytics.visitorsToday || 0).toLocaleString();
  v.textContent = (analytics.visitors || 0).toLocaleString();
  document.getElementById('ins-clicks').textContent = (analytics.totalClicks || 0).toLocaleString();
  document.getElementById('ins-wish').textContent = (analytics.totalWish || 0).toLocaleString();
  document.getElementById('ins-wa').textContent = (analytics.totalWa || 0).toLocaleString();

  const topEl = document.getElementById('insights-top-items');
  const entries = Object.entries(analytics.itemStats || {})
    .map(([id, st]) => ({ item: products.find(p => p.id === id), ...st }))
    .filter(x => x.item && ((x.clicks || 0) + (x.wish || 0) + (x.wa || 0) > 0))
    .sort((a, b) => (b.clicks || 0) - (a.clicks || 0))
    .slice(0, 6);
  const maxClicks = Math.max(1, ...entries.map(e => e.clicks || 0));
  topEl.innerHTML = entries.length ? entries.map(e => `
    <div class="flex items-center gap-3.5">
      <img src="${e.item.img}" class="w-12 h-10 object-cover border border-subtle shrink-0" />
      <div class="flex-1 min-w-0">
        <div class="flex items-center justify-between gap-2 text-xs mb-1">
          <span class="font-medium truncate">${escapeHtml(e.item.title)}</span>
          <span class="text-muted-theme shrink-0 text-[10px]">${e.clicks || 0} clicks · ${e.wish || 0} saved · <span class="text-[#59E48C]">${e.wa || 0} WA</span></span>
        </div>
        <div class="h-1.5 w-full bg-white/5 overflow-hidden"><div class="h-full bg-[#C8A267]" style="width:${Math.round(((e.clicks || 0) / maxClicks) * 100)}%"></div></div>
      </div>
    </div>`).join('') : `<div class="text-xs text-muted-theme py-4">No clicks recorded yet. Real customer clicks on designs will rank here automatically.</div>`;

  // Real Category Interest computed directly from item clicks
  const catEl = document.getElementById('insights-categories');
  const catTotals = {};
  let totalCatClicks = 0;
  Object.entries(analytics.itemStats || {}).forEach(([id, st]) => {
    const item = products.find(p => p.id === id);
    if (!item || !st.clicks) return;
    catTotals[item.category] = (catTotals[item.category] || 0) + st.clicks;
    totalCatClicks += st.clicks;
  });
  const sortedCats = Object.entries(catTotals)
    .map(([name, clicks]) => ({ name, clicks, pct: totalCatClicks ? Math.round((clicks / totalCatClicks) * 100) : 0 }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 6);
  catEl.innerHTML = sortedCats.length ? sortedCats.map(c => `
    <div>
      <div class="flex justify-between text-xs mb-1"><span>${escapeHtml(c.name)}</span><span class="text-brass">${c.pct}% (${c.clicks})</span></div>
      <div class="h-1.5 w-full bg-white/5 overflow-hidden"><div class="h-full bg-[#C8A267]/80" style="width:${c.pct}%"></div></div>
    </div>`).join('') : `<div class="text-xs text-muted-theme py-4">Category interest updates automatically as visitors click designs.</div>`;
}

function socialIconHtml(p) {
  if (p === 'WhatsApp') return waSvg('w-4 h-4');
  const name = p === 'Email' ? 'mail' : p === 'Instagram' ? 'instagram' : p === 'Facebook' ? 'facebook' : p === 'YouTube' ? 'youtube' : 'globe';
  return `<i data-lucide="${name}" class="w-4 h-4"></i>`;
}

function renderPublicSocialLinks() {
  const contact = document.getElementById('contact-social-links');
  if (contact) {
    contact.innerHTML = socialLinks.map(s => `
      <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-2 px-4 py-2.5 surface-panel border border-hairline text-xs text-brass hover:bg-[#C8A267]/10 transition-colors">
        ${socialIconHtml(s.platform)}<span>${escapeHtml(s.label)}</span>
      </a>`).join('');
  }
  const footer = document.getElementById('footer-social-links');
  if (footer) {
    footer.innerHTML = socialLinks.map(s => `
      <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(s.label)}" class="w-9 h-9 rounded-full surface-panel border border-hairline flex items-center justify-center text-brass hover:bg-[#C8A267] hover:text-[#0A0A09] transition-colors">
        ${socialIconHtml(s.platform)}
      </a>`).join('');
  }
}

function renderSocialLinks() {
  renderPublicSocialLinks();
  const adm = document.getElementById('admin-social-list');
  if (adm) {
    adm.innerHTML = socialLinks.map(s => `
      <div class="flex items-center justify-between gap-3 px-3 py-2.5 surface-panel border border-subtle text-xs">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-brass shrink-0">${socialIconHtml(s.platform)}</span>
          <div class="min-w-0"><div class="font-medium truncate">${escapeHtml(s.label)}</div><div class="text-[10px] text-muted-theme truncate">${escapeHtml(s.url)}</div></div>
        </div>
        <button onclick="removeSocialLink('${s.id}')" class="text-muted-theme hover:text-red-400 shrink-0" title="Remove"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
      </div>`).join('');
  }
}

// ==================== ADMIN ACTIONS ====================
async function addSocialLink(e) {
  e.preventDefault();
  const platform = document.getElementById('soc-platform').value;
  const label = document.getElementById('soc-label').value.trim();
  let url = document.getElementById('soc-url').value.trim();
  if (platform === 'WhatsApp' && !url.startsWith('http')) url = `https://wa.me/${url.replace(/\D/g, '')}`;
  if (platform === 'Email' && !url.startsWith('mailto:')) url = `mailto:${url}`;
  if (!url.startsWith('http') && !url.startsWith('mailto:')) url = 'https://' + url;
  const newSoc = { id: 'soc_' + Date.now(), platform, label, url };
  socialLinks.push(newSoc);
  saveLocal();
  if (sb) await sb.from('fg_socials').upsert({ ...newSoc, sort_order: socialLinks.length });
  e.target.reset();
  renderSocialLinks();
  if (window.lucide) lucide.createIcons();
  showToast('Social link saved!');
}

async function removeSocialLink(id) {
  socialLinks = socialLinks.filter(s => s.id !== id);
  saveLocal();
  if (sb) await sb.from('fg_socials').delete().eq('id', id);
  renderSocialLinks();
  if (window.lucide) lucide.createIcons();
}

function toggleAdminSubcat() {
  const cat = document.getElementById('adm-category').value;
  document.getElementById('adm-subcat-wrap')?.classList.toggle('hidden', cat !== 'Sofas');
}

async function adminAddProduct(e) {
  e.preventDefault();
  const title = document.getElementById('adm-title').value.trim();
  const cat = document.getElementById('adm-category').value;
  const existingCount = products.filter(p => p.category === cat).length;
  if (existingCount >= categoryPicLimit) {
    showToast(`${cat} reached its limit (${categoryPicLimit} pics). Increase limit in Category Pics & Limit.`);
    return;
  }
  const subCat = cat === 'Sofas' ? document.getElementById('adm-subcat').value : '';
  const style = document.getElementById('adm-style').value;
  const isOffer = document.getElementById('adm-offer').value === 'true';
  const mat = document.getElementById('adm-material').value.trim() || 'Solid Wood & Custom Finish';
  const dim = document.getElementById('adm-dim').value.trim() || 'Standard & Custom Sizes';
  const pastedUrl = document.getElementById('adm-image-url').value.trim();
  const defaultImg = categories.find(c => c.name === cat)?.img || IMG.hero;

  showToast('Publishing design...');
  const imgSrc = adminUploadedFile
    ? await uploadImageToSupabaseOrFallback(adminUploadedFile, adminUploadedDataUrl)
    : (pastedUrl || defaultImg);
  const desc = document.getElementById('adm-desc').value.trim() || 'Crafted to order with custom polish and fabric options.';

  const item = {
    id: 'u_' + Date.now(),
    title, category: cat, subCategory: subCat, style,
    collectionType: 'Pre-Built', isOffer,
    material: mat, dimensions: dim, img: imgSrc, desc
  };
  products.unshift(item);
  saveLocal();
  if (sb) {
    await sb.from('fg_products').upsert({
      id: item.id, title: item.title, category: item.category,
      sub_category: item.subCategory, style: item.style,
      collection_type: item.collectionType, is_offer: item.isOffer,
      material: item.material, dimensions: item.dimensions,
      img: item.img, description: item.desc
    });
  }
  e.target.reset();
  clearAdminPhoto();
  toggleAdminSubcat();
  renderAll();
  showToast(`"${title}" added to ${cat}!`);
}

// ==================== ADMIN: OFFERS + FULL PRODUCT CONTROL ====================
async function saveOffersSettings(e) {
  e.preventDefault();
  offersBannerText = document.getElementById('adm-offers-banner-input').value.trim() || 'Limited-time showroom offers — tap WhatsApp for pricing.';
  saveLocal();
  await sbUpsertSetting('offers_banner', offersBannerText);
  renderCollectionsGrid();
  showToast('Offers banner updated!');
}

async function toggleProductOffer(id) {
  const item = products.find(p => p.id === id);
  if (!item) return;
  item.isOffer = !item.isOffer;
  productOverrides[id] = { ...(productOverrides[id] || {}), isOffer: item.isOffer };
  saveLocal();
  if (sb) await sb.from('fg_products').update({ is_offer: item.isOffer }).eq('id', id);
  renderAdminOffersManager();
  renderCollectionsGrid();
  showToast(item.isOffer ? `"${item.title}" added to Offers` : `"${item.title}" removed from Offers`);
}

async function replaceProductImage(id, input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const item = products.find(p => p.id === id);
  if (!item) return;
  compressImageFile(file, 900, 0.8, async dataUrl => {
    showToast('Uploading picture...');
    const finalUrl = await uploadImageToSupabaseOrFallback(file, dataUrl);
    item.img = finalUrl;
    productOverrides[id] = { ...(productOverrides[id] || {}), img: finalUrl };
    saveLocal();
    if (sb) await sb.from('fg_products').update({ img: finalUrl }).eq('id', id);
    renderAdminOffersManager();
    renderCollectionsGrid();
    showToast(`Picture updated for "${item.title}"!`);
  });
}

async function deleteAnyProduct(id) {
  const item = products.find(p => p.id === id);
  if (!item) return;
  products = products.filter(p => p.id !== id);
  if (!String(id).startsWith('u_') && !deletedProductIds.includes(id)) deletedProductIds.push(id);
  delete productOverrides[id];
  saveLocal();
  if (sb) await sb.from('fg_products').delete().eq('id', id);
  renderAll();
  showToast(`"${item.title}" deleted`);
}

function renderAdminOffersManager() {
  const listEl = document.getElementById('admin-offers-list');
  const countEl = document.getElementById('adm-offers-count');
  const bannerInp = document.getElementById('adm-offers-banner-input');
  if (!listEl) return;
  if (bannerInp && document.activeElement !== bannerInp) bannerInp.value = offersBannerText;
  const activeCount = products.filter(p => p.isOffer).length;
  if (countEl) countEl.textContent = `${activeCount} Active ${activeCount === 1 ? 'Offer' : 'Offers'}`;

  const q = (document.getElementById('adm-offers-search')?.value || '').trim().toLowerCase();
  const mode = document.getElementById('adm-offers-filter')?.value || 'all';
  const filtered = products.filter(p => {
    if (mode === 'offers' && !p.isOffer) return false;
    if (mode === 'regular' && p.isOffer) return false;
    if (q && !(p.title + ' ' + p.category + ' ' + (p.subCategory || '')).toLowerCase().includes(q)) return false;
    return true;
  });

  listEl.innerHTML = filtered.slice(0, 50).map(p => `
    <div class="flex items-center justify-between gap-2 p-2.5 surface-panel border ${p.isOffer ? 'border-hairline' : 'border-subtle'}">
      <div class="flex items-center gap-2.5 min-w-0">
        <img src="${p.img}" alt="${escapeHtml(p.title)}" class="w-11 h-9 object-cover border border-subtle shrink-0" />
        <div class="min-w-0">
          <div class="text-xs font-medium truncate">${escapeHtml(p.title)}</div>
          <div class="text-[10px] text-muted-theme truncate">${escapeHtml(p.category)}</div>
        </div>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <label class="px-2 py-1 text-[9px] uppercase tracking-wider border border-subtle text-muted-theme hover:border-hairline hover:text-brass cursor-pointer" title="Replace Picture">
          Pic
          <input type="file" accept="image/*" class="hidden" onchange="replaceProductImage('${p.id}', this)" />
        </label>
        <button type="button" onclick="toggleProductOffer('${p.id}')" class="px-2 py-1 text-[9px] uppercase tracking-wider border transition-colors ${p.isOffer ? 'bg-[#C8A267] text-[#0A0A09] border-[#C8A267] font-semibold' : 'border-subtle text-muted-theme hover:border-hairline hover:text-brass'}">${p.isOffer ? 'On Offer' : '+ Offer'}</button>
        <button type="button" onclick="deleteAnyProduct('${p.id}')" class="p-1 text-muted-theme hover:text-red-400" title="Delete Design"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
      </div>
    </div>`).join('') || `<div class="col-span-full text-center text-xs text-muted-theme py-6">No designs match your search.</div>`;
  if (window.lucide) lucide.createIcons();
}

// ==================== ADMIN: CATEGORY CRUD + COVER PICS & LIMIT ====================
async function updateCategoryLimit(val) {
  const n = parseInt(val, 10);
  if (isNaN(n) || n < 1 || n > 100) { showToast('Enter a limit between 1 and 100'); return; }
  categoryPicLimit = n;
  saveLocal();
  await sbUpsertSetting('cat_pic_limit', n);
  renderAdminCategoriesManager();
  showToast(`Category limit set to ${n} pics`);
}

async function adminAddCategory(e) {
  e.preventDefault();
  const inp = document.getElementById('adm-new-cat-name');
  const name = inp.value.trim();
  if (!name) return;
  if (categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
    showToast('Category already exists');
    return;
  }
  const newCat = { id: 'cat_' + Date.now(), name, img: IMG.hero, sort_order: categories.length };
  categories.push(newCat);
  saveLocal();
  if (sb) await sb.from('fg_categories').upsert(newCat);
  inp.value = '';
  renderAll();
  showToast(`Category "${name}" added!`);
}

async function adminRemoveCategory(idx) {
  const cat = categories[idx];
  if (!cat) return;
  categories.splice(idx, 1);
  if (state.categoryFilter === cat.name) state.categoryFilter = 'All';
  saveLocal();
  if (sb) await sb.from('fg_categories').delete().eq('id', cat.id);
  renderAll();
  showToast(`Category "${cat.name}" removed`);
}

async function handleCategoryCoverUpload(idx, input) {
  const file = input.files && input.files[0];
  const cat = categories[idx];
  if (!file || !cat) return;
  compressImageFile(file, 900, 0.8, async dataUrl => {
    showToast('Uploading cover photo...');
    const finalUrl = await uploadImageToSupabaseOrFallback(file, dataUrl);
    cat.img = finalUrl;
    saveLocal();
    if (sb) await sb.from('fg_categories').update({ img: finalUrl }).eq('id', cat.id);
    renderHomeCategories();
    renderAdminCategoriesManager();
    showToast(`${cat.name} cover photo updated!`);
  });
}

function renderAdminCategoriesManager() {
  const el = document.getElementById('admin-categories-list');
  const limitInp = document.getElementById('adm-cat-limit');
  if (!el) return;
  if (limitInp && document.activeElement !== limitInp) limitInp.value = categoryPicLimit;
  el.innerHTML = categories.map((c, idx) => {
    const cnt = products.filter(p => p.category === c.name).length;
    const atLimit = cnt >= categoryPicLimit;
    return `
      <div class="flex items-center justify-between gap-2 p-2.5 surface-panel border border-subtle">
        <div class="flex items-center gap-2.5 min-w-0">
          <img src="${c.img}" alt="${escapeHtml(c.name)}" class="w-12 h-10 object-cover border border-hairline shrink-0" />
          <div class="min-w-0">
            <div class="text-xs font-medium truncate">${escapeHtml(c.name)}</div>
            <div class="text-[10px] ${atLimit ? 'text-red-400' : 'text-brass'}">${cnt} / ${categoryPicLimit} pics</div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <label class="px-2 py-1 border border-hairline text-[10px] uppercase tracking-wider text-brass hover:bg-[#C8A267]/10 cursor-pointer">
            Pic
            <input type="file" accept="image/*" class="hidden" onchange="handleCategoryCoverUpload(${idx}, this)" />
          </label>
          <button type="button" onclick="adminRemoveCategory(${idx})" class="p-1 text-muted-theme hover:text-red-400" title="Remove Category"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>
      </div>`;
  }).join('');
  if (window.lucide) lucide.createIcons();
}

// ==================== ADMIN: PRE-BUILT DIRECT LINKS ====================
function getSectionDirectUrl(section) {
  const base = window.location.href.split('#')[0];
  return `${base}#${section}`;
}

function renderAdminLinksManager() {
  ['prebuilt', 'offers', 'custom'].forEach(s => {
    const el = document.getElementById(`link-${s}-preview`);
    if (el) el.textContent = getSectionDirectUrl(s);
  });
  const msgEl = document.getElementById('adm-prebuilt-wa-msg');
  if (msgEl && document.activeElement !== msgEl) msgEl.value = prebuiltWaMsg;
}

function copySectionLink(section) {
  const url = getSectionDirectUrl(section);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => showToast('Link copied!')).catch(() => fallbackCopy(url));
  } else {
    fallbackCopy(url);
  }
}

async function savePrebuiltMessage(e) {
  e.preventDefault();
  prebuiltWaMsg = document.getElementById('adm-prebuilt-wa-msg').value.trim() || `Assalam-o-Alaikum ${CFG.brandName}! Please share prices and available stock for your Pre-Built furniture designs.`;
  saveLocal();
  await sbUpsertSetting('prebuilt_wa_msg', prebuiltWaMsg);
  syncDirectWaLinks();
  showToast('Pre-Built WhatsApp message updated!');
}

// ==================== FILTERS & MODALS ====================
function openCollectionByCategory(n) { state.mainTab = 'Pre-Built'; state.categoryFilter = n; state.sofaSubFilter = 'All'; switchView('collections'); }
function openCollectionWithMainTab(t) { state.mainTab = (t === 'All' ? 'Pre-Built' : t); state.categoryFilter = 'All'; state.sofaSubFilter = 'All'; switchView('collections'); }
function setMainTab(t) { state.mainTab = t; renderCollectionFilters(); renderCollectionsGrid(); if (window.lucide) lucide.createIcons(); }
function setCategoryFilter(n) { state.categoryFilter = n; if (n !== 'Sofas') state.sofaSubFilter = 'All'; renderCollectionFilters(); renderCollectionsGrid(); if (window.lucide) lucide.createIcons(); }
function setSofaSubFilter(s) { state.sofaSubFilter = s; renderCollectionFilters(); renderCollectionsGrid(); if (window.lucide) lucide.createIcons(); }

function toggleWishlist(id) {
  if (state.wishlist.includes(id)) {
    state.wishlist = state.wishlist.filter(x => x !== id);
    showToast('Removed from Wishlist');
  } else {
    state.wishlist.push(id);
    trackWishAdd(id);
    showToast('Saved to Wishlist');
  }
  saveLocal();
  renderAll();
}

function updateWishlistBadges() {
  const n = state.wishlist.length;
  ['rail-wishlist-badge', 'top-wishlist-badge', 'mobile-wishlist-dot'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = n;
    el.classList.toggle('hidden', n === 0);
  });
}

function openProductModal(id) {
  const item = products.find(p => p.id === id);
  if (!item) return;
  trackItemClick(id);
  const isW = state.wishlist.includes(item.id);
  const waHref = buildWaUrl(`Assalam-o-Alaikum ${CFG.brandName}! Please share the price and custom options for:\n• ${item.title}\n• Category: ${item.category}${item.subCategory ? ' (' + item.subCategory + ')' : ''}\n• Material: ${item.material}`);
  document.getElementById('product-modal-body').innerHTML = `
    <button onclick="closeProductModal()" class="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/70 border border-white/20 text-white flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>
    <div class="relative min-h-[240px] md:min-h-[420px] bg-black"><img src="${item.img}" alt="${escapeHtml(item.title)}" class="w-full h-full object-cover" /></div>
    <div class="p-6 sm:p-8 flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between text-[10px] tracking-[0.22em] uppercase text-brass mb-2"><span>${escapeHtml(item.category)}${item.subCategory ? ' · ' + escapeHtml(item.subCategory) : ''}</span><span>${item.isOffer ? 'Offer' : 'Pre-Built'}</span></div>
        <h2 class="font-serif-display text-3xl leading-tight mb-3">${escapeHtml(item.title)}</h2>
        <p class="text-xs sm:text-sm text-muted-theme leading-relaxed mb-5">${escapeHtml(item.desc)}</p>
        <div class="space-y-2 text-xs border-y border-subtle py-3.5 mb-5">
          <div class="flex justify-between gap-3"><span class="text-muted-theme uppercase">Style</span><span>${escapeHtml(item.style)}</span></div>
          <div class="flex justify-between gap-3"><span class="text-muted-theme uppercase">Material</span><span class="text-right">${escapeHtml(item.material)}</span></div>
          <div class="flex justify-between gap-3"><span class="text-muted-theme uppercase">Dimensions</span><span class="text-right">${escapeHtml(item.dimensions)}</span></div>
          <div class="flex justify-between gap-3"><span class="text-muted-theme uppercase">Price</span><span class="text-[#59E48C] font-medium">Available on WhatsApp</span></div>
        </div>
      </div>
      <div class="flex gap-2.5">
        <a href="${waHref}" target="_blank" rel="noopener noreferrer" onclick="trackWaClick('${escapeHtml(item.title)}', '${item.id}')" class="flex-1 py-3 bg-[#25D366] text-[#0A0A09] font-semibold text-xs tracking-[0.16em] uppercase flex items-center justify-center gap-2">${waSvg('w-4 h-4')} WhatsApp Price</a>
        <button onclick="toggleWishlist('${item.id}'); openProductModal('${item.id}')" class="px-4 py-3 border border-hairline text-brass text-xs uppercase">${isW ? 'Saved' : 'Save'}</button>
      </div>
    </div>`;
  document.getElementById('product-modal').classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function closeProductModal() { document.getElementById('product-modal').classList.add('hidden'); }

// ==================== SIMPLIFIED CUSTOM STUDIO SHARE ====================
async function submitCustomOrder(e) {
  e.preventDefault();
  trackWaClick('Custom Studio Order');
  const cat = document.getElementById('co-category').value;
  const ref = document.getElementById('co-ref').value.trim() || (customUploadedFile ? `Attached photo: ${customUploadedFile.name}` : 'None');
  const notes = document.getElementById('co-notes').value.trim() || 'None';
  const msg = `Assalam-o-Alaikum ${CFG.brandName}! Custom Order Request:\n• Category: ${cat}\n• Reference: ${ref}\n• Polish, Color & Notes: ${notes}`;

  if (customUploadedFile && navigator.canShare && navigator.canShare({ files: [customUploadedFile] })) {
    try {
      await navigator.share({ title: `${CFG.brandName} Custom Request`, text: msg, files: [customUploadedFile] });
      showToast('Shared with reference photo!');
      return;
    } catch (err) {}
  }

  window.open(buildWaUrl(msg), '_blank', 'noopener');
  if (customUploadedFile) {
    document.getElementById('co-share-hint')?.classList.remove('hidden');
    showToast('WhatsApp opened — save photo below to attach');
  } else {
    showToast('Opening WhatsApp...');
  }
}

// ==================== SEARCH ====================
function openSearchModal() {
  document.getElementById('search-modal').classList.remove('hidden');
  document.getElementById('global-search-input').focus();
  renderSearchResults();
}
function closeSearchModal() { document.getElementById('search-modal').classList.add('hidden'); }
function quickSearchChip(t) { document.getElementById('global-search-input').value = t; renderSearchResults(); }
function renderSearchResults() {
  const q = document.getElementById('global-search-input').value.trim().toLowerCase();
  const matches = products.filter(p => !q || (p.title + ' ' + p.category + ' ' + (p.subCategory || '') + ' ' + p.style + ' ' + p.material + ' ' + p.desc).toLowerCase().includes(q));
  document.getElementById('search-results-list').innerHTML = matches.length ? matches.slice(0, 20).map(p => `
    <button onclick="closeSearchModal(); openProductModal('${p.id}')" class="w-full flex items-center gap-3 p-3 text-left hover:bg-white/[0.04]">
      <img src="${p.img}" class="w-12 h-10 object-cover border border-subtle shrink-0" />
      <div class="flex-1 min-w-0"><div class="text-xs font-medium truncate">${escapeHtml(p.title)}</div><div class="text-[10px] text-muted-theme">${escapeHtml(p.category)} · ${p.isOffer ? 'Offer' : 'Pre-Built'}</div></div>
      <span class="text-[10px] text-brass">View →</span>
    </button>`).join('') : `<div class="p-6 text-center text-xs text-muted-theme">No results for "${escapeHtml(q)}"</div>`;
}

// ==================== REAL URDU WELCOME VOICE (MP3) ====================
function toggleVoiceover() {
  const btn = document.getElementById('audio-toggle-btn');
  const toast = document.getElementById('audio-toast');
  if (!welcomeAudio) {
    welcomeAudio = new Audio('welcome_urdu.mp3');
    welcomeAudio.addEventListener('ended', () => {
      state.isAudioPlaying = false;
      toast.classList.add('hidden');
      toast.classList.remove('flex');
      btn.innerHTML = `<i data-lucide="music" class="w-4 h-4"></i>`;
      if (window.lucide) lucide.createIcons();
    });
  }
  if (state.isAudioPlaying) {
    state.isAudioPlaying = false;
    welcomeAudio.pause();
    welcomeAudio.currentTime = 0;
    toast.classList.add('hidden');
    toast.classList.remove('flex');
    btn.innerHTML = `<i data-lucide="music" class="w-4 h-4"></i>`;
    if (window.lucide) lucide.createIcons();
    return;
  }
  state.isAudioPlaying = true;
  toast.classList.remove('hidden');
  toast.classList.add('flex');
  btn.innerHTML = `<i data-lucide="pause" class="w-4 h-4"></i>`;
  if (window.lucide) lucide.createIcons();
  welcomeAudio.play().catch(() => {
    state.isAudioPlaying = false;
    toast.classList.add('hidden');
    toast.classList.remove('flex');
    btn.innerHTML = `<i data-lucide="music" class="w-4 h-4"></i>`;
    if (window.lucide) lucide.createIcons();
    showToast('Tap again to play Urdu welcome audio');
  });
}

// ==================== UTILITIES ====================
function copyContactNumber() {
  const t = CFG.phoneDisplay;
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => showToast('Number copied!')).catch(() => fallbackCopy(t));
  else fallbackCopy(t);
}
function fallbackCopy(t) {
  const ta = document.createElement('textarea');
  ta.value = t; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta); showToast('Copied!');
}

function toggleTheme() {
  const btn = document.getElementById('theme-toggle-btn');
  if (state.theme === 'dark') {
    state.theme = 'light';
    document.documentElement.classList.add('light-theme');
    btn.innerHTML = `<i data-lucide="moon" class="w-4 h-4"></i>`;
    showToast('Warm Showroom Light');
  } else {
    state.theme = 'dark';
    document.documentElement.classList.remove('light-theme');
    btn.innerHTML = `<i data-lucide="sun" class="w-4 h-4"></i>`;
    showToast('Obsidian Gallery Dark');
  }
  if (window.lucide) lucide.createIcons();
}

function observeReveals() {
  const io = new IntersectionObserver(es => es.forEach((e, i) => {
    if (e.isIntersecting) { setTimeout(() => e.target.classList.add('in-view'), i * 50); io.unobserve(e.target); }
  }), { threshold: 0.1 });
  document.querySelectorAll('.reveal-up, .reveal-scale').forEach(el => io.observe(el));
}

window.addEventListener('scroll', () => {
  const hi = document.getElementById('hero-parallax-img');
  if (hi && state.view === 'home' && window.scrollY < 900) hi.style.transform = `translate3d(0, ${window.scrollY * 0.16}px, 0) scale(${1 + window.scrollY * 0.0001})`;
}, { passive: true });

function showToast(m) {
  const t = document.getElementById('toast');
  t.textContent = m; t.classList.remove('hidden');
  clearTimeout(window.__tt);
  window.__tt = setTimeout(() => t.classList.add('hidden'), 2600);
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function applyHashRoute() {
  const h = (window.location.hash || '').replace('#', '').trim();
  if (!h) { switchView('home'); return; }
  const lower = h.toLowerCase();
  if (lower === 'prebuilt') { openCollectionWithMainTab('Pre-Built'); return; }
  if (lower === 'offers') { openCollectionWithMainTab('Offers'); return; }
  if (lower === 'collections') { openCollectionWithMainTab('Pre-Built'); return; }
  if (lower.startsWith('category=')) {
    const catName = decodeURIComponent(h.split('=').slice(1).join('='));
    const matched = categories.find(c => c.name.toLowerCase() === catName.toLowerCase());
    if (matched) { openCollectionByCategory(matched.name); return; }
  }
  if (['home', 'custom', 'contact', 'wishlist', 'admin'].includes(lower)) { switchView(lower); return; }
  switchView('home');
}

window.addEventListener('hashchange', applyHashRoute);
window.addEventListener('keydown', e => { if (e.key === 'Escape') { closeProductModal(); closeSearchModal(); } });
window.addEventListener('DOMContentLoaded', () => {
  loadLocalFallback();
  renderAll();
  applyHashRoute();
  initSupabaseAndSync();
  setTimeout(() => { document.getElementById('intro-curtain')?.classList.add('hide'); observeReveals(); }, 800);
});
