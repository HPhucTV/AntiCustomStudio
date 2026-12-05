# Bảo Mật, Kiểm Thử & Vận Hành: AntiCustom Studio

---

## 1. Mô hình Đe dọa & Biện pháp Phòng vệ (Threat Model)

| Bề mặt tấn công / Rủi ro | Biện pháp phòng vệ bắt buộc | Nơi thực thi |
| :--- | :--- | :--- |
| **Trang web lạ gọi API sửa cấu hình local (CSRF / DNS Rebinding)** | Chỉ bind `127.0.0.1`; mọi endpoint ghi (`POST`/`PATCH`/`DELETE`) bắt buộc có `Authorization: Bearer <sessionToken>` sinh ngẫu nhiên mỗi phiên và kiểm tra `Origin`/`Host` thuộc loopback | `sidecars/studio_hub/server.mjs` |
| **Path Traversal khi đọc/xóa Media (`../../Windows/...`)** | Chuẩn hóa bằng `path.basename` + `path.resolve`, xác minh đường dẫn đích nằm strictly bên trong `user_media/` và khớp whitelist MIME | `sidecars/studio_hub/media_manager.mjs` |
| **CSS / Script Injection từ tên Font hoặc Profile** | Sanitize `customFontName` bằng regex chỉ giữ `[a-zA-Z0-9 _-]`, escape HTML khi render danh mục bên ngoài (`SKILL.md`, tên plugin) | `themes.mjs`, `web/app.js` |
| **Hỏng tệp cấu hình khi mất điện / tắt nóng** | Ghi atomic ra tệp tạm `.tmp.<pid>.<rand>` rồi `fs.rename`; tự sao lưu bản hỏng sang `*.corrupt.<ts>.json` và khôi phục mặc định | `sidecars/studio_hub/store.mjs` |
| **Treo vòng lặp Agent do Hook chạy lâu** | `Stop` hook kiểm tra debounce nhanh và gọi PowerShell/Audio với `detached: true, stdio: "ignore"`, trả về JSON `{}` trong `<150ms` | `hooks/stop_notify.mjs` |
| **Vỡ ứng dụng khi Antigravity tự cập nhật** | Tuyệt đối không patch `app.asar` hay `Antigravity.exe`; không ghi tay `~/.gemini/config/config.json` | Quy tắc toàn dự án |
| **Rò rỉ / Xâm phạm xác thực Google** | Không đọc, sao chép hay tương tác với cookie, OAuth token, hoặc dữ liệu đăng nhập Google | Quy tắc toàn dự án |
| **Kỳ vọng sai về PIN Màn hình đăng nhập** | Lưu PIN bằng `crypto.scryptSync` + salt 16 bytes; ghi chú rõ đây là **lớp khóa thẩm mỹ UI cục bộ**, không thay thế bảo mật Windows | `runtime/lockscreen.js` |

---

## 2. Ma trận Kiểm thử Tự động

Toàn bộ kiểm thử chạy bằng **Node.js built-in test runner** (`node --test`), không cần cài Jest hay Vitest:

| Bộ test | Tệp | Phạm vi kiểm chứng |
| :--- | :--- | :--- |
| Manifest & Sidecar | `tests/manifest.test.mjs` | Khóa hợp lệ trong `plugin.json`, `suggestedPrompts <= 3`, `AUX_PANE` trong `sidecar.json` |
| Atomic Store & U1–U8 | `tests/store.test.mjs` | Khởi tạo mặc định, ghi atomic, chuyển đổi `U1–U8`, tự phục hồi JSON hỏng |
| Themes & Fonts | `tests/themes.test.mjs` | Đủ 6 themes / 3 surfaces / 8 fonts, sanitize tên font, không sinh `:has()` |
| Media & Security | `tests/media_manager.test.mjs` | Chặn path traversal, chặn `.exe`, MD5 dedup, cập nhật `+PL` / `Đ.Nhập`, xóa file |
| HTTP API & Range 206 | `tests/server.test.mjs` | Trả `401` khi thiếu Bearer token, `PATCH /api/config`, streaming `206 Partial Content` |
| Dashboard UI | `tests/web_ui.test.mjs` | Kiểm tra cấu trúc 3 nhóm / 13 mục Sidebar trong `index.html` |
| CDP Bridge & Engine | `tests/cdp_bridge.test.mjs` | Lọc đúng URL Antigravity, bỏ qua `localhost:3000/5173`, `visibilitychange` & `teardown()` |
| Integration E2E | `tests/integration.test.mjs` | Luồng khởi động → upload media → đổi profile `U3` → sinh CSS |
| Antigravity Strict Check | CLI `agy plugin validate --strict .` | Xác nhận gói plugin hợp lệ 100% theo schema của Antigravity |

---

## 3. Quy trình Vận hành trên Windows

### 3.1 Cài đặt & Bật Plugin (Chế độ Chuẩn — Aux Pane)
1. Kiểm định và cài đặt từ thư mục dự án:
   ```powershell
   agy plugin validate --strict "c:\Users\tranh\Documents\Duy\Anti Custom"
   agy plugin install "c:\Users\tranh\Documents\Duy\Anti Custom"
   ```
2. Mở Antigravity → vào mục **Customizations** để bật `AntiCustom Studio`, hoặc nhấp liên kết trong chat: `[AntiCustom Studio](sidecar://anti-custom-studio/studio_hub/)`.

### 3.2 Chế độ Toàn diện (Tùy chọn bật CDP)
* Để `runtime/engine.js`, Lock Screen toàn màn hình và nút `Chèn vào ô chat` hoạt động trên cửa sổ chính, người dùng có thể tạo một **Shortcut riêng** (không sửa binary gốc) với tham số:
  ```text
  "C:\Users\tranh\AppData\Local\Programs\Antigravity\Antigravity.exe" --remote-debugging-port=9222
  ```
* Nếu không bật tham số này, Studio vẫn chạy ổn định 100% ở chế độ Aux Pane.

### 3.3 Gỡ cài đặt Sạch (Zero Residue)
1. Tắt hoặc gỡ `AntiCustom Studio` trong trang **Customizations** của Antigravity (hoặc dùng `agy plugin`).
2. Nếu đã bật CDP ở phiên đang chạy, đóng cửa sổ hoặc gọi `teardown()` để xóa sạch style/video node; thư mục gốc Antigravity hoàn toàn nguyên vẹn.
