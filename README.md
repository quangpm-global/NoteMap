# NoteMap — Sổ Cọc & Điểm Thu Hàng (PWA cho iOS)

Ứng dụng Web App (PWA) tối ưu cho iPhone, giúp người đi mua hàng dạo ghi chú nhanh trong vài giây:
- **Vị trí GPS tự động** + chọn/kéo ghim chỉnh tay trên bản đồ.
- **Tên người bán & Số điện thoại** (bấm 1 chạm để gọi hoặc sao chép).
- **Số tiền đã cọc & Tổng tiền dự kiến** (nhập nhanh bằng các nút `200k`, `500k`, `1tr`, `2tr`, `5tr`).
- **Ngày hẹn đến lấy hàng** + xuất lịch `.ics` lưu thẳng vào **Lịch iPhone (Apple Calendar)** để báo chuông.
- **Chụp ảnh hàng hóa / mặt tiền / biên nhận** (tự nén ảnh lưu cục bộ trên máy).
- **Bản đồ trực quan** đổi màu ghim theo trạng thái (*Quá hạn*, *Hôm nay*, *Sắp tới*, *Đã lấy*), kèm nút mở chỉ đường **Apple Maps / Google Maps**.
- **Hoạt động Offline (IndexedDB + Service Worker)** & **Sao lưu Excel/CSV, JSON**.

## Chạy thử trên máy tính

Vì ứng dụng dùng ES Modules và Service Worker, cần chạy qua HTTP server (không mở trực tiếp `file://`):

```bash
python -m http.server 8080
```

Sau đó mở trình duyệt tại `http://localhost:8080`.

## Đưa lên iPhone dùng không cần tài khoản Apple Developer

1. Đưa thư mục dự án lên một dịch vụ hosting HTTPS miễn phí như **GitHub Pages**, **Cloudflare Pages**, hoặc **Vercel** (không cần bước build, deploy trực tiếp thư mục gốc).
2. Mở đường dẫn HTTPS đó bằng trình duyệt **Safari** trên iPhone.
3. Chạm nút **Chia sẻ (Share)** → **Thêm vào MH chính (Add to Home Screen)** → **Thêm**.
4. Mở **NoteMap** từ màn hình chính iPhone để dùng toàn màn hình như app native.

> **Lưu ý:** iOS yêu cầu **HTTPS** để bật định vị GPS và cài PWA. Hãy dùng mục **Sao lưu (.json)** định kỳ để giữ bản dự phòng an toàn.
