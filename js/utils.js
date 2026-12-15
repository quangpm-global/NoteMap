/**
 * Formatting, date, image compression, and export helpers for NoteMap.
 */

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `nm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatVND(amount) {
  const num = Number(amount) || 0;
  return `${num.toLocaleString('vi-VN')} đ`;
}

export function formatShortVND(amount) {
  const num = Number(amount) || 0;
  if (num >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} tỷ`;
  }
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')} tr`;
  }
  if (num >= 1_000) {
    return `${Math.round(num / 1_000)}k`;
  }
  return `${num}đ`;
}

export function parseAmountInput(value) {
  const digits = String(value ?? '').replace(/[^\d]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function formatAmountInput(num) {
  const n = Number(num) || 0;
  return n > 0 ? n.toLocaleString('vi-VN') : '';
}

export function toLocalDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO() {
  return toLocalDateISO(new Date());
}

export function addDaysISO(baseISO, days) {
  const parts = (baseISO || getTodayISO()).split('-').map(Number);
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + days);
  return toLocalDateISO(dt);
}

export function diffDaysFromToday(dateISO) {
  if (!dateISO) return 9999;
  const todayParts = getTodayISO().split('-').map(Number);
  const targetParts = dateISO.split('-').map(Number);
  const todayMs = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]).getTime();
  const targetMs = new Date(targetParts[0], targetParts[1] - 1, targetParts[2]).getTime();
  return Math.round((targetMs - todayMs) / 86_400_000);
}

export function getDepositBucket(deposit) {
  if (deposit.status === 'done') return 'done';
  if (deposit.status === 'cancelled') return 'cancelled';
  const diff = diffDaysFromToday(deposit.pickupDate);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  return 'upcoming';
}

export function formatDateVi(dateISO) {
  if (!dateISO) return 'Chưa hẹn ngày';
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateISO;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const dd = String(parts[2]).padStart(2, '0');
  const mm = String(parts[1]).padStart(2, '0');
  const diff = diffDaysFromToday(dateISO);
  if (diff === 0) return `Hôm nay (${dd}/${mm})`;
  if (diff === 1) return `Ngày mai (${dd}/${mm})`;
  if (diff === -1) return `Hôm qua (${dd}/${mm})`;
  if (diff < -1) return `Quá ${Math.abs(diff)} ngày (${dd}/${mm})`;
  return `${weekdays[dt.getDay()]}, ${dd}/${mm}/${parts[0]}`;
}

export function cleanPhoneForTel(phone) {
  return String(phone ?? '').replace(/[^\d+]/g, '');
}

export function compressImageFile(file, maxDim = 1000, quality = 0.76) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh không hợp lệ'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

function escapeICS(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildICSContent(deposit) {
  const dateStr = (deposit.pickupDate || getTodayISO()).replace(/-/g, '');
  const timeParts = (deposit.pickupTime || '08:00').split(':');
  const hh = String(timeParts[0] || '08').padStart(2, '0');
  const mm = String(timeParts[1] || '00').padStart(2, '0');
  const endHour = String((Number(hh) + 1) % 24).padStart(2, '0');

  const dtStart = `${dateStr}T${hh}${mm}00`;
  const dtEnd = `${dateStr}T${endHour}${mm}00`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const summary = `Lấy hàng: ${deposit.sellerName || 'Khách'} - Cọc ${formatShortVND(deposit.depositAmount)}`;
  const descLines = [
    deposit.itemName ? `Mặt hàng: ${deposit.itemName}` : '',
    `Đã cọc: ${formatVND(deposit.depositAmount)}`,
    deposit.totalAmount > 0
      ? `Còn lại dự kiến: ${formatVND(Math.max(0, deposit.totalAmount - deposit.depositAmount))}`
      : '',
    deposit.phone ? `SĐT: ${deposit.phone}` : '',
    deposit.locationNote ? `Vị trí: ${deposit.locationNote}` : '',
    deposit.lat != null && deposit.lng != null
      ? `Bản đồ: https://maps.apple.com/?ll=${deposit.lat},${deposit.lng}&q=${encodeURIComponent(deposit.sellerName || 'Diem lay hang')}`
      : '',
    deposit.note ? `Ghi chú: ${deposit.note}` : '',
  ].filter(Boolean);

  const location =
    deposit.locationNote ||
    (deposit.lat != null && deposit.lng != null ? `${deposit.lat.toFixed(5)}, ${deposit.lng.toFixed(5)}` : '');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NoteMap//VN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${deposit.id}@notemap`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeICS(summary)}`,
    `DESCRIPTION:${escapeICS(descLines.join('\n'))}`,
    location ? `LOCATION:${escapeICS(location)}` : '',
    deposit.lat != null && deposit.lng != null ? `GEO:${deposit.lat};${deposit.lng}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-PT60M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICS(summary)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

function csvCell(val) {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function depositsToCSV(deposits) {
  const headers = [
    'Trạng thái',
    'Tên người bán',
    'Số điện thoại',
    'Mặt hàng',
    'Tiền đã cọc (VND)',
    'Tổng tiền dự kiến (VND)',
    'Còn lại (VND)',
    'Ngày hẹn lấy',
    'Giờ hẹn',
    'Ghi chú vị trí',
    'Vĩ độ (Lat)',
    'Kinh độ (Lng)',
    'Ghi chú thêm',
    'Ngày tạo',
  ];

  const statusLabels = {
    overdue: 'Quá hạn',
    today: 'Hôm nay',
    upcoming: 'Đang cọc',
    done: 'Đã lấy hàng',
    cancelled: 'Đã hủy',
  };

  const rows = deposits.map((d) => {
    const bucket = getDepositBucket(d);
    const remaining = d.totalAmount > 0 ? Math.max(0, d.totalAmount - d.depositAmount) : 0;
    return [
      statusLabels[bucket] || d.status,
      d.sellerName,
      d.phone,
      d.itemName,
      d.depositAmount || 0,
      d.totalAmount || 0,
      remaining,
      d.pickupDate || '',
      d.pickupTime || '',
      d.locationNote || '',
      d.lat ?? '',
      d.lng ?? '',
      d.note || '',
      d.createdAt ? d.createdAt.slice(0, 10) : '',
    ]
      .map(csvCell)
      .join(',');
  });

  // Add UTF-8 BOM so Microsoft Excel reads Vietnamese characters properly
  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
}
