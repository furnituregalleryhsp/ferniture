// Furniture Gallery — Core Application Logic
const CFG = window.FG_CONFIG;
const IMG = window.FG_IMAGES;
const CATEGORIES = window.FG_CATEGORIES;

// Official WhatsApp Logo SVG helper
function waSvg(cls = 'w-4 h-4') {
  return `<svg class="${cls} shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .09 5.37.09 11.97c0 2.11.55 4.17 1.6 5.99L0 24l6.21-1.63a11.93 11.93 0 0 0 5.85 1.49h.01c6.6 0 11.97-5.37 11.97-11.97 0-3.2-1.25-6.2-3.52-8.41ZM12.07 21.84h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.68.97.98-3.59-.24-.37a9.87 9.87 0 0 1-1.52-5.29c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.87-9.93 9.87Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.48-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.88.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35Z"/></svg>`;
}

let products = window.FG_PRODUCTS.map(p => ({ ...p, img: IMG[p.imgKey] || IMG.hero }));
let socialLinks = [...window.FG_DEFAULT_SOCIALS];
let analytics = JSON.parse(JSON.stringify(window.FG_INITIAL_ANALYTICS));
let adminPin = CFG.defaultAdminPin;
let customUploadedFile = null;
let customUploadedDataUrl = '';
let adminUploadedDataUrl = '';

let state = {
  view: 'home',
  mainTab: 'All',
  categoryFilter: 'All',
  sofaSubFilter: 'All',
  wishlist: [],
  adminUnlocked: false,
  isAudioPlaying: false,
  audioCtx: null,
  audioOscillators: [],
  theme: 'dark'
};

// Restore saved data safely
try {
  const sw = localStorage.getItem('fg_live_wishlist'); if (sw) state.wishlist = JSON.parse(sw);
  const ss = localStorage.getItem('fg_live_socials'); if (ss) socialLinks = JSON.parse(ss);
  const sa = localStorage.getItem('fg_live_analytics'); if (sa) analytics = JSON.parse(sa);
  const sp = localStorage.getItem('fg_live_custom_products');
  if (sp) {
    const extras = JSON.parse(sp);
    if (Array.isArray(extras) && extras.length) products = [...extras, ...products];
  }
  const savedPin = localStorage.getItem('fg_admin_pin');
  if (savedPin) adminPin = savedPin;
} catch (e) {}

function saveLocal() {
  try {
    localStorage.setItem('fg_live_wishlist', JSON.stringify(state.wishlist));
    localStorage.setItem('fg_live_socials', JSON.stringify(socialLinks));
    localStorage.setItem('fg_live_analytics', JSON.stringify(analytics));
    const customOnly = products.filter(p => String(p.id).startsWith('u_'));
    localStorage.setItem('fg_live_custom_products', JSON.stringify(customOnly));
    localStorage.setItem('fg_admin_pin', adminPin);
  } catch (e) {
    showToast('Storage almost full — use smaller image files');
  }
}

function buildWaUrl(text) {
  return `https://wa.me/${CFG.whatsappNumber}?text=${encodeURIComponent(text)}`;
}

function syncDirectWaLinks() {
  const generalMsg = `Assalam-o-Alaikum ${CFG.brandName}! I visited your website and would like pricing and showroom details.`;
  const prebuiltMsg = `Assalam-o-Alaikum ${CFG.brandName}! Please share prices and available stock for your Pre-Built furniture designs.`;
  ['floating-wa-btn', 'top-wa-link', 'contact-wa-btn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.href = buildWaUrl(generalMsg);
  });
  const homePb = document.getElementById('home-prebuilt-wa');
  if (homePb) homePb.href = buildWaUrl(prebuiltMsg);
  const wishBtn = document.getElementById('wishlist-wa-all-btn');
  if (wishBtn && state.wishlist.length) {
    const lines = products.filter(p => state.wishlist.includes(p.id)).map((p, i) => `${i + 1}. ${p.title} (${p.category})`).join('\n');
    wishBtn.href = buildWaUrl(`Assalam-o-Alaikum ${CFG.brandName}! Please share prices for my saved wishlist:\n${lines}`);
  }
}

// ==================== ANALYTICS ====================
function trackItemClick(id) {
  analytics.totalClicks += 1;
  if (!analytics.itemStats[id]) analytics.itemStats[id] = { clicks: 0, wish: 0, wa: 0 };
  analytics.itemStats[id].clicks += 1;
  saveLocal();
}
function trackWishAdd(id) {
  analytics.totalWish += 1;
  if (!analytics.itemStats[id]) analytics.itemStats[id] = { clicks: 0, wish: 0, wa: 0 };
  analytics.itemStats[id].wish += 1;
  saveLocal();
}
function trackWaClick(label, id) {
  analytics.totalWa += 1;
  if (id) {
    if (!analytics.itemStats[id]) analytics.itemStats[id] = { clicks: 0, wish: 0, wa: 0 };
    analytics.itemStats[id].wa += 1;
  }
  saveLocal();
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
    renderInsights();
    renderSocialLinks();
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

function changeAdminPin(e) {
  e.preventDefault();
  const curr = document.getElementById('pin-current').value.trim();
  const next = document.getElementById('pin-new').value.trim();
  if (curr !== adminPin) {
    showToast('Current passcode is incorrect');
    return;
  }
  if (next.length < 4) {
    showToast('New passcode must be at least 4 characters');
    return;
  }
  adminPin = next;
  saveLocal();
  e.target.reset();
  showToast('Passcode updated successfully!');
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
  compressImageFile(file, 900, 0.78, dataUrl => {
    adminUploadedDataUrl = dataUrl;
    const prev = document.getElementById('adm-photo-preview');
    const wrap = document.getElementById('adm-photo-preview-wrap');
    if (prev && wrap) {
      prev.src = dataUrl;
      wrap.classList.remove('hidden');
    }
    showToast('Image ready to publish');
  });
}

function clearAdminPhoto() {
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
    if (prev && wrap) {
      prev.src = dataUrl;
      wrap.classList.remove('hidden');
    }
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
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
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
function renderAll() {
  renderHomeCategories();
  renderCollectionFilters();
  renderCollectionsGrid();
  renderWishlist();
  renderAdminLockState();
  if (state.adminUnlocked) {
    renderInsights();
    renderSocialLinks();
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

function renderHomeCategories() {
  const el = document.getElementById('home-categories-grid');
  if (!el) return;
  el.innerHTML = CATEGORIES.map(cat => {
    const cnt = products.filter(p => p.category === cat.name).length;
    return `
      <button onclick="openCollectionByCategory('${escapeHtml(cat.name)}')" class="group relative h-36 sm:h-44 overflow-hidden text-left border border-subtle hover:border-hairline transition-all">
        <img src="${cat.img}" alt="${escapeHtml(cat.name)}" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
        <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/15"></div>
        <div class="absolute bottom-3 left-3 right-3">
          <div class="text-[9px] tracking-[0.2em] uppercase text-[#C8A267]">${cnt} Designs</div>
          <div class="font-serif-display text-lg sm:text-xl text-[#F4EFE6] leading-tight mt-0.5">${escapeHtml(cat.name)}</div>
        </div>
      </button>`;
  }).join('');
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
  const names = ['All', ...CATEGORIES.map(c => c.name)];
  bar.innerHTML = names.map(name => {
    const a = state.categoryFilter === name;
    const cnt = name === 'All' ? products.length : products.filter(p => p.category === name).length;
    return `<button onclick="setCategoryFilter('${escapeHtml(name)}')" class="shrink-0 px-3.5 py-2 text-[11px] tracking-[0.14em] uppercase border transition-all ${a ? 'bg-[#C8A267] text-[#0A0A09] border-[#C8A267] font-semibold' : 'surface-elevated border-subtle text-muted-theme hover:border-hairline hover:text-brass'}">${escapeHtml(name)} <span class="opacity-70">(${cnt})</span></button>`;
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
    if (state.mainTab === 'Pre-Built' && p.collectionType !== 'Pre-Built') return false;
    if (state.categoryFilter !== 'All' && p.category !== state.categoryFilter) return false;
    if (state.categoryFilter === 'Sofas' && state.sofaSubFilter !== 'All' && p.subCategory !== state.sofaSubFilter) return false;
    return true;
  });
  countEl.textContent = `Showing ${list.length} ${list.length === 1 ? 'design' : 'designs'}`;
  el.innerHTML = list.length ? list.map(createProductCard).join('') : `<div class="col-span-full py-16 text-center surface-elevated border border-subtle"><p class="font-serif-display text-2xl mb-2">No items match this filter</p><button onclick="state.mainTab='All'; state.categoryFilter='All'; renderAll();" class="text-xs uppercase tracking-widest text-brass underline">Reset Filters</button></div>`;
}

function renderWishlist() {
  const el = document.getElementById('wishlist-grid');
  const waBtn = document.getElementById('wishlist-wa-all-btn');
  if (!el) return;
  const items = products.filter(p => state.wishlist.includes(p.id));
  waBtn.classList.toggle('hidden', !items.length);
  el.innerHTML = items.length ? items.map(createProductCard).join('') : `<div class="col-span-full py-16 text-center surface-elevated border border-subtle"><p class="font-serif-display text-2xl mb-2">Your wishlist is empty</p><button onclick="openCollectionWithMainTab('All')" class="px-6 py-2.5 bg-[#C8A267] text-[#0A0A09] text-xs font-semibold uppercase tracking-widest mt-2">Explore Collections</button></div>`;
}

function renderInsights() {
  const v = document.getElementById('ins-visitors');
  if (!v) return;
  v.textContent = analytics.visitors.toLocaleString();
  document.getElementById('ins-clicks').textContent = analytics.totalClicks.toLocaleString();
  document.getElementById('ins-wish').textContent = analytics.totalWish.toLocaleString();
  document.getElementById('ins-wa').textContent = analytics.totalWa.toLocaleString();

  const topEl = document.getElementById('insights-top-items');
  const entries = Object.entries(analytics.itemStats)
    .map(([id, st]) => ({ item: products.find(p => p.id === id), ...st }))
    .filter(x => x.item)
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 6);
  const maxClicks = Math.max(1, ...entries.map(e => e.clicks));
  topEl.innerHTML = entries.map(e => `
    <div class="flex items-center gap-3.5">
      <img src="${e.item.img}" class="w-12 h-10 object-cover border border-subtle shrink-0" />
      <div class="flex-1 min-w-0">
        <div class="flex items-center justify-between gap-2 text-xs mb-1">
          <span class="font-medium truncate">${escapeHtml(e.item.title)}</span>
          <span class="text-muted-theme shrink-0 text-[10px]">${e.clicks} clicks · ${e.wish} saved · <span class="text-[#59E48C]">${e.wa} WA</span></span>
        </div>
        <div class="h-1.5 w-full bg-white/5 overflow-hidden"><div class="h-full bg-[#C8A267]" style="width:${Math.round((e.clicks/maxClicks)*100)}%"></div></div>
      </div>
    </div>`).join('');

  const catEl = document.getElementById('insights-categories');
  const catCounts = [
    { name: 'Poshish Bed', pct: 28 },
    { name: 'Sofas', pct: 24 },
    { name: 'Dining Tables', pct: 18 },
    { name: 'Rocking Chair', pct: 12 },
    { name: 'Jhoolas', pct: 10 },
    { name: 'Bed & Others', pct: 8 }
  ];
  catEl.innerHTML = catCounts.map(c => `
    <div>
      <div class="flex justify-between text-xs mb-1"><span>${c.name}</span><span class="text-brass">${c.pct}%</span></div>
      <div class="h-1.5 w-full bg-white/5 overflow-hidden"><div class="h-full bg-[#C8A267]/80" style="width:${c.pct}%"></div></div>
    </div>`).join('');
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
function addSocialLink(e) {
  e.preventDefault();
  const platform = document.getElementById('soc-platform').value;
  const label = document.getElementById('soc-label').value.trim();
  let url = document.getElementById('soc-url').value.trim();
  if (platform === 'WhatsApp' && !url.startsWith('http')) url = `https://wa.me/${url.replace(/\D/g, '')}`;
  if (platform === 'Email' && !url.startsWith('mailto:')) url = `mailto:${url}`;
  if (!url.startsWith('http') && !url.startsWith('mailto:')) url = 'https://' + url;
  socialLinks.push({ id: 'soc_' + Date.now(), platform, label, url });
  saveLocal();
  e.target.reset();
  renderSocialLinks();
  if (window.lucide) lucide.createIcons();
  showToast('Social link saved!');
}

function removeSocialLink(id) {
  socialLinks = socialLinks.filter(s => s.id !== id);
  saveLocal();
  renderSocialLinks();
  if (window.lucide) lucide.createIcons();
}

function toggleAdminSubcat() {
  const cat = document.getElementById('adm-category').value;
  document.getElementById('adm-subcat-wrap')?.classList.toggle('hidden', cat !== 'Sofas');
}

function adminAddProduct(e) {
  e.preventDefault();
  const title = document.getElementById('adm-title').value.trim();
  const cat = document.getElementById('adm-category').value;
  const subCat = cat === 'Sofas' ? document.getElementById('adm-subcat').value : '';
  const style = document.getElementById('adm-style').value;
  const isOffer = document.getElementById('adm-offer').value === 'true';
  const mat = document.getElementById('adm-material').value.trim() || 'Solid Wood & Custom Finish';
  const dim = document.getElementById('adm-dim').value.trim() || 'Standard & Custom Sizes';
  const pastedUrl = document.getElementById('adm-image-url').value.trim();
  const defaultImg = CATEGORIES.find(c => c.name === cat)?.img || IMG.hero;
  const imgSrc = adminUploadedDataUrl || pastedUrl || defaultImg;
  const desc = document.getElementById('adm-desc').value.trim() || 'Crafted to order with custom polish and fabric options.';

  const item = {
    id: 'u_' + Date.now(),
    title, category: cat, subCategory: subCat, style,
    collectionType: 'Pre-Built', isOffer,
    material: mat, dimensions: dim, img: imgSrc, desc
  };
  products.unshift(item);
  saveLocal();
  e.target.reset();
  clearAdminPhoto();
  toggleAdminSubcat();
  renderAll();
  showToast(`"${title}" added to ${cat}!`);
}

// ==================== FILTERS & MODALS ====================
function openCollectionByCategory(n) { state.mainTab = 'All'; state.categoryFilter = n; state.sofaSubFilter = 'All'; switchView('collections'); }
function openCollectionWithMainTab(t) { state.mainTab = t; state.categoryFilter = 'All'; state.sofaSubFilter = 'All'; switchView('collections'); }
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

// ==================== CUSTOM STUDIO PHOTO + WHATSAPP SHARE ====================
async function submitCustomOrder(e) {
  e.preventDefault();
  trackWaClick('Custom Studio Order');
  const cat = document.getElementById('co-category').value;
  const style = document.getElementById('co-style').value;
  const mat = document.getElementById('co-material').value.trim() || 'Open';
  const size = document.getElementById('co-size').value.trim() || 'Open';
  const ref = document.getElementById('co-ref').value.trim() || (customUploadedFile ? `Attached photo: ${customUploadedFile.name}` : 'None');
  const notes = document.getElementById('co-notes').value.trim() || 'None';
  const msg = `Assalam-o-Alaikum ${CFG.brandName}! Custom Order Request:\n• Category: ${cat}\n• Style: ${style}\n• Material: ${mat}\n• Size: ${size}\n• Reference: ${ref}\n• Notes: ${notes}`;

  // Use Native Share API on mobile devices when photo is attached so actual image can be shared straight to WhatsApp!
  if (customUploadedFile && navigator.canShare && navigator.canShare({ files: [customUploadedFile] })) {
    try {
      await navigator.share({ title: `${CFG.brandName} Custom Request`, text: msg, files: [customUploadedFile] });
      showToast('Shared with reference photo!');
      return;
    } catch (err) {
      // User canceled or browser fell back
    }
  }

  // Fallback for Desktop & browsers without file-share: open direct WhatsApp + show 1-click photo save hint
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
  const matches = products.filter(p => !q || (p.title + ' ' + p.category + ' ' + p.subCategory + ' ' + p.style + ' ' + p.material + ' ' + p.desc).toLowerCase().includes(q));
  document.getElementById('search-results-list').innerHTML = matches.length ? matches.slice(0, 20).map(p => `
    <button onclick="closeSearchModal(); openProductModal('${p.id}')" class="w-full flex items-center gap-3 p-3 text-left hover:bg-white/[0.04]">
      <img src="${p.img}" class="w-12 h-10 object-cover border border-subtle shrink-0" />
      <div class="flex-1 min-w-0"><div class="text-xs font-medium truncate">${escapeHtml(p.title)}</div><div class="text-[10px] text-muted-theme">${escapeHtml(p.category)} · ${p.isOffer ? 'Offer' : 'Pre-Built'}</div></div>
      <span class="text-[10px] text-brass">View →</span>
    </button>`).join('') : `<div class="p-6 text-center text-xs text-muted-theme">No results for "${escapeHtml(q)}"</div>`;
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
  document.body.removeChild(ta); showToast('Number copied!');
}

function toggleVoiceover() {
  const btn = document.getElementById('audio-toggle-btn'), toast = document.getElementById('audio-toast');
  if (state.isAudioPlaying) {
    state.isAudioPlaying = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    state.audioOscillators.forEach(o => { try { o.stop(); } catch (e) {} });
    state.audioOscillators = [];
    if (state.audioCtx) { try { state.audioCtx.close(); } catch (e) {} state.audioCtx = null; }
    toast.classList.add('hidden'); toast.classList.remove('flex');
    btn.innerHTML = `<i data-lucide="music" class="w-4 h-4"></i>`;
    if (window.lucide) lucide.createIcons();
    return;
  }
  state.isAudioPlaying = true;
  toast.classList.remove('hidden'); toast.classList.add('flex');
  btn.innerHTML = `<i data-lucide="pause" class="w-4 h-4"></i>`;
  if (window.lucide) lucide.createIcons();
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      const ctx = new AC(); state.audioCtx = ctx;
      const g = ctx.createGain(); g.gain.value = 0.02; g.connect(ctx.destination);
      [130.81, 164.81, 196.0, 246.94].forEach(f => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(); state.audioOscillators.push(o); });
    }
  } catch (e) {}
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(`Welcome to ${CFG.brandName}. Explore pre-built designs across ten categories, or send any reference photo for a customisable order directly on WhatsApp.`);
    u.rate = 0.93; u.onend = () => { if (state.isAudioPlaying) toggleVoiceover(); };
    window.speechSynthesis.speak(u);
  }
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

window.addEventListener('keydown', e => { if (e.key === 'Escape') { closeProductModal(); closeSearchModal(); } });
window.addEventListener('DOMContentLoaded', () => {
  renderAll();
  switchView('home');
  setTimeout(() => { document.getElementById('intro-curtain')?.classList.add('hide'); observeReveals(); }, 800);
});
