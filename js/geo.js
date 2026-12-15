/**
 * Geolocation, distance, and external maps navigation helpers.
 */

export function isIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function requestPositionOnce(opts) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => reject(err),
      opts
    );
  });
}

export async function getCurrentPosition(options = {}) {
  if (!('geolocation' in navigator)) {
    throw new Error('Trình duyệt không hỗ trợ định vị GPS.');
  }

  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    throw new Error('Trang đang chạy HTTP không bảo mật nên bị chặn GPS. Hãy mở qua HTTPS (GitHub Pages).');
  }

  const highAccOpts = {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 15000,
    ...options,
  };

  try {
    return await requestPositionOnce(highAccOpts);
  } catch (err) {
    // Fallback to network/Wi-Fi location indoors if high-accuracy GPS times out or is unavailable
    if (err && (err.code === 2 || err.code === 3) && highAccOpts.enableHighAccuracy) {
      try {
        return await requestPositionOnce({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
      } catch (fallbackErr) {
        err = fallbackErr;
      }
    }

    if (err && err.code === 1) {
      throw new Error('Chưa cấp quyền Vị trí. Hãy bật Dịch vụ định vị cho Safari trong Cài đặt iPhone.');
    }
    if (err && err.code === 2) {
      throw new Error('Không bắt được tín hiệu GPS tại đây. Hãy bấm "Chọn tay" trên bản đồ.');
    }
    if (err && err.code === 3) {
      throw new Error('Lấy GPS quá lâu. Thử lại ngoài trời hoặc bấm "Chọn tay" trên bản đồ.');
    }
    throw new Error('Không thể lấy vị trí hiện tại.');
  }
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
