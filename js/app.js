/**
 * NoteMap — Main application controller.
 */

import {
  requestPersistentStorage,
  getAllDeposits,
  saveDeposit,
  deleteDeposit,
  bulkUpsertDeposits,
} from './db.js';
import {
  generateId,
  escapeHtml,
  formatVND,
  formatShortVND,
  parseAmountInput,
  formatAmountInput,
  getTodayISO,
  addDaysISO,
  getDepositBucket,
  formatDateVi,
  cleanPhoneForTel,
  compressImageFile,
  downloadFile,
  buildICSContent,
  depositsToCSV,
} from './utils.js';
import {
  getCurrentPosition,
  haversineKm,
  formatDistance,
  getAppleMapsUrl,
  getGoogleMapsUrl,
  getBestMapsUrl,
} from './geo.js';
import { MainMapController, PickerMapController } from './map.js';

const state = {
  deposits: [],
  activeTab: 'list',
  listFilter: 'active',
  mapFilter: 'active',
  searchQuery: '',
  userPos: null, // { lat, lng, accuracy }
  selectedMapDepositId: null,
  formCoords: { lat: null, lng: null, accuracy: null },
  formPhotoDataUrl: null,
  pickerOpen: false,
};

// DOM References
const el = {
  totalActiveDeposit: document.getElementById('total-active-deposit'),
  totalActiveCount: document.getElementById('total-active-count'),
  searchInput: document.getElementById('search-input'),
  clearSearchBtn: document.getElementById('clear-search-btn'),
  listFilterChips: document.getElementById('list-filter-chips'),
  listContainer: document.getElementById('list-container'),
  countFilterActive: document.getElementById('count-filter-active'),
  countFilterToday: document.getElementById('count-filter-today'),
  countFilterOverdue: document.getElementById('count-filter-overdue'),
  countFilterDone: document.getElementById('count-filter-done'),

  mapFilterChips: document.getElementById('map-filter-chips'),
  mapOfflineBanner: document.getElementById('map-offline-banner'),
  mapPreviewCard: document.getElementById('map-preview-card'),
  btnMapMyLoc: document.getElementById('btn-map-my-loc'),
  btnMapFitAll: document.getElementById('btn-map-fit-all'),

  statActiveMoney: document.getElementById('stat-active-money'),
  statActiveItems: document.getElementById('stat-active-items'),
  statTodayMoney: document.getElementById('stat-today-money'),
  statTodayItems: document.getElementById('stat-today-items'),
  statOverdueMoney: document.getElementById('stat-overdue-money'),
  statOverdueItems: document.getElementById('stat-overdue-items'),
  statDoneMoney: document.getElementById('stat-done-money'),
  statDoneItems: document.getElementById('stat-done-items'),

  btnExportCsv: document.getElementById('btn-export-csv'),
  btnExportJson: document.getElementById('btn-export-json'),
  inputImportJson: document.getElementById('input-import-json'),
  btnSeedDemo: document.getElementById('btn-seed-demo'),
  btnClearDone: document.getElementById('btn-clear-done'),

  fabAdd: document.getElementById('fab-add'),
  navBtns: document.querySelectorAll('.nav-btn'),
  views: {
    list: document.getElementById('view-list'),
    map: document.getElementById('view-map'),
    tools: document.getElementById('view-tools'),
  },

  modalForm: document.getElementById('modal-form'),
  formModalTitle: document.getElementById('form-modal-title'),
  depositForm: document.getElementById('deposit-form'),
  fieldId: document.getElementById('field-id'),
  gpsStatusText: document.getElementById('gps-status-text'),
  btnRefreshGps: document.getElementById('btn-refresh-gps'),
  btnTogglePicker: document.getElementById('btn-toggle-picker'),
  pickerMapWrap: document.getElementById('picker-map-wrap'),
  fieldLocationNote: document.getElementById('field-location-note'),
  fieldSeller: document.getElementById('field-seller'),
  fieldPhone: document.getElementById('field-phone'),
  fieldItem: document.getElementById('field-item'),
  fieldDeposit: document.getElementById('field-deposit'),
  fieldTotal: document.getElementById('field-total'),
  fieldDate: document.getElementById('field-date'),
  fieldTime: document.getElementById('field-time'),
  fieldPhoto: document.getElementById('field-photo'),
  btnRemovePhoto: document.getElementById('btn-remove-photo'),
  photoPreviewWrap: document.getElementById('photo-preview-wrap'),
  photoPreviewImg: document.getElementById('photo-preview-img'),
  fieldNote: document.getElementById('field-note'),
  editStatusGroup: document.getElementById('edit-status-group'),
  fieldStatus: document.getElementById('field-status'),

  modalDetail: document.getElementById('modal-detail'),
  detailTitle: document.getElementById('detail-title'),
  detailBody: document.getElementById('detail-body'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
function showToast(msg, duration = 2600) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, duration);
}

const mainMap = new MainMapController(document.getElementById('main-map'), {
  onSelectDeposit: (deposit) => {
    state.selectedMapDepositId = deposit.id;
    renderMapPreviewCard(deposit);
  },
  onTileOfflineChange: (isOffline) => {
    el.mapOfflineBanner.classList.toggle('hidden', !isOffline);
  },
});

const pickerMap = new PickerMapController(document.getElementById('picker-map'), {
  onPick: (lat, lng) => {
    state.formCoords = { lat, lng, accuracy: null };
    updateGpsStatusUI(`Đã chọn trên bản đồ (${lat.toFixed(5)}, ${lng.toFixed(5)})`, 'ok');
  },
});

function updateGpsStatusUI(text, mode = 'normal') {
  el.gpsStatusText.textContent = text;
  el.gpsStatusText.classList.remove('gps-status--ok', 'gps-status--err');
  if (mode === 'ok') el.gpsStatusText.classList.add('gps-status--ok');
  if (mode === 'err') el.gpsStatusText.classList.add('gps-status--err');
}

async function refreshData() {
  const rows = await getAllDeposits();
  state.deposits = rows.sort((a, b) => {
    const da = a.pickupDate || '9999-12-31';
    const db = b.pickupDate || '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
  renderAll();
}

function renderAll() {
  renderSummaryAndStats();
  renderListView();
  if (state.activeTab === 'map') {
    renderMapView();
  }
}

function getBucketCounts() {
  let active = 0;
  let today = 0;
  let overdue = 0;
  let done = 0;
  let activeMoney = 0;
  let todayMoney = 0;
  let overdueMoney = 0;
  let doneMoney = 0;

  for (const d of state.deposits) {
    const bucket = getDepositBucket(d);
    const amt = Number(d.depositAmount) || 0;
    if (bucket === 'overdue') {
      overdue += 1;
      active += 1;
      overdueMoney += amt;
      activeMoney += amt;
    } else if (bucket === 'today') {
      today += 1;
      active += 1;
      todayMoney += amt;
      activeMoney += amt;
    } else if (bucket === 'upcoming') {
      active += 1;
      activeMoney += amt;
    } else if (bucket === 'done') {
      done += 1;
      doneMoney += amt;
    }
  }
  return { active, today, overdue, done, activeMoney, todayMoney, overdueMoney, doneMoney };
}

function renderSummaryAndStats() {
  const c = getBucketCounts();
  el.totalActiveDeposit.textContent = formatVND(c.activeMoney);
  el.totalActiveCount.textContent = `${c.active} điểm chờ lấy`;

  el.countFilterActive.textContent = String(c.active);
  el.countFilterToday.textContent = String(c.today);
  el.countFilterOverdue.textContent = String(c.overdue);
  el.countFilterDone.textContent = String(c.done);

  el.statActiveMoney.textContent = formatVND(c.activeMoney);
  el.statActiveItems.textContent = `${c.active} điểm đang chờ`;
  el.statTodayMoney.textContent = formatVND(c.todayMoney);
  el.statTodayItems.textContent = `${c.today} điểm`;
  el.statOverdueMoney.textContent = formatVND(c.overdueMoney);
  el.statOverdueItems.textContent = `${c.overdue} điểm`;
  el.statDoneMoney.textContent = formatVND(c.doneMoney);
  el.statDoneItems.textContent = `${c.done} chuyến`;
}

function matchesSearch(deposit, q) {
  if (!q) return true;
  const hay = [
    deposit.sellerName,
    deposit.phone,
    deposit.itemName,
    deposit.locationNote,
    deposit.note,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q.toLowerCase());
}

function matchesFilter(deposit, filter) {
  const bucket = getDepositBucket(deposit);
  if (filter === 'all') return true;
  if (filter === 'active') return bucket === 'overdue' || bucket === 'today' || bucket === 'upcoming';
  if (filter === 'today') return bucket === 'today';
  if (filter === 'overdue') return bucket === 'overdue';
  if (filter === 'done') return bucket === 'done' || bucket === 'cancelled';
  return true;
}

function getDistanceLabel(deposit) {
  if (!state.userPos || deposit.lat == null || deposit.lng == null) return '';
  const km = haversineKm(state.userPos.lat, state.userPos.lng, deposit.lat, deposit.lng);
  return km != null ? `cách ${formatDistance(km)}` : '';
}

function renderDepositCard(d) {
  const bucket = getDepositBucket(d);
  const tel = cleanPhoneForTel(d.phone);
  const hasCoords = d.lat != null && d.lng != null;
  const mapsUrl = hasCoords ? getBestMapsUrl(d.lat, d.lng, d.sellerName || 'Điểm lấy hàng') : '#';
  const remaining = d.totalAmount > 0 ? Math.max(0, d.totalAmount - (d.depositAmount || 0)) : 0;
  const distLabel = getDistanceLabel(d);

  const badgeText =
    bucket === 'done'
      ? '✓ Đã lấy hàng'
      : bucket === 'cancelled'
        ? 'Đã hủy'
        : `${formatDateVi(d.pickupDate)}${d.pickupTime ? ` • ${d.pickupTime}` : ''}`;

  const canComplete = bucket !== 'done' && bucket !== 'cancelled';

  return `
    <article class="deposit-card deposit-card--${bucket}" data-card-id="${escapeHtml(d.id)}">
      <div class="card-top">
        <div class="card-seller-wrap">
          <h3 class="card-seller">${escapeHtml(d.sellerName || 'Chưa đặt tên')}</h3>
          ${d.itemName ? `<p class="card-item">${escapeHtml(d.itemName)}</p>` : ''}
        </div>
        <div class="card-money">
          <span class="money-deposit">${formatVND(d.depositAmount)}</span>
          ${remaining > 0 ? `<span class="money-remaining">Trả thêm: ${formatShortVND(remaining)}</span>` : ''}
        </div>
      </div>

      <div class="card-meta">
        <span class="badge badge--${bucket}">📅 ${escapeHtml(badgeText)}</span>
        ${d.phone ? `<span class="badge">📞 ${escapeHtml(d.phone)}</span>` : ''}
        ${distLabel ? `<span class="badge">📏 ${escapeHtml(distLabel)}</span>` : ''}
        ${d.photoDataUrl ? `<span class="badge">📷 Có ảnh</span>` : ''}
      </div>

      ${
        d.locationNote || hasCoords
          ? `<p class="card-location">
              <span>📍</span>
              <span>${escapeHtml(d.locationNote || `${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}`)}</span>
            </p>`
          : ''
      }

      <div class="card-actions" data-stop-card-click="1">
        <a
          class="card-act-btn card-act-btn--call ${tel ? '' : 'card-act-btn--disabled'}"
          href="${tel ? `tel:${escapeHtml(tel)}` : '#'}"
        >📞 Gọi</a>
        <a
          class="card-act-btn card-act-btn--nav ${hasCoords ? '' : 'card-act-btn--disabled'}"
          href="${escapeHtml(mapsUrl)}"
          target="_blank"
          rel="noopener"
        >🧭 Đường đi</a>
        ${
          canComplete
            ? `<button class="card-act-btn card-act-btn--done" type="button" data-action="mark-done" data-id="${escapeHtml(d.id)}">✅ Đã lấy</button>`
            : `<button class="card-act-btn" type="button" data-action="reopen" data-id="${escapeHtml(d.id)}">↩️ Mở lại</button>`
        }
      </div>
    </article>
  `;
}

function renderListView() {
  const q = state.searchQuery.trim();
  const filtered = state.deposits.filter(
    (d) => matchesFilter(d, state.listFilter) && matchesSearch(d, q)
  );

  if (state.deposits.length === 0) {
    el.listContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🛵</div>
        <h3>Chưa có điểm cọc nào</h3>
        <p>Khi đi mua hàng và đặt cọc, bấm nút <strong>"+ Ghi cọc"</strong> bên dưới để lưu ngay vị trí GPS, SĐT, tiền cọc và ngày hẹn lấy.</p>
        <button id="empty-add-btn" class="btn btn-primary" type="button">+ Ghi điểm cọc đầu tiên</button>
      </div>
    `;
    const btn = document.getElementById('empty-add-btn');
    if (btn) btn.addEventListener('click', () => openFormModal());
    return;
  }

  if (filtered.length === 0) {
    el.listContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🔎</div>
        <h3>Không có kết quả phù hợp</h3>
        <p>Thử đổi bộ lọc trạng thái hoặc xóa từ khóa tìm kiếm.</p>
      </div>
    `;
    return;
  }

  const groups = {
    overdue: { title: '🔴 Quá hạn chưa lấy', items: [] },
    today: { title: '🟠 Hẹn lấy hôm nay', items: [] },
    upcoming: { title: '🟡 Sắp tới', items: [] },
    done: { title: '🟢 Đã lấy hàng', items: [] },
    cancelled: { title: '⚪ Đã hủy / Hoàn cọc', items: [] },
  };

  for (const d of filtered) {
    const b = getDepositBucket(d);
    if (groups[b]) groups[b].items.push(d);
  }

  let html = '';
  for (const key of ['overdue', 'today', 'upcoming', 'done', 'cancelled']) {
    const g = groups[key];
    if (g.items.length === 0) continue;
    const groupTotal = g.items.reduce((sum, item) => sum + (Number(item.depositAmount) || 0), 0);
    html += `
      <div class="group-header group-header--${key}">
        <span>${g.title} (${g.items.length})</span>
        <span>${formatShortVND(groupTotal)}</span>
      </div>
      ${g.items.map(renderDepositCard).join('')}
    `;
  }

  el.listContainer.innerHTML = html;
}

function renderMapView(autoFit = false) {
  const filtered = state.deposits.filter((d) => matchesFilter(d, state.mapFilter));
  mainMap.renderDeposits(filtered, { autoFit });
  mainMap.invalidateSize();

  if (state.userPos) {
    mainMap.setUserLocation(state.userPos.lat, state.userPos.lng, false);
  }

  if (state.selectedMapDepositId) {
    const found = filtered.find((d) => d.id === state.selectedMapDepositId);
    if (found) {
      renderMapPreviewCard(found);
    } else {
      closeMapPreviewCard();
    }
  }
}

function renderMapPreviewCard(d) {
  const bucket = getDepositBucket(d);
  const tel = cleanPhoneForTel(d.phone);
  const hasCoords = d.lat != null && d.lng != null;
  const mapsUrl = hasCoords ? getBestMapsUrl(d.lat, d.lng, d.sellerName || 'Điểm lấy hàng') : '#';
  const distLabel = getDistanceLabel(d);

  el.mapPreviewCard.innerHTML = `
    <div class="map-preview-head">
      <div>
        <h3 class="card-seller">${escapeHtml(d.sellerName || 'Điểm cọc')}</h3>
        <div class="card-item">
          <strong style="color: var(--primary-dark)">${formatVND(d.depositAmount)}</strong>
          ${d.itemName ? ` • ${escapeHtml(d.itemName)}` : ''}
        </div>
      </div>
      <button type="button" class="map-preview-close" id="btn-close-map-preview" aria-label="Đóng">✕</button>
    </div>
    <div class="card-meta" style="margin-top:6px;">
      <span class="badge badge--${bucket}">📅 ${escapeHtml(formatDateVi(d.pickupDate))}</span>
      ${distLabel ? `<span class="badge">📏 ${escapeHtml(distLabel)}</span>` : ''}
    </div>
    ${d.locationNote ? `<p class="card-location">📍 ${escapeHtml(d.locationNote)}</p>` : ''}
    <div class="card-actions">
      <a class="card-act-btn card-act-btn--call ${tel ? '' : 'card-act-btn--disabled'}" href="${tel ? `tel:${escapeHtml(tel)}` : '#'}">📞 Gọi</a>
      <a class="card-act-btn card-act-btn--nav ${hasCoords ? '' : 'card-act-btn--disabled'}" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener">🧭 Chỉ đường</a>
      <button class="card-act-btn" type="button" id="btn-map-open-detail">📄 Chi tiết</button>
    </div>
  `;
  el.mapPreviewCard.classList.remove('hidden');

  document.getElementById('btn-close-map-preview').addEventListener('click', closeMapPreviewCard);
  document.getElementById('btn-map-open-detail').addEventListener('click', () => openDetailModal(d.id));
}

function closeMapPreviewCard() {
  state.selectedMapDepositId = null;
  el.mapPreviewCard.classList.add('hidden');
}

function switchTab(tab) {
  state.activeTab = tab;
  el.navBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  Object.entries(el.views).forEach(([key, section]) => {
    section.classList.toggle('active', key === tab);
  });

  // Hide FAB on tools tab so settings buttons are unobstructed
  el.fabAdd.classList.toggle('hidden', tab === 'tools');

  if (tab === 'map') {
    renderMapView();
    trySilentGPS();
  }
}

async function trySilentGPS() {
  if (!navigator.permissions || !navigator.permissions.query) return;
  try {
    const res = await navigator.permissions.query({ name: 'geolocation' });
    if (res.state === 'granted') {
      const pos = await getCurrentPosition({ maximumAge: 30000, timeout: 6000 });
      state.userPos = pos;
      mainMap.setUserLocation(pos.lat, pos.lng, false);
      renderListView();
    }
  } catch {
    // Ignore silent GPS failures
  }
}

async function captureGPSForForm() {
  updateGpsStatusUI('Đang bắt tín hiệu GPS...', 'normal');
  el.btnRefreshGps.disabled = true;
  try {
    const pos = await getCurrentPosition();
    state.userPos = pos;
    state.formCoords = { lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy };
    updateGpsStatusUI(
      `Đã chốt vị trí (${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)} • ±${pos.accuracy}m)`,
      'ok'
    );
    if (state.pickerOpen) {
      pickerMap.open(pos.lat, pos.lng);
    }
  } catch (err) {
    updateGpsStatusUI(err.message, 'err');
  } finally {
    el.btnRefreshGps.disabled = false;
  }
}

function openFormModal(existing = null) {
  el.depositForm.reset();
  state.pickerOpen = false;
  el.pickerMapWrap.classList.add('hidden');
  el.btnTogglePicker.textContent = '🗺️ Chọn tay';

  if (existing) {
    el.formModalTitle.textContent = 'Sửa điểm cọc';
    el.fieldId.value = existing.id;
    el.fieldSeller.value = existing.sellerName || '';
    el.fieldPhone.value = existing.phone || '';
    el.fieldItem.value = existing.itemName || '';
    el.fieldDeposit.value = formatAmountInput(existing.depositAmount);
    el.fieldTotal.value = formatAmountInput(existing.totalAmount);
    el.fieldDate.value = existing.pickupDate || getTodayISO();
    el.fieldTime.value = existing.pickupTime || '';
    el.fieldLocationNote.value = existing.locationNote || '';
    el.fieldNote.value = existing.note || '';
    el.fieldStatus.value = existing.status || 'active';
    el.editStatusGroup.classList.remove('hidden');

    state.formCoords = {
      lat: existing.lat ?? null,
      lng: existing.lng ?? null,
      accuracy: existing.locationAccuracy ?? null,
    };
    if (existing.lat != null && existing.lng != null) {
      updateGpsStatusUI(`Đã có tọa độ (${existing.lat.toFixed(5)}, ${existing.lng.toFixed(5)})`, 'ok');
    } else {
      updateGpsStatusUI('Chưa có tọa độ GPS', 'normal');
    }

    setFormPhoto(existing.photoDataUrl || null);
  } else {
    el.formModalTitle.textContent = 'Ghi điểm cọc mới';
    el.fieldId.value = '';
    el.fieldDate.value = addDaysISO(getTodayISO(), 1); // Default tomorrow
    el.fieldStatus.value = 'active';
    el.editStatusGroup.classList.add('hidden');
    state.formCoords = { lat: null, lng: null, accuracy: null };
    setFormPhoto(null);

    el.modalForm.classList.remove('hidden');
    captureGPSForForm();
    return;
  }

  el.modalForm.classList.remove('hidden');
}

function closeModal(name) {
  if (name === 'form') el.modalForm.classList.add('hidden');
  if (name === 'detail') el.modalDetail.classList.add('hidden');
}

function setFormPhoto(dataUrl) {
  state.formPhotoDataUrl = dataUrl;
  if (dataUrl) {
    el.photoPreviewImg.src = dataUrl;
    el.photoPreviewWrap.classList.remove('hidden');
    el.btnRemovePhoto.classList.remove('hidden');
  } else {
    el.photoPreviewImg.removeAttribute('src');
    el.photoPreviewWrap.classList.add('hidden');
    el.btnRemovePhoto.classList.add('hidden');
    el.fieldPhoto.value = '';
  }
}

function openDetailModal(id) {
  const d = state.deposits.find((item) => item.id === id);
  if (!d) return;

  const bucket = getDepositBucket(d);
  const tel = cleanPhoneForTel(d.phone);
  const hasCoords = d.lat != null && d.lng != null;
  const remaining = d.totalAmount > 0 ? Math.max(0, d.totalAmount - (d.depositAmount || 0)) : 0;
  const distLabel = getDistanceLabel(d);

  el.detailTitle.textContent = d.sellerName || 'Chi tiết điểm cọc';
  el.detailBody.innerHTML = `
    ${d.photoDataUrl ? `<img class="detail-photo" src="${d.photoDataUrl}" alt="Ảnh hàng hóa" />` : ''}
    <div class="detail-kv">
      <span>Số tiền đã cọc</span>
      <strong style="color: var(--primary-dark); font-size: 17px">${formatVND(d.depositAmount)}</strong>
    </div>
    ${
      d.totalAmount > 0
        ? `<div class="detail-kv"><span>Tổng dự kiến / Còn lại</span><strong>${formatVND(d.totalAmount)} (Còn ${formatVND(remaining)})</strong></div>`
        : ''
    }
    <div class="detail-kv">
      <span>Ngày hẹn lấy</span>
      <strong>${escapeHtml(formatDateVi(d.pickupDate))}${d.pickupTime ? ` lúc ${escapeHtml(d.pickupTime)}` : ''}</strong>
    </div>
    ${d.itemName ? `<div class="detail-kv"><span>Mặt hàng</span><strong>${escapeHtml(d.itemName)}</strong></div>` : ''}
    ${d.phone ? `<div class="detail-kv"><span>Số điện thoại</span><strong>${escapeHtml(d.phone)}</strong></div>` : ''}
    ${d.locationNote ? `<div class="detail-kv"><span>Mô tả vị trí</span><strong>${escapeHtml(d.locationNote)}</strong></div>` : ''}
    ${
      hasCoords
        ? `<div class="detail-kv"><span>Tọa độ GPS</span><strong>${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}${distLabel ? ` (${escapeHtml(distLabel)})` : ''}</strong></div>`
        : ''
    }
    ${d.note ? `<div class="detail-kv"><span>Ghi chú</span><strong>${escapeHtml(d.note)}</strong></div>` : ''}

    <div class="detail-actions-grid">
      <a class="btn btn-secondary ${tel ? '' : 'card-act-btn--disabled'}" href="${tel ? `tel:${escapeHtml(tel)}` : '#'}">📞 Gọi điện</a>
      <button class="btn btn-outline" type="button" id="detail-btn-copy-phone" ${d.phone ? '' : 'disabled'}>📋 Chép SĐT</button>
      <a class="btn btn-primary ${hasCoords ? '' : 'card-act-btn--disabled'}" href="${hasCoords ? escapeHtml(getAppleMapsUrl(d.lat, d.lng, d.sellerName || 'Điểm lấy hàng')) : '#'}" target="_blank" rel="noopener">🍎 Apple Maps</a>
      <a class="btn btn-outline ${hasCoords ? '' : 'card-act-btn--disabled'}" href="${hasCoords ? escapeHtml(getGoogleMapsUrl(d.lat, d.lng)) : '#'}" target="_blank" rel="noopener">🧭 Google Maps</a>
      <button class="btn btn-outline" type="button" id="detail-btn-calendar">📅 Lưu Lịch iPhone</button>
      ${
        hasCoords
          ? `<button class="btn btn-outline" type="button" id="detail-btn-show-map">🗺️ Xem trên Map</button>`
          : `<button class="btn btn-outline" type="button" disabled>🗺️ Chưa có GPS</button>`
      }
      ${
        bucket !== 'done'
          ? `<button class="btn btn-primary" type="button" id="detail-btn-done">✅ Đã lấy hàng</button>`
          : `<button class="btn btn-outline" type="button" id="detail-btn-reopen">↩️ Mở lại đơn</button>`
      }
      <button class="btn btn-outline" type="button" id="detail-btn-edit">✏️ Sửa thông tin</button>
    </div>

    <div style="margin-top: 12px;">
      <button class="btn btn-danger-outline btn-block" type="button" id="detail-btn-delete">🗑️ Xóa điểm cọc này</button>
    </div>
  `;

  el.modalDetail.classList.remove('hidden');

  const btnCopy = document.getElementById('detail-btn-copy-phone');
  if (btnCopy && d.phone) {
    btnCopy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(d.phone);
        showToast(`Đã chép SĐT: ${d.phone}`);
      } catch {
        showToast(`SĐT: ${d.phone}`);
      }
    });
  }

  document.getElementById('detail-btn-calendar').addEventListener('click', () => {
    const ics = buildICSContent(d);
    downloadFile(`notemap-${d.pickupDate || 'hen'}.ics`, ics, 'text/calendar;charset=utf-8');
    showToast('Đã tạo lịch hẹn (.ics) — mở file để lưu vào Lịch iPhone');
  });

  const btnShowMap = document.getElementById('detail-btn-show-map');
  if (btnShowMap && hasCoords) {
    btnShowMap.addEventListener('click', () => {
      closeModal('detail');
      switchTab('map');
      mainMap.focusPoint(d.lat, d.lng, 16);
      state.selectedMapDepositId = d.id;
      renderMapPreviewCard(d);
    });
  }

  const btnDone = document.getElementById('detail-btn-done');
  if (btnDone) {
    btnDone.addEventListener('click', async () => {
      await updateDepositStatus(d.id, 'done');
      closeModal('detail');
    });
  }

  const btnReopen = document.getElementById('detail-btn-reopen');
  if (btnReopen) {
    btnReopen.addEventListener('click', async () => {
      await updateDepositStatus(d.id, 'active');
      closeModal('detail');
    });
  }

  document.getElementById('detail-btn-edit').addEventListener('click', () => {
    closeModal('detail');
    openFormModal(d);
  });

  document.getElementById('detail-btn-delete').addEventListener('click', async () => {
    if (!confirm(`Xóa vĩnh viễn ghi chú "${d.sellerName || 'này'}"?`)) return;
    await deleteDeposit(d.id);
    closeModal('detail');
    await refreshData();
    showToast('Đã xóa điểm cọc');
  });
}

async function updateDepositStatus(id, newStatus) {
  const existing = state.deposits.find((item) => item.id === id);
  if (!existing) return;
  const updated = {
    ...existing,
    status: newStatus,
    updatedAt: new Date().toISOString(),
    completedAt: newStatus === 'done' ? new Date().toISOString() : null,
  };
  await saveDeposit(updated);
  await refreshData();
  showToast(newStatus === 'done' ? 'Đã đánh dấu hoàn tất lấy hàng!' : 'Đã mở lại điểm cọc');
}

function attachEvents() {
  // Bottom Navigation
  el.navBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Search
  el.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    el.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
    renderListView();
  });
  el.clearSearchBtn.addEventListener('click', () => {
    state.searchQuery = '';
    el.searchInput.value = '';
    el.clearSearchBtn.classList.add('hidden');
    renderListView();
  });

  // List filter chips
  el.listFilterChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.listFilter = chip.dataset.filter;
    el.listFilterChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
    renderListView();
  });

  // Map filter chips
  el.mapFilterChips.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.mapFilter = chip.dataset.mapFilter;
    el.mapFilterChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
    renderMapView(true);
  });

  // Map controls
  el.btnMapMyLoc.addEventListener('click', async () => {
    try {
      showToast('Đang xác định vị trí...', 1500);
      const pos = await getCurrentPosition();
      state.userPos = pos;
      mainMap.setUserLocation(pos.lat, pos.lng, true);
      renderListView();
    } catch (err) {
      showToast(err.message, 3200);
    }
  });

  el.btnMapFitAll.addEventListener('click', () => {
    renderMapView(true);
  });

  // Card clicks in List View (event delegation)
  el.listContainer.addEventListener('click', async (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const { action, id } = actionBtn.dataset;
      if (action === 'mark-done') await updateDepositStatus(id, 'done');
      if (action === 'reopen') await updateDepositStatus(id, 'active');
      return;
    }

    if (e.target.closest('[data-stop-card-click]')) return;

    const card = e.target.closest('[data-card-id]');
    if (card) {
      openDetailModal(card.dataset.cardId);
    }
  });

  // FAB Add
  el.fabAdd.addEventListener('click', () => openFormModal());

  // Close Modals
  document.querySelectorAll('[data-close-modal]').forEach((node) => {
    node.addEventListener('click', () => closeModal(node.dataset.closeModal));
  });

  // Form GPS & Picker
  el.btnRefreshGps.addEventListener('click', captureGPSForForm);
  el.btnTogglePicker.addEventListener('click', () => {
    state.pickerOpen = !state.pickerOpen;
    el.pickerMapWrap.classList.toggle('hidden', !state.pickerOpen);
    el.btnTogglePicker.textContent = state.pickerOpen ? 'Ẩn bản đồ' : '🗺️ Chọn tay';
    if (state.pickerOpen) {
      const lat = state.formCoords.lat ?? state.userPos?.lat ?? null;
      const lng = state.formCoords.lng ?? state.userPos?.lng ?? null;
      pickerMap.open(lat, lng);
    }
  });

  // Format money inputs live
  [el.fieldDeposit, el.fieldTotal].forEach((input) => {
    input.addEventListener('input', () => {
      const num = parseAmountInput(input.value);
      input.value = formatAmountInput(num);
    });
  });

  // Quick amount chips
  document.getElementById('quick-amount-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-amount]');
    if (!btn) return;
    el.fieldDeposit.value = formatAmountInput(Number(btn.dataset.amount));
  });

  // Quick date chips
  document.getElementById('quick-date-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-days]');
    if (!btn) return;
    el.fieldDate.value = addDaysISO(getTodayISO(), Number(btn.dataset.days));
  });

  // Photo capture & compression
  el.fieldPhoto.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      showToast('Đang xử lý ảnh...', 1500);
      const dataUrl = await compressImageFile(file, 1000, 0.76);
      setFormPhoto(dataUrl);
    } catch (err) {
      showToast(err.message || 'Không xử lý được ảnh');
    }
  });

  el.btnRemovePhoto.addEventListener('click', () => setFormPhoto(null));

  // Save Form
  el.depositForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const existingId = el.fieldId.value.trim();
    const prev = existingId ? state.deposits.find((d) => d.id === existingId) : null;
    const now = new Date().toISOString();

    const depositAmount = parseAmountInput(el.fieldDeposit.value);
    const totalAmount = parseAmountInput(el.fieldTotal.value);

    const record = {
      id: existingId || generateId(),
      sellerName: el.fieldSeller.value.trim(),
      phone: el.fieldPhone.value.trim(),
      itemName: el.fieldItem.value.trim(),
      depositAmount,
      totalAmount,
      pickupDate: el.fieldDate.value || getTodayISO(),
      pickupTime: el.fieldTime.value || '',
      lat: state.formCoords.lat,
      lng: state.formCoords.lng,
      locationAccuracy: state.formCoords.accuracy,
      locationNote: el.fieldLocationNote.value.trim(),
      note: el.fieldNote.value.trim(),
      photoDataUrl: state.formPhotoDataUrl,
      status: existingId ? el.fieldStatus.value : 'active',
      createdAt: prev ? prev.createdAt : now,
      updatedAt: now,
      completedAt:
        existingId && el.fieldStatus.value === 'done'
          ? prev?.completedAt || now
          : null,
    };

    await saveDeposit(record);
    closeModal('form');
    await refreshData();
    showToast(existingId ? 'Đã cập nhật điểm cọc!' : 'Đã lưu điểm cọc mới!');
  });

  // Export CSV
  el.btnExportCsv.addEventListener('click', () => {
    if (state.deposits.length === 0) {
      showToast('Chưa có dữ liệu để xuất');
      return;
    }
    const csv = depositsToCSV(state.deposits);
    downloadFile(`NoteMap_${getTodayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('Đã xuất file Excel/CSV');
  });

  // Export JSON Backup
  el.btnExportJson.addEventListener('click', () => {
    if (state.deposits.length === 0) {
      showToast('Chưa có dữ liệu để sao lưu');
      return;
    }
    const payload = JSON.stringify(
      {
        app: 'NoteMap',
        version: 1,
        exportedAt: new Date().toISOString(),
        deposits: state.deposits,
      },
      null,
      2
    );
    downloadFile(`NoteMap_Backup_${getTodayISO()}.json`, payload, 'application/json');
    showToast('Đã tải file sao lưu JSON');
  });

  // Import JSON Backup
  el.inputImportJson.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed.deposits;
      if (!Array.isArray(list)) {
        throw new Error('File sao lưu không đúng định dạng NoteMap');
      }
      await bulkUpsertDeposits(list);
      await refreshData();
      showToast(`Đã khôi phục ${list.length} điểm cọc!`);
    } catch (err) {
      showToast(err.message || 'Lỗi đọc file sao lưu');
    } finally {
      el.inputImportJson.value = '';
    }
  });

  // Demo Data Seeder
  el.btnSeedDemo.addEventListener('click', async () => {
    const today = getTodayISO();
    const now = new Date().toISOString();
    const baseLat = state.userPos?.lat ?? 10.7769;
    const baseLng = state.userPos?.lng ?? 106.7009;

    const samples = [
      {
        id: generateId(),
        sellerName: 'Chú Bảy (Vựa trái cây)',
        phone: '0908123456',
        itemName: '120kg sầu riêng Ri6',
        depositAmount: 2000000,
        totalAmount: 7200000,
        pickupDate: today,
        pickupTime: '08:30',
        lat: baseLat + 0.008,
        lng: baseLng - 0.006,
        locationNote: 'Ngã ba chợ cũ, nhà tôn xanh',
        note: 'Nhớ mang thêm sọt nhựa',
        photoDataUrl: null,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      },
      {
        id: generateId(),
        sellerName: 'Cô Tư (Đồ cũ)',
        phone: '0919654321',
        itemName: 'Tủ mát + 2 bàn inox',
        depositAmount: 500000,
        totalAmount: 2800000,
        pickupDate: addDaysISO(today, -1),
        pickupTime: '14:00',
        lat: baseLat - 0.007,
        lng: baseLng + 0.009,
        locationNote: 'Hẻm 45, đối diện cây xăng',
        note: 'Đi xe ba gác vào vừa',
        photoDataUrl: null,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      },
      {
        id: generateId(),
        sellerName: 'Anh Minh (Kho thanh lý)',
        phone: '0987111222',
        itemName: '50 bao hàng sỉ',
        depositAmount: 3000000,
        totalAmount: 10000000,
        pickupDate: addDaysISO(today, 2),
        pickupTime: '09:00',
        lat: baseLat + 0.014,
        lng: baseLng + 0.011,
        locationNote: 'Gần cầu vượt, kho số 3',
        note: 'Gọi trước 30 phút để mở cổng',
        photoDataUrl: null,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      },
    ];

    await bulkUpsertDeposits(samples);
    await refreshData();
    switchTab('list');
    showToast('Đã thêm 3 điểm cọc mẫu!');
  });

  // Clear Completed
  el.btnClearDone.addEventListener('click', async () => {
    const toRemove = state.deposits.filter((d) => d.status === 'done' || d.status === 'cancelled');
    if (toRemove.length === 0) {
      showToast('Không có đơn đã xong hoặc đã hủy nào');
      return;
    }
    if (!confirm(`Xóa ${toRemove.length} điểm đã lấy hàng / đã hủy?`)) return;
    for (const item of toRemove) {
      await deleteDeposit(item.id);
    }
    await refreshData();
    showToast(`Đã dọn ${toRemove.length} mục`);
  });
}

async function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('./sw.js');
    } catch {
      // Ignore registration failure on non-HTTPS origins except localhost
    }
  }
}

async function init() {
  attachEvents();
  await requestPersistentStorage();
  await refreshData();
  await registerServiceWorker();
}

init();
