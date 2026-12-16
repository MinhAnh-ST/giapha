// ==========================================================
//  CẤU HÌNH — sửa file này khi triển khai cho dòng họ của bạn
// ==========================================================

// 1) Firebase: dán cấu hình web app lấy ở Firebase Console
//    (Project settings → Your apps → Web app → SDK setup and configuration).
//    Để trống apiKey thì trang chạy CHẾ ĐỘ DEMO với dữ liệu mẫu trong trình duyệt.
export const FIREBASE = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

// 2) Cloudinary (tùy chọn) để tải ảnh lên miễn phí.
//    Tạo "unsigned upload preset" trong Cloudinary → Settings → Upload.
//    Để trống thì chỉ dán được đường link ảnh.
export const CLOUDINARY = {
  cloudName: '',
  uploadPreset: '',
};

// 3) Thông tin mặc định lần đầu (sau đó admin sửa trong trang Quản trị → Cài đặt)
export const DEFAULT_SETTINGS = {
  familyName: 'Họ Lê',
  place: 'Hoài Nhơn',
  placeOld: 'Hoài Nhơn, Bình Định (cũ)',
  placeNew: 'Phường Hoài Nhơn, tỉnh Gia Lai',
  founder: 'Ngài Lê Quý Công',
  tagline: 'Uống nước nhớ nguồn',
  intro: '',
  tocUoc: '',
  cauDoiTrai: 'Tổ tiên công đức thiên niên thịnh',
  cauDoiPhai: 'Tử hiếu tôn hiền vạn đại vinh',
  temple: { name: 'Từ đường Họ Lê', address: '', lat: null, lng: null },
  events: [
    { name: 'Giỗ Tổ (giỗ họ)', ld: 12, lm: 1, note: 'Tại từ đường' },
    { name: 'Lễ Chạp mả — tảo mộ toàn tộc', ld: 20, lm: 12, note: 'Tập trung tại từ đường, 6 giờ sáng' },
  ],
  branches: ['Phái Nhất', 'Phái Nhì', 'Phái Ba'],
  gravesPublic: false,
  showDaughtersChildren: false,
};

// Bản đồ: tâm mặc định (Hoài Nhơn)
export const MAP_CENTER = [14.52, 109.03];
