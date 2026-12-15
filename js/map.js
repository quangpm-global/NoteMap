/**
 * Leaflet map controllers for Main Map view and Modal Location Picker.
 */

import { formatShortVND, getDepositBucket, escapeHtml } from './utils.js';

const DEFAULT_CENTER = [10.7769, 106.7009]; // TP.HCM fallback
const DEFAULT_ZOOM = 13;

const BUCKET_COLORS = {
  overdue: '#dc2626',
  today: '#ea580c',
  upcoming: '#0284c7',
  done: '#16a34a',
  cancelled: '#64748b',
};

function createTileLayer(onOfflineDetected) {
  let errorCount = 0;
  let loadedCount = 0;
  const layer = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap',
  });

  layer.on('tileload', () => {
    loadedCount += 1;
    errorCount = 0;
    if (onOfflineDetected) onOfflineDetected(false);
  });

  layer.on('tileerror', () => {
    errorCount += 1;
    if (errorCount >= 4 && loadedCount === 0 && onOfflineDetected) {
      onOfflineDetected(true);
    }
  });

  return layer;
}

function createDepositIcon(deposit) {
  const bucket = getDepositBucket(deposit);
  const color = BUCKET_COLORS[bucket] || BUCKET_COLORS.upcoming;
  const amountLabel = deposit.depositAmount > 0 ? formatShortVND(deposit.depositAmount) : '';
  const nameLabel = deposit.sellerName ? escapeHtml(deposit.sellerName.slice(0, 14)) : 'Điểm cọc';

  return window.L.divIcon({
    className: 'nm-pin-wrapper',
    html: `
      <div class="nm-pin nm-pin--${bucket}" style="--pin-color: ${color}">
        <span class="nm-pin-badge">${amountLabel ? `${escapeHtml(amountLabel)}` : '•'}</span>
        <span class="nm-pin-name">${nameLabel}</span>
      </div>
    `,
    iconSize: [110, 44],
    iconAnchor: [55, 42],
  });
}

export class MainMapController {
  constructor(container, { onSelectDeposit, onTileOfflineChange } = {}) {
    this.container = container;
    this.onSelectDeposit = onSelectDeposit;
    this.onTileOfflineChange = onTileOfflineChange;
    this.map = null;
    this.markersLayer = null;
    this.userMarker = null;
    this.hasAutoFitted = false;
  }

  ensureInit() {
    if (this.map || !window.L || !this.container) return;
    this.map = window.L.map(this.container, {
      zoomControl: false,
      attributionControl: true,
    }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

    window.L.control.zoom({ position: 'topright' }).addTo(this.map);
    createTileLayer(this.onTileOfflineChange).addTo(this.map);
    this.markersLayer = window.L.layerGroup().addTo(this.map);
  }

  invalidateSize() {
    if (this.map) {
      setTimeout(() => this.map.invalidateSize(), 60);
    }
  }

  setUserLocation(lat, lng, centerOnUser = false) {
    this.ensureInit();
    if (!this.map || lat == null || lng == null) return;
    const latlng = [lat, lng];
    if (!this.userMarker) {
      const icon = window.L.divIcon({
        className: 'nm-user-dot-wrapper',
        html: '<div class="nm-user-dot"><div class="nm-user-dot-pulse"></div></div>',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      this.userMarker = window.L.marker(latlng, { icon, zIndexOffset: 1000 }).addTo(this.map);
    } else {
      this.userMarker.setLatLng(latlng);
    }
    if (centerOnUser) {
      this.map.setView(latlng, Math.max(this.map.getZoom(), 15), { animate: true });
    }
  }

  renderDeposits(deposits, { autoFit = false } = {}) {
    this.ensureInit();
    if (!this.map || !this.markersLayer) return;

    this.markersLayer.clearLayers();
    const coords = [];

    for (const d of deposits) {
      if (d.lat == null || d.lng == null) continue;
      const latlng = [d.lat, d.lng];
      coords.push(latlng);
      const marker = window.L.marker(latlng, {
        icon: createDepositIcon(d),
        zIndexOffset: getDepositBucket(d) === 'overdue' ? 500 : getDepositBucket(d) === 'today' ? 400 : 100,
      });
      marker.on('click', () => {
        if (this.onSelectDeposit) this.onSelectDeposit(d);
      });
      marker.addTo(this.markersLayer);
    }

    if ((autoFit || !this.hasAutoFitted) && coords.length > 0) {
      this.hasAutoFitted = true;
      if (coords.length === 1) {
        this.map.setView(coords[0], 15);
      } else {
        this.map.fitBounds(window.L.latLngBounds(coords), { padding: [45, 45], maxZoom: 16 });
      }
    }
  }

  focusPoint(lat, lng, zoom = 16) {
    this.ensureInit();
    if (!this.map || lat == null || lng == null) return;
    this.map.setView([lat, lng], zoom, { animate: true });
  }
}

export class PickerMapController {
  constructor(container, { onPick } = {}) {
    this.container = container;
    this.onPick = onPick;
    this.map = null;
    this.marker = null;
  }

  open(lat, lng) {
    if (!window.L || !this.container) return;
    const hasCoords = lat != null && lng != null;
    const center = hasCoords ? [lat, lng] : DEFAULT_CENTER;

    if (!this.map) {
      this.map = window.L.map(this.container, {
        zoomControl: true,
        attributionControl: false,
      }).setView(center, hasCoords ? 16 : 12);

      createTileLayer().addTo(this.map);

      this.map.on('click', (e) => {
        this.setPin(e.latlng.lat, e.latlng.lng, true);
      });
    } else {
      this.map.setView(center, hasCoords ? 16 : 12);
    }

    if (hasCoords) {
      this.setPin(lat, lng, false);
    } else if (this.marker) {
      this.map.removeLayer(this.marker);
      this.marker = null;
    }

    setTimeout(() => this.map.invalidateSize(), 80);
  }

  setPin(lat, lng, emit = true) {
    if (!this.map) return;
    const icon = window.L.divIcon({
      className: 'nm-picker-pin-wrapper',
      html: '<div class="nm-picker-pin"></div>',
      iconSize: [28, 28],
      iconAnchor: [14, 28],
    });
    if (!this.marker) {
      this.marker = window.L.marker([lat, lng], { icon, draggable: true }).addTo(this.map);
      this.marker.on('dragend', () => {
        const pos = this.marker.getLatLng();
        if (this.onPick) this.onPick(pos.lat, pos.lng);
      });
    } else {
      this.marker.setLatLng([lat, lng]);
    }
    this.map.panTo([lat, lng]);
    if (emit && this.onPick) {
      this.onPick(lat, lng);
    }
  }
}
