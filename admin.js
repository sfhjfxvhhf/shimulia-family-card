(() => {
  const state = {
    owner: '',
    repo: '',
    token: '',
    settings: null,
    settingsSha: '',
    filesData: {}, // { 'data1.json': { sha: '...', items: [...] } }
    allItems: [],
    isFirstSetup: false
  };

  const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const toBn = n => String(n).replace(/\d/g, d => BN_DIGITS[Number(d)]);
  const bnToEn = s => String(s ?? '').replace(/[০-৯]/g, d => BN_DIGITS.indexOf(d));

  const el = {
    logoutBtn: document.getElementById('logoutBtn'),
    loginSection: document.getElementById('loginSection'),
    loginTitle: document.getElementById('loginTitle'),
    loginSubtitle: document.getElementById('loginSubtitle'),
    loginForm: document.getElementById('loginForm'),
    ghOwner: document.getElementById('ghOwner'),
    ghRepo: document.getElementById('ghRepo'),
    ghToken: document.getElementById('ghToken'),
    rememberToken: document.getElementById('rememberToken'),
    adminPasswordInput: document.getElementById('adminPasswordInput'),
    adminPasswordConfirmWrap: document.getElementById('adminPasswordConfirmWrap'),
    adminPasswordConfirm: document.getElementById('adminPasswordConfirm'),
    loginBtn: document.getElementById('loginBtn'),
    loginError: document.getElementById('loginError'),
    dashboardSection: document.getElementById('dashboardSection'),
    statsGrid: document.getElementById('statsGrid'),
    adminTabs: document.getElementById('adminTabs'),
    settingsForm: document.getElementById('settingsForm'),
    popupEnabled: document.getElementById('popupEnabled'),
    editPopupTitle: document.getElementById('editPopupTitle'),
    editPopupMessage: document.getElementById('editPopupMessage'),
    editHeaderNotice: document.getElementById('editHeaderNotice'),
    editNotFoundMessage: document.getElementById('editNotFoundMessage'),
    editFooterName: document.getElementById('editFooterName'),
    editFooterRole: document.getElementById('editFooterRole'),
    editFooterUrl: document.getElementById('editFooterUrl'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
    addPersonForm: document.getElementById('addPersonForm'),
    addSerial: document.getElementById('addSerial'),
    addName: document.getElementById('addName'),
    addFather: document.getElementById('addFather'),
    addHusband: document.getElementById('addHusband'),
    addWard: document.getElementById('addWard'),
    addVillage: document.getElementById('addVillage'),
    addMobile: document.getElementById('addMobile'),
    addMis: document.getElementById('addMis'),
    addTargetFile: document.getElementById('addTargetFile'),
    addPersonBtn: document.getElementById('addPersonBtn'),
    adminSearchInput: document.getElementById('adminSearchInput'),
    adminWardFilter: document.getElementById('adminWardFilter'),
    adminTableInfo: document.getElementById('adminTableInfo'),
    adminTableBody: document.getElementById('adminTableBody'),
    editPersonModal: document.getElementById('editPersonModal'),
    editPersonForm: document.getElementById('editPersonForm'),
    editPersonFile: document.getElementById('editPersonFile'),
    editPersonOldSerial: document.getElementById('editPersonOldSerial'),
    editSerial: document.getElementById('editSerial'),
    editWard: document.getElementById('editWard'),
    editName: document.getElementById('editName'),
    editFather: document.getElementById('editFather'),
    editHusband: document.getElementById('editHusband'),
    editVillage: document.getElementById('editVillage'),
    editMobile: document.getElementById('editMobile'),
    editMis: document.getElementById('editMis'),
    cancelEditModalBtn: document.getElementById('cancelEditModalBtn'),
    saveEditPersonBtn: document.getElementById('saveEditPersonBtn'),
    changePassForm: document.getElementById('changePassForm'),
    oldPass: document.getElementById('oldPass'),
    newPass: document.getElementById('newPass'),
    confirmNewPass: document.getElementById('confirmNewPass'),
    clearLocalTokenBtn: document.getElementById('clearLocalTokenBtn'),
    toast: document.getElementById('toast')
  };

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.toast.classList.remove('show'), 3200);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function sha256(text) {
    const data = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function toBase64Unicode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function fromBase64Unicode(b64) {
    const bin = atob(b64.replace(/\n/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function maskMobile(val) {
    const s = bnToEn(val).trim();
    if (!s) return '';
    if (s.includes('*')) return s;
    const clean = s.replace(/[\s\-]/g, '');
    if (clean.length >= 8) {
      return clean.slice(0, 5) + '****' + clean.slice(-2);
    }
    return clean;
  }

  function maskMis(val) {
    const s = bnToEn(val).trim();
    if (!s) return '';
    if (s.includes('*')) return s;
    const clean = s.replace(/[\s\-]/g, '');
    if (clean.length >= 11) {
      return clean.slice(0, 6) + '****' + clean.slice(-2);
    }
    if (clean.length >= 8) {
      return clean.slice(0, 4) + '****' + clean.slice(-2);
    }
    return clean;
  }

  async function ghGetFile(path) {
    const url = `https://api.github.com/repos/${state.owner}/${state.repo}/contents/${path}?ref=main&t=${Date.now()}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${state.token}`,
        Accept: 'application/vnd.github+json'
      }
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `GitHub Error ${res.status}`);
    }
    const json = await res.json();
    const contentText = fromBase64Unicode(json.content);
    return { sha: json.sha, data: JSON.parse(contentText) };
  }

  async function ghPutFile(path, dataObj, message, sha = null, compactArray = false) {
    const url = `https://api.github.com/repos/${state.owner}/${state.repo}/contents/${path}`;
    let text;
    if (compactArray && Array.isArray(dataObj)) {
      text = '[\n' + dataObj.map(item => '  ' + JSON.stringify(item)).join(',\n') + '\n]\n';
    } else {
      text = JSON.stringify(dataObj, null, 2) + '\n';
    }
    const body = {
      message,
      content: toBase64Unicode(text)
    };
    if (sha) body.sha = sha;

    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${state.token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `GitHub Save Error ${res.status}`);
    }
    return res.json();
  }

  function autoDetectRepo() {
    const savedOwner = localStorage.getItem('gh_owner') || '';
    const savedRepo = localStorage.getItem('gh_repo') || '';
    const savedToken = localStorage.getItem('gh_token') || '';

    if (savedOwner) el.ghOwner.value = savedOwner;
    if (savedRepo) el.ghRepo.value = savedRepo;
    if (savedToken) el.ghToken.value = savedToken;

    if (!savedOwner && location.hostname.endsWith('.github.io')) {
      el.ghOwner.value = location.hostname.split('.')[0];
    }
    if (!savedRepo && location.pathname.split('/').filter(Boolean).length >= 1) {
      const seg = location.pathname.split('/').filter(Boolean)[0];
      if (seg && !seg.endsWith('.html')) el.ghRepo.value = seg;
    }
  }

  async function checkSetupState() {
    autoDetectRepo();
    try {
      const res = await fetch(`settings.json?v=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const s = await res.json();
        if (!s.adminPasswordHash) {
          state.isFirstSetup = true;
          el.loginTitle.textContent = 'প্রথমবার এডমিন পাসওয়ার্ড সেট করুন';
          el.loginSubtitle.textContent = 'প্রথমবার লগইন করছেন! নিচে আপনার GitHub তথ্য এবং নিজের পছন্দমতো নতুন এডমিন পাসওয়ার্ড সেট করুন।';
          el.adminPasswordConfirmWrap.style.display = 'block';
          el.adminPasswordConfirm.required = true;
          el.loginBtn.textContent = 'পাসওয়ার্ড সেট ও প্রবেশ করুন';
        } else {
          state.isFirstSetup = false;
          el.loginTitle.textContent = 'এডমিন লগইন';
          el.loginSubtitle.textContent = 'আপনার GitHub Token এবং এডমিন পাসওয়ার্ড দিয়ে প্রবেশ করুন।';
        }
      }
    } catch {
      el.loginSubtitle.textContent = 'আপনার GitHub তথ্য ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।';
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    el.loginError.style.display = 'none';

    state.owner = el.ghOwner.value.trim();
    state.repo = el.ghRepo.value.trim();
    state.token = el.ghToken.value.trim();
    const pass = el.adminPasswordInput.value;

    if (!state.owner || !state.repo || !state.token || !pass) {
      showLoginError('সবগুলো ঘর পূরণ করুন।');
      return;
    }

    el.loginBtn.disabled = true;
    el.loginBtn.textContent = 'যাচাই হচ্ছে...';

    try {
      const settingsFile = await ghGetFile('settings.json');
      if (!settingsFile) {
        throw new Error('settings.json ফাইলটি রিপোজিটরিতে পাওয়া যায়নি!');
      }

      state.settings = settingsFile.data;
      state.settingsSha = settingsFile.sha;

      if (!state.settings.adminPasswordHash) {
        if (pass.length < 4) {
          throw new Error('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের দিন।');
        }
        if (pass !== el.adminPasswordConfirm.value) {
          throw new Error('দুটি পাসওয়ার্ড এক হয়নি!');
        }
        state.settings.adminPasswordHash = await sha256(pass);
        const putRes = await ghPutFile('settings.json', state.settings, 'Set initial admin password', state.settingsSha);
        state.settingsSha = putRes.content.sha;
        showToast('✅ নতুন এডমিন পাসওয়ার্ড সেভ হয়েছে!');
      } else {
        const enteredHash = await sha256(pass);
        if (enteredHash !== state.settings.adminPasswordHash) {
          throw new Error('ভুল এডমিন পাসওয়ার্ড! আবার চেষ্টা করুন।');
        }
      }

      localStorage.setItem('gh_owner', state.owner);
      localStorage.setItem('gh_repo', state.repo);
      if (el.rememberToken.checked) {
        localStorage.setItem('gh_token', state.token);
      } else {
        localStorage.removeItem('gh_token');
      }

      el.loginSection.style.display = 'none';
      el.dashboardSection.style.display = 'block';
      el.logoutBtn.style.display = 'inline-flex';

      await loadDashboardData();
    } catch (err) {
      showLoginError(err.message || 'লগইন ব্যর্থ হয়েছে। তথ্য যাচাই করুন।');
    } finally {
      el.loginBtn.disabled = false;
      el.loginBtn.textContent = state.isFirstSetup ? 'পাসওয়ার্ড সেট ও প্রবেশ করুন' : 'প্রবেশ করুন';
    }
  }

  function showLoginError(msg) {
    el.loginError.textContent = '⚠️ ' + msg;
    el.loginError.style.display = 'block';
  }

  async function loadDashboardData() {
    showToast('⏳ ডাটা লোড হচ্ছে...');
    const files = state.settings.dataFiles || [];
    state.filesData = {};
    state.allItems = [];

    const loaded = await Promise.all(
      files.map(async fileName => {
        try {
          const res = await ghGetFile(fileName);
          return { fileName, res };
        } catch {
          return { fileName, res: null };
        }
      })
    );

    loaded.forEach(({ fileName, res }) => {
      if (res && Array.isArray(res.data)) {
        state.filesData[fileName] = { sha: res.sha, items: res.data };
        res.data.forEach(item => {
          state.allItems.push({ ...item, _file: fileName });
        });
      }
    });

    state.allItems.sort((a, b) => Number(a.serial) - Number(b.serial));

    fillSettingsForm();
    fillTargetFileSelect();
    renderStats();
    renderAdminTable();
    showToast('✅ সব ডাটা লোড সম্পন্ন!');
  }

  function renderStats() {
    const wardCounts = {};
    for (let w = 1; w <= 9; w++) wardCounts[w] = 0;
    state.allItems.forEach(item => {
      const w = Number(item.ward);
      if (wardCounts[w] !== undefined) wardCounts[w]++;
    });

    let html = `
      <div class="stat-card" style="border-left-color:var(--gov-red);">
        <div class="stat-num">${toBn(state.allItems.length)}</div>
        <div class="stat-label">মোট উপকারভোগী</div>
      </div>
    `;
    for (let w = 1; w <= 9; w++) {
      html += `
        <div class="stat-card">
          <div class="stat-num">${toBn(wardCounts[w])}</div>
          <div class="stat-label">ওয়ার্ড ${toBn(w)}</div>
        </div>
      `;
    }
    el.statsGrid.innerHTML = html;
  }

  function fillSettingsForm() {
    const s = state.settings;
    el.popupEnabled.checked = Boolean(s.popup && s.popup.enabled);
    el.editPopupTitle.value = (s.popup && s.popup.title) || '';
    el.editPopupMessage.value = (s.popup && s.popup.message) || '';
    el.editHeaderNotice.value = s.headerNotice || '';
    el.editNotFoundMessage.value = s.notFoundMessage || '';
    el.editFooterName.value = s.footerCreditName || '';
    el.editFooterRole.value = s.footerCreditRole || '';
    el.editFooterUrl.value = s.footerCreditUrl || '';
  }

  function fillTargetFileSelect() {
    const files = state.settings.dataFiles || [];
    const nextNum = files.length + 1;
    const nextFileName = `data${nextNum}.json`;

    let opts = `<option value="${nextFileName}">নতুন ফাইল তৈরি করুন (${nextFileName}) — প্রস্তাবিত</option>`;
    files.slice().reverse().forEach(f => {
      const count = state.filesData[f] ? state.filesData[f].items.length : 0;
      opts += `<option value="${f}">${f} (${toBn(count)} জন)</option>`;
    });
    el.addTargetFile.innerHTML = opts;
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    el.saveSettingsBtn.disabled = true;
    el.saveSettingsBtn.textContent = 'সেভ হচ্ছে...';

    try {
      const latest = await ghGetFile('settings.json');
      state.settings = latest.data;
      state.settingsSha = latest.sha;

      state.settings.popup = {
        enabled: el.popupEnabled.checked,
        title: el.editPopupTitle.value.trim(),
        message: el.editPopupMessage.value.trim()
      };
      state.settings.headerNotice = el.editHeaderNotice.value.trim();
      state.settings.notFoundMessage = el.editNotFoundMessage.value.trim();
      state.settings.footerCreditName = el.editFooterName.value.trim();
      state.settings.footerCreditRole = el.editFooterRole.value.trim();
      state.settings.footerCreditUrl = el.editFooterUrl.value.trim();

      const res = await ghPutFile('settings.json', state.settings, 'Update popup and notice settings via admin', state.settingsSha);
      state.settingsSha = res.content.sha;
      showToast('✅ পপআপ ও নোটিশ লাইভ হয়েছে! (৩০ সেকেন্ডের মধ্যে সাইটে দেখা যাবে)');
    } catch (err) {
      alert('ত্রুটি: ' + err.message);
    } finally {
      el.saveSettingsBtn.disabled = false;
      el.saveSettingsBtn.textContent = '💾 পরিবর্তন সেভ ও লাইভ করুন';
    }
  }

  async function handleAddPerson(e) {
    e.preventDefault();
    const serial = Number(bnToEn(el.addSerial.value).trim());
    if (!serial) return alert('সঠিক ক্রমিক নং দিন।');

    if (state.allItems.some(i => Number(i.serial) === serial)) {
      if (!confirm(`ক্রমিক ${serial} ইতিমধ্যেই তালিকায় আছে! তবুও কি যোগ করবেন?`)) return;
    }

    const newPerson = {
      serial,
      mis: maskMis(el.addMis.value),
      name: el.addName.value.trim(),
      father: el.addFather.value.trim(),
      husband: el.addHusband.value.trim(),
      mobile: maskMobile(el.addMobile.value),
      ward: Number(el.addWard.value),
      village: el.addVillage.value.trim()
    };

    const targetFile = el.addTargetFile.value;
    el.addPersonBtn.disabled = true;
    el.addPersonBtn.textContent = 'সেভ হচ্ছে...';

    try {
      const existing = await ghGetFile(targetFile);
      let items = existing ? existing.data : [];
      const sha = existing ? existing.sha : null;

      items.push(newPerson);
      items.sort((a, b) => Number(a.serial) - Number(b.serial));

      await ghPutFile(targetFile, items, `Add serial ${serial} to ${targetFile}`, sha, true);

      if (!state.settings.dataFiles.includes(targetFile)) {
        const latestSet = await ghGetFile('settings.json');
        state.settings = latestSet.data;
        state.settingsSha = latestSet.sha;
        state.settings.dataFiles.push(targetFile);
        const setRes = await ghPutFile('settings.json', state.settings, `Register ${targetFile} in settings`, state.settingsSha);
        state.settingsSha = setRes.content.sha;
      }

      el.addPersonForm.reset();
      showToast(`✅ ক্রমিক ${serial} সফলভাবে ${targetFile}-এ সেভ হয়েছে!`);
      await loadDashboardData();
    } catch (err) {
      alert('সেভ করা যায়নি: ' + err.message);
    } finally {
      el.addPersonBtn.disabled = false;
      el.addPersonBtn.textContent = '➕ নতুন তথ্য সেভ করুন';
    }
  }

  function renderAdminTable() {
    const q = bnToEn(el.adminSearchInput.value).toLowerCase().trim();
    const ward = el.adminWardFilter.value;

    const matched = state.allItems.filter(item => {
      if (ward !== 'all' && String(item.ward) !== String(ward)) return false;
      if (!q) return true;
      const blob = `${item.serial} ${item.name} ${item.father} ${item.husband} ${item.village} ${item.mobile} ${item.mis}`.toLowerCase();
      return blob.includes(q);
    });

    const limit = 40;
    const slice = matched.slice(0, limit);
    el.adminTableInfo.textContent = `মোট ${toBn(matched.length)} জন মিলেছে (একবারে সর্বোচ্চ ${toBn(limit)} জন দেখানো হচ্ছে)`;

    el.adminTableBody.innerHTML = slice.map(item => `
      <tr>
        <td><strong>${toBn(item.serial)}</strong><br><small style="color:#667;">${escapeHtml(item._file)}</small></td>
        <td><strong>${escapeHtml(item.name)}</strong></td>
        <td>পিতা: ${escapeHtml(item.father)}<br><small>স্বামী: ${escapeHtml(item.husband || '—')}</small></td>
        <td>ওয়ার্ড ${toBn(item.ward)}<br><small>${escapeHtml(item.village)}</small></td>
        <td><code>${escapeHtml(item.mobile || '—')}</code><br><small><code>${escapeHtml(item.mis || '—')}</code></small></td>
        <td>
          <button type="button" class="btn-outline" style="padding:4px 9px;font-size:0.82rem;" data-edit="${item.serial}" data-file="${escapeHtml(item._file)}">এডিট</button>
          <button type="button" class="btn-danger" style="padding:4px 9px;font-size:0.82rem;" data-del="${item.serial}" data-file="${escapeHtml(item._file)}">ডিলিট</button>
        </td>
      </tr>
    `).join('');
  }

  function openEditModal(serial, fileName) {
    const item = state.allItems.find(i => Number(i.serial) === Number(serial) && i._file === fileName);
    if (!item) return;

    el.editPersonFile.value = fileName;
    el.editPersonOldSerial.value = item.serial;
    el.editSerial.value = item.serial;
    el.editWard.value = item.ward;
    el.editName.value = item.name || '';
    el.editFather.value = item.father || '';
    el.editHusband.value = item.husband || '';
    el.editVillage.value = item.village || '';
    el.editMobile.value = item.mobile || '';
    el.editMis.value = item.mis || '';

    el.editPersonModal.classList.add('open');
  }

  async function handleEdit