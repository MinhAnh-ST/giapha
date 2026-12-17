> **Chạy cho nhiều dòng họ trên VPS của công ty** (một code, mỗi họ một Firebase riêng): xem file **HUONG-DAN-VPS.md**.

# Gia phả online — miễn phí, chạy trên GitHub Pages + Firebase

Trang gia phả cho dòng họ: phả đồ, hồ sơ từng người, lịch giỗ âm lịch, tra cứu xưng hô,
bản đồ mộ phần (ghim GPS, ảnh, chỉ đường), lộ trình Chạp mả, phiếu khai báo gửi qua link,
trang quản trị, in phả đồ khổ lớn, thẻ mã QR.

Chưa điền cấu hình thì trang chạy **chế độ demo** với dữ liệu minh họa, lưu trong trình duyệt —
mở `index.html` qua một web server (hoặc GitHub Pages) là xem được ngay.

---

## Các bước đưa lên mạng (khoảng 30–45 phút, làm một lần)

### Bước 1 — Đưa code lên GitHub
1. Tạo tài khoản ở <https://github.com> (nếu chưa có).
2. Bấm **New repository**, đặt tên ví dụ `gia-pha-ho-le`, chọn **Public**, bấm **Create**.
3. Bấm **uploading an existing file**, kéo thả toàn bộ các tệp và thư mục trong gói này
   (`index.html`, `assets/`, `js/`, `firestore.rules`, `README.md`, `.nojekyll`), bấm **Commit changes**.
4. Vào **Settings → Pages**: mục *Source* chọn **Deploy from a branch**, branch **main**, thư mục **/ (root)** → **Save**.
5. Sau 1–2 phút, trang có địa chỉ dạng `https://<tên-tài-khoản>.github.io/gia-pha-ho-le/` (lúc này vẫn là bản demo).

### Bước 2 — Tạo Firebase (lưu dữ liệu, đăng nhập)
1. Vào <https://console.firebase.google.com> → **Add project** → đặt tên → tắt Google Analytics cũng được → **Create**.
   Dùng gói **Spark (miễn phí)**, không cần thẻ.
2. Ở trang dự án bấm biểu tượng **Web `</>`** → đặt tên app → **Register**. Firebase hiện đoạn `firebaseConfig = {...}`.
3. Mở tệp `js/config.js` trên GitHub (bấm biểu tượng bút chì để sửa), chép từng giá trị
   `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` vào mục `FIREBASE` → **Commit**.
   > `apiKey` của Firebase web để công khai là bình thường; dữ liệu được bảo vệ bằng quy tắc ở bước 4.

### Bước 3 — Bật đăng nhập Google
1. Firebase Console → **Build → Authentication → Get started → Sign-in method → Google → Enable** → chọn email hỗ trợ → **Save**.
2. Cũng trong Authentication → **Settings → Authorized domains → Add domain**: thêm `<tên-tài-khoản>.github.io`.

### Bước 4 — Tạo cơ sở dữ liệu
1. **Build → Firestore Database → Create database** → chọn vùng **asia-southeast1 (Singapore)** → **production mode**.
2. Thẻ **Rules**: xóa hết, dán toàn bộ nội dung tệp `firestore.rules` → **Publish**.
3. Thẻ **Data** → **Start collection**: Collection ID `members` → Document ID là **gmail của bạn, viết thường**
   (ví dụ `truongtoc@gmail.com`) → thêm field `role` kiểu *string*, giá trị `admin` → **Save**.

Mở lại trang, bấm **Đăng nhập** bằng đúng gmail đó → thấy mục **Trang quản trị** là xong.

### Bước 5 (tùy chọn) — Ảnh mộ, ảnh chân dung
Cloud Storage của Firebase giờ đòi gói trả tiền, nên trang dùng **Cloudinary** (gói miễn phí):
1. Đăng ký <https://cloudinary.com>, ghi lại **Cloud name** ở trang Dashboard.
2. **Settings → Upload → Upload presets → Add upload preset** → *Signing mode*: **Unsigned** → lưu, ghi lại tên preset.
3. Điền `cloudName` và `uploadPreset` vào mục `CLOUDINARY` trong `js/config.js`.

Ảnh được nén trên điện thoại trước khi tải lên (khoảng vài trăm KB/ảnh). Không cấu hình thì vẫn dán được link ảnh.

---

## Dùng hằng ngày

| Việc | Ở đâu |
|---|---|
| Sửa tên họ, phả ký, tộc ước, câu đối, từ đường, lễ trong năm | Quản trị → Cài đặt dòng họ |
| Cấp quyền cho con cháu (xem đầy đủ / biên tập) | Quản trị → Phân quyền (nhập gmail) |
| Gửi phiếu cho con cháu tự khai | Quản trị → Link mời khai báo → Tạo link → gửi qua Zalo |
| Duyệt phiếu | Quản trị → Phiếu chờ duyệt |
| Nhập nhanh từ Excel | Quản trị → Nhập/xuất → Tải file mẫu → điền → lưu **CSV UTF-8** → chọn file |
| Sao lưu | Quản trị → Nhập/xuất → Tải bản sao lưu (.json), cất vào Google Drive |
| In phả đồ | Menu **In phả đồ** → chọn phái, số đời, khổ giấy (A3…A0) → In / Lưu PDF hoặc tải PNG |
| Thẻ QR treo từ đường | Menu **Thẻ mã QR** → In thẻ |

**Ba mức quyền**
- **Khách** (quét QR, không đăng nhập): xem phả đồ, hồ sơ, lịch giỗ. Không thấy điện thoại, địa chỉ, ngày sinh; không thấy bản đồ mộ (trừ khi admin bật).
- **Thành viên**: xem đầy đủ, ghim mộ, đánh dấu Chạp mả, gửi đề xuất sửa (chờ duyệt).
- **Biên tập / Quản trị**: sửa gia phả, duyệt phiếu; quản trị thêm phân quyền và cài đặt.

**Phong tục được hỗ trợ**: tính đời theo dòng cha, Phái → Chi; con thứ gọi theo miền Trung (đầu lòng là *Hai*);
tên húy, tên thường gọi, tên tự, thụy hiệu; kỵ nhật âm lịch tự đổi ra dương lịch hằng năm (ngày 30 không có thì lùi về 29);
chánh thất / kế thất / thứ thất, con theo từng bà; dưỡng tử; con gái ghi *xuất giá về họ…*, mặc định không chép tiếp bên ngoại
(bật được trong Cài đặt); mộ gió cho người mất ngoài biển; lưu cả địa danh cũ (Bình Định) và mới (Gia Lai).

## Giới hạn miễn phí
Firestore gói miễn phí: lưu 1 GiB, 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày.
Trang gom người trong phả vào 16 khối (mỗi khối tối đa 1 MiB), nên mỗi lượt mở trang chỉ tốn khoảng
17–20 lượt đọc — đủ cho khoảng 2.500 lượt xem mỗi ngày. Một hồ sơ đầy đủ (tiểu sử, quá trình công tác,
công trạng) chỉ khoảng 2–4 KB chữ: 2.000 người cũng chưa tới 10 MB. Ảnh không lưu ở Firebase mà ở Cloudinary.
Trang Quản trị → Nhập/xuất hiện dung lượng từng khối để theo dõi.

## Cấu trúc mã
```
index.html            trang duy nhất (định tuyến bằng #)
assets/style.css      giao diện
js/config.js          ← cấu hình Firebase, Cloudinary, thông tin mặc định
js/store.js           lớp dữ liệu (demo / Firebase)
js/family.js          tính đời, phái, xưng hô
js/lunar.js           âm lịch Việt Nam (thuật toán Hồ Ngọc Đức)
js/app.js             khung, trang chủ, thành viên, hồ sơ, lịch giỗ, xưng hô, phả ký
js/tree.js            phả đồ (kéo, phóng to, thu gọn, dọc/ngang)
js/graves.js          bản đồ mộ, ghim GPS, Chạp mả
js/form.js            phiếu khai báo qua link mời
js/admin.js           quản trị, nhập/xuất Excel
js/print.js           in phả đồ, thẻ QR
firestore.rules       quy tắc bảo mật
```
Thư viện tải từ CDN jsDelivr: Leaflet (bản đồ), qrcode-generator, html2canvas, phông chữ Be Vietnam Pro, Noto Serif, Dancing Script.
Bản đồ nền OpenStreetMap; lớp ảnh vệ tinh của Esri.
