// ==========================================================
//  CẤU HÌNH — sửa file này khi triển khai cho dòng họ của bạn
// ==========================================================

// 1) Firebase: dán cấu hình web app lấy ở Firebase Console
//    (Project settings → Your apps → Web app → SDK setup and configuration).
//    Để trống apiKey thì trang chạy CHẾ ĐỘ DEMO với dữ liệu mẫu trong trình duyệt.
export const FIREBASE = {
  apiKey: "AIzaSyCRLE3zQkDmE_5_pSCcMlZ7FyPMEcm17Xs",
  authDomain: "giapha-8f029.firebaseapp.com",
  databaseURL: "https://giapha-8f029-default-rtdb.firebaseio.com",
  projectId: "giapha-8f029",
  storageBucket: "giapha-8f029.firebasestorage.app",
  messagingSenderId: "172017906234",
  appId: "1:172017906234:web:5dd14d1854b208a548bb03"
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
  familyName: 'Họ Nguyễn - Chi Nguyễn Lài',
  place: 'Hoài Nhơn',
  placeOld: 'Hoài Nhơn, Bình Định (cũ)',
  placeNew: 'Phường Hoài Nhơn, tỉnh Gia Lai',
  founder: 'Ngài Nguyễn Lài',
  tagline: 'Uống nước nhớ nguồn',
  intro: '',
  tocUoc: '',
  cauDoiTrai: 'Tổ tiên công đức thiên niên thịnh',
  cauDoiPhai: 'Tử hiếu tôn hiền vạn đại vinh',
  temple: { name: 'Từ đường Họ Nguyễn ( phái Nguyễn Lài)', address: '', lat: null, lng: null },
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
