/**
 * Geolocation, distance, and external maps navigation helpers.
 */

export function isIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function getCurrentPosition(options = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Trình duyệt không hỗ trợ định vị GPS.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Bạn chưa cấp quyền Vị trí cho Safari/trình duyệt.'));
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(new Error('Không bắt được tín hiệu GPS tại đây. Hãy chọn trên bản đồ.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Lấy GPS quá lâu. Thử lại hoặc chọn trực tiếp trên bản đồ.'));
        } else {
          reject(new Error('Không thể lấy vị trí hiện tại.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000,
        ...options,
      }
    );
  });
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => v == null || Number.isNaN(Number(v)))) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(km) {
  if (km == null) return '';
  if (km < 1) {
    return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  }
  if (km < 10) {
    return `${km.toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(km)} km`;
}

export function getAppleMapsUrl(lat, lng, label = 'Điểm lấy hàng') {
  return `https://maps.apple.com/?daddr=${lat},${lng}&q=${encodeURIComponent(label)}`;
}

export function getGoogleMapsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function getBestMapsUrl(lat, lng, label = 'Điểm lấy hàng') {
  return isIOSDevice() ? getAppleMapsUrl(lat, lng, label) : getGoogleMapsUrl(lat, lng);
}
