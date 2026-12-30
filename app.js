(() => {
  const state = {
    settings: null,
    allData: [],
    filteredData: [],
    selectedWard: 'all',
    selectedVillage: 'all',
    searchQuery: '',
    currentPage: 1,
    perPage: 20
  };

  const el = {
    siteTitle: document.getElementById('siteTitle'),
    siteSubtitle: document.getElementById('siteSubtitle'),
    locationText: document.getElementById('locationText'),
    headerNoticeBar: document.getElementById('headerNoticeBar'),
    headerNoticeText: document.getElementById('headerNoticeText'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    resultStats: document.getElementById('resultStats'),
    perPageSelect: document.getElementById('perPageSelect'),
    activeFiltersBar: document.getElementById('activeFiltersBar'),
    loadingState: document.getElementById('loadingState'),
    cardsGrid: document.getElementById('cardsGrid'),
    emptyState: document.getElementById('emptyState'),
    emptyTitle: document.getElementById('emptyTitle'),
    pagination: document.getElementById('pagination'),
    sideFilterBtn: document.getElementById('sideFilterBtn'),
    drawerOverlay: document.getElementById('drawerOverlay'),
    filterDrawer: document.getElementById('filterDrawer'),
    closeDrawerBtn: document.getElementById('closeDrawerBtn'),
    wardGrid: document.getElementById('wardGrid'),
    villageSelect: document.getElementById('villageSelect'),
    resetFilterBtn: document.getElementById('resetFilterBtn'),
    applyFilterBtn: document.getElementById('applyFilterBtn'),
    welcomeModal: document.getElementById('welcomeModal'),
    popupTitle: document.getElementById('popupTitle'),
    popupMessage: document.getElementById('popupMessage'),
    closePopupBtn: document.getElementById('closePopupBtn'),
    footerCredit: document.getElementById('footerCredit')
  };

  const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

  function toBanglaNumber(num) {
    return String(num).replace(/\d/g, d => BN_DIGITS[Number(d)]);
  }

  function bnToEnDigits(str) {
    return String(str).replace(/[০-৯]/g, d => BN_DIGITS.indexOf(d));
  }

  function normalizeText(str) {
    if (!str) return '';
    return bnToEnDigits(String(str))
      .toLowerCase()
      .replace(/[ঃ:.,'"`\-()]/g, ' ')
      .replace(/[ী]/g, 'ি')
      .replace(/[ূ]/g, 'ু')
      .replace(/[ড়ঢ়]/g, 'র')
      .replace(/[শষ]/g, 'স')
      .replace(/[য়]/g, 'য')
      .replace(/[ঁ]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildSearchIndex(item) {
    const raw = [
      item.serial,
      item.name,
      item.father,
      item.husband,
      item.village,
      `ওয়ার্ড ${item.ward}`,
      `ward ${item.ward}`,
      item.ward,
      item.mobile,
      item.mis
    ].join(' ');
    return normalizeText(raw);
  }

  async function init() {
    bindEvents();
    try {
      const cacheBust = `v=${Date.now()}`;
      const settingsRes = await fetch(`settings.json?${cacheBust}`, { cache: 'no-store' });
      if (!settingsRes.ok) throw new Error('Settings load failed');
      state.settings = await settingsRes.json();

      applySettings(state.settings);

      const files = Array.isArray(state.settings.dataFiles) && state.settings.dataFiles.length
        ? state.settings.dataFiles
        : ['data1.json'];

      const results = await Promise.all(
        files.map(file =>
          fetch(`${file}?${cacheBust}`, { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : []))
            .catch(() => [])
        )
      );

      const merged = results.flat().filter(Boolean);
      merged.sort((a, b) => Number(a.serial) - Number(b.serial));

      state.allData = merged.map(item => ({
        ...item,
        _searchIndex: buildSearchIndex(item)
      }));

      populateVillages();
      applyFiltersAndRender();
    } catch (err) {
      console.error(err);
      el.resultStats.textContent = 'ডাটা লোড করতে সমস্যা হয়েছে। দয়া করে পেজ রিফ্রেশ দিন।';
      el.emptyState.style.display = 'block';
    } finally {
      el.loadingState.style.display = 'none';
    }
  }

  function applySettings(settings) {
    if (settings.siteTitle) {
      el.siteTitle.textContent = settings.siteTitle;
      document.title = `${settings.siteTitle} — ${settings.siteSubtitle || 'ফ্যামিলি কার্ড তথ্য পোর্টাল'}`;
    }
    if (settings.siteSubtitle) el.siteSubtitle.textContent = settings.siteSubtitle;
    if (settings.locationText) el.locationText.textContent = settings.locationText;

    if (settings.headerNotice && settings.headerNotice.trim()) {
      el.headerNoticeText.textContent = settings.headerNotice;
      el.headerNoticeBar.style.display = 'block';
    } else {
      el.headerNoticeBar.style.display = 'none';
    }

    if (settings.notFoundMessage) {
      el.emptyTitle.textContent = settings.notFoundMessage;
    }

    if (settings.footerCreditName) {
      const role = settings.footerCreditRole ? ` (${escapeHtml(settings.footerCreditRole)})` : '';
      const linkHtml = settings.footerCreditUrl
        ? ` • <a href="${escapeHtml(settings.footerCreditUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">ব্লগ ওয়েবসাইট</a>`
        : '';
      el.footerCredit.innerHTML = `সৌজন্যে: ${escapeHtml(settings.footerCreditName)}${role}${linkHtml} <a href="admin.html" class="admin-stealth-link" title="এডমিন">•</a>`;
    }

    if (settings.popup && settings.popup.enabled) {
      const popupKey = `${settings.popup.title || ''}|${settings.popup.message || ''}`;
      if (sessionStorage.getItem('shimulia_popup_closed') !== popupKey) {
        el.popupTitle.textContent = settings.popup.title || 'জরুরি বিজ্ঞপ্তি';
        el.popupMessage.textContent = settings.popup.message || '';
        el.welcomeModal.classList.add('open');
        el.welcomeModal.dataset.popupKey = popupKey;
      }
    }
  }

  function populateVillages() {
    const ward = state.selectedWard;
    const villageSet = new Set();
    state.allData.forEach(item => {
      if (ward === 'all' || String(item.ward) === String(ward)) {
        if (item.village && item.village.trim()) {
          villageSet.add(item.village.trim());
        }
      }
    });

    const villages = Array.from(villageSet).sort((a, b) => a.localeCompare(b, 'bn'));
    const current = state.selectedVillage;
    el.villageSelect.innerHTML = '<option value="all">সকল গ্রাম</option>';
    villages.forEach(v => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      el.villageSelect.appendChild(opt);
    });

    if (villages.includes(current)) {
      el.villageSelect.value = current;
    } else {
      state.selectedVillage = 'all';
      el.villageSelect.value = 'all';
    }
  }

  function applyFiltersAndRender() {
    const normQuery = normalizeText(state.searchQuery);
    const tokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];

    state.filteredData = state.allData.filter(item => {
      if (state.selectedWard !== 'all' && String(item.ward) !== String(state.selectedWard)) {
        return false;
      }
      if (state.selectedVillage !== 'all' && (item.village || '').trim() !== state.selectedVillage) {
        return false;
      }
      if (tokens.length > 0) {
        for (let i = 0; i < tokens.length; i++) {
          if (!item._searchIndex.includes(tokens[i])) return false;
        }
      }
      return true;
    });

    state.currentPage = 1;
    renderActiveFilters();
    renderPage();
  }

  function renderActiveFilters() {
    const chips = [];
    if (state.selectedWard !== 'all') {
      chips.push(
        `<span class="filter-chip">ওয়ার্ড: ${toBanglaNumber(state.selectedWard)} <button type="button" data-clear="ward" title="বাদ দিন">✕</button></span>`
      );
    }
    if (state.selectedVillage !== 'all') {
      chips.push(
        `<span class="filter-chip">গ্রাম: ${escapeHtml(state.selectedVillage)} <button type="button" data-clear="village" title="বাদ দিন">✕</button></span>`
      );
    }
    el.activeFiltersBar.innerHTML = chips.join('');

    const hasFilter = state.selectedWard !== 'all' || state.selectedVillage !== 'all';
    el.sideFilterBtn.classList.toggle('has-filter', hasFilter);
  }

  function renderPage() {
    const total = state.filteredData.length;
    const totalPages = Math.max(1, Math.ceil(total / state.perPage));
    if (state.currentPage > totalPages) state.currentPage = totalPages;

    const startIdx = (state.currentPage - 1) * state.perPage;
    const endIdx = Math.min(startIdx + state.perPage, total);
    const pageItems = state.filteredData.slice(startIdx, endIdx);

    if (total === 0) {
      el.resultStats.innerHTML = 'মোট <strong>০</strong> জন পাওয়া গেছে';
      el.cardsGrid.innerHTML = '';
      el.emptyState.style.display = 'block';
      el.pagination.innerHTML = '';
      return;
    }

    el.emptyState.style.display = 'none';
    el.resultStats.innerHTML = `মোট <strong>${toBanglaNumber(total)}</strong> জনের মধ্যে <strong>${toBanglaNumber(startIdx + 1)}–${toBanglaNumber(endIdx)}</strong> দেখানো হচ্ছে`;

    el.cardsGrid.innerHTML = pageItems.map(item => {
      const husband = item.husband && item.husband.trim() ? escapeHtml(item.husband) : '—';
      const father = item.father && item.father.trim() ? escapeHtml(item.father) : '—';
      const village = item.village && item.village.trim() ? escapeHtml(item.village) : '—';
      const mobile = item.mobile && item.mobile.trim() ? escapeHtml(item.mobile) : '—';
      const mis = item.mis && item.mis.trim() ? escapeHtml(item.mis) : '—';

      return `
        <article class="person-card">
          <div class="card-top">
            <span class="serial-badge">ক্রমিক নং: ${toBanglaNumber(item.serial)}</span>
            <span class="ward-badge">ওয়ার্ড: ${toBanglaNumber(item.ward)}</span>
          </div>
          <h2 class="person-name">${escapeHtml(item.name)}</h2>
          <div class="card-details">
            <div class="detail-row">
              <span class="detail-label">পিতার নাম:</span>
              <span class="detail-value">${father}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">স্বামীর নাম:</span>
              <span class="detail-value">${husband}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">গ্রাম:</span>
              <span class="detail-value">${village}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">মোবাইল:</span>
              <span class="detail-value masked-value">${mobile}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">MIS নম্বর:</span>
              <span class="detail-value masked-value">${mis}</span>
            </div>
          </div>
        </article>
      `;
    }).join('');

    renderPagination(totalPages);
  }

  function renderPagination(totalPages) {
    if (totalPages <= 1) {
      el.pagination.innerHTML = '';
      return;
    }

    const cur = state.currentPage;
    const buttons = [];

    buttons.push(
      `<button type="button" class="page-btn" data-page="${cur - 1}" ${cur === 1 ? 'disabled' : ''}>« পূর্ববর্তী</button>`
    );

    const pages = new Set([1, totalPages, cur, cur - 1, cur + 1]);
    const sorted = Array.from(pages).filter(p => p >= 1 && p <= totalPages).sort((a, b) => a - b);

    let prev = 0;
    sorted.forEach(p => {
      if (prev && p - prev > 1) {
        buttons.push(`<span style="padding:0 4px;color:#667;">...</span>`);
      }
      buttons.push(
        `<button type="button" class="page-btn ${p === cur ? 'active' : ''}" data-page="${p}">${toBanglaNumber(p)}</button>`
      );
      prev = p;
    });

    buttons.push(
      `<button type="button" class="page-btn" data-page="${cur + 1}" ${cur === totalPages ? 'disabled' : ''}>পরবর্তী »</button>`
    );

    el.pagination.innerHTML = buttons.join('');
  }

  function openDrawer() {
    el.filterDrawer.classList.add('open');
    el.drawerOverlay.classList.add('open');
    el.filterDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    el.filterDrawer.classList.remove('open');
    el.drawerOverlay.classList.remove('open');
    el.filterDrawer.setAttribute('aria-hidden', 'true');
  }

  function closePopup() {
    el.welcomeModal.classList.remove('open');
    const key = el.welcomeModal.dataset.popupKey || 'closed';
    sessionStorage.setItem('shimulia_popup_closed', key);
  }

  function bindEvents() {
    let searchTimer = null;
    el.searchInput.addEventListener('input', e => {
      state.searchQuery = e.target.value;
      el.clearSearchBtn.classList.toggle('visible', state.searchQuery.length > 0);
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applyFiltersAndRender, 150);
    });

    el.clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      el.searchInput.value = '';
      el.clearSearchBtn.classList.remove('visible');
      applyFiltersAndRender();
      el.searchInput.focus();
    });

    el.perPageSelect.addEventListener('change', e => {
      state.perPage = Number(e.target.value) || 20;
      state.currentPage = 1;
      renderPage();
    });

    el.sideFilterBtn.addEventListener('click', openDrawer);
    el.closeDrawerBtn.addEventListener('click', closeDrawer);
    el.drawerOverlay.addEventListener('click', closeDrawer);
    el.applyFilterBtn.addEventListener('click', closeDrawer);

    el.wardGrid.addEventListener('click', e => {
      const btn = e.target.closest('.ward-btn');
      if (!btn) return;
      el.wardGrid.querySelectorAll('.ward-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.selectedWard = btn.dataset.ward;
      populateVillages();
      applyFiltersAndRender();
    });

    el.villageSelect.addEventListener('change', e => {
      state.selectedVillage = e.target.value;
      applyFiltersAndRender();
    });

    el.resetFilterBtn.addEventListener('click', () => {
      state.selectedWard = 'all';
      state.selectedVillage = 'all';
      el.wardGrid.querySelectorAll('.ward-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.ward === 'all');
      });
      populateVillages();
      applyFiltersAndRender();
      closeDrawer();
    });

    el.activeFiltersBar.addEventListener('click', e => {
      const btn = e.target.closest('button[data-clear]');
      if (!btn) return;
      const type = btn.dataset.clear;
      if (type === 'ward') {
        state.selectedWard = 'all';
        state.selectedVillage = 'all';
        el.wardGrid.querySelectorAll('.ward-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.ward === 'all');
        });
        populateVillages();
      } else if (type === 'village') {
        state.selectedVillage = 'all';
        el.villageSelect.value = 'all';
      }
      applyFiltersAndRender();
    });

    el.pagination.addEventListener('click', e => {
      const btn = e.target.closest('.page-btn');
      if (!btn || btn.disabled) return;
      const targetPage = Number(btn.dataset.page);
      if (!targetPage || targetPage === state.currentPage) return;
      state.currentPage = targetPage;
      renderPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    el.closePopupBtn.addEventListener('click', closePopup);
    el.welcomeModal.addEventListener('click', e => {
      if (e.target === el.welcomeModal) closePopup();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeDrawer();
        if (el.welcomeModal.classList.contains('open')) closePopup();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();