# AGENT.md — Sổ Tay Vận Hành Dự Án AntiCustom Studio

Tài liệu này là **hướng dẫn bắt buộc** cho mọi AI Agent làm việc trong workspace `Anti Custom`. Hãy đọc tệp này và [session_log.md](./session_log.md) trước khi sửa mã nguồn hoặc lập kế hoạch.

---

## 1. Sứ mệnh & Ngăn xếp Kỹ thuật (Tech Stack)

* **Tên plugin:** `anti-custom-studio` (**AntiCustom Studio**)
* **Kiến trúc:** Native Antigravity Plugin + Node.js v24 Zero-Dependency ESM Sidecar (`sidecars/studio_hub/`) + Optional CDP Runtime Styler (`runtime/`).
* **Môi trường chuẩn trên máy:** Windows 11, PowerShell 5.1, `Node.js v24.22.3`, `agy CLI 1.5.2`, Antigravity `44.9.1`.
* **Zero External Dependencies:** Không dùng `npm install` hay thư viện ngoài cho core runtime; chỉ sử dụng module chuẩn Node.js (`node:http`, `node:fs/promises`, `node:crypto`, `node:path`, `node:test`, `node:assert/strict`).

---

## 2. Những Lằn Ranh Đỏ Bất Biến (Hard Invariants)

1. **KHÔNG BAO GIỜ chỉnh sửa `app.asar` hay `Antigravity.exe`:** Mọi tùy biến chỉ đi qua hệ thống Plugin/Sidecar/Hooks chính thức hoặc Optional CDP khi người dùng chủ động bật `--remote-debugging-port`.
2. **KHÔNG BAO GIỜ ghi tay vào `~/.gemini/config/config.json`:** Tệp này do Language Server quản lý ở mode `0600`. Dùng liên kết `customization://<dir>` hoặc lệnh `agy plugin`.
3. **KHÔNG BAO GIỜ đụng chạm dữ liệu xác thực Google:** Không đọc, giải mã, hoặc can thiệp cookie, OAuth token, hay giới hạn quota của Google.
4. **TUÂN THỦ HỢP ĐỒNG ANTIGRAVITY PLUGIN:**
   * `plugin.json`: Chỉ dùng các khóa top-level hợp lệ (`name`, `displayName`, `version`, `description`, `logo`, `suggestedPrompts` [tối đa 3], `author`, `homepage`, `repository`, `disabled`).
   * `hooks.json`: Bắt buộc đặt trực tiếp ở thư mục gốc plugin (không đặt trong thư mục con). Hook chạy đồng bộ nên các tác vụ âm thanh/TTS phải `spawn(..., { detached: true, stdio: "ignore" })` để trả về `<150ms`.
   * `mcp_config.json`: Khóa server phải đặt theo namespace `anti-custom-studio`.
   * Link Aux Pane dùng `sidecar://anti-custom-studio/studio_hub/`; link quản trị plugin dùng `customization://<install-dir>` (tuyệt đối không dùng `plugin://`).
5. **BẢO MẬT LOOPBACK & MEDIA:**
   * HTTP server chỉ bind `127.0.0.1`, mọi request ghi (`POST`/`PATCH`/`DELETE`) bắt buộc xác thực `Authorization: Bearer <sessionToken>` và kiểm tra `Origin`.
   * Mọi đường dẫn media phải qua `resolveSafePath` chống Path Traversal và whitelist MIME.
6. **CHUẨN HIỆU NĂNG 60FPS:**
   * **0 selector `:has()` toàn cục** trong runtime CSS.
   * Tự động `video.pause()` khi `document.hidden === true`.
   * Mọi thao tác tiêm DOM/CSS phải gắn attribute định danh (`data-anticustom-studio`) và dọn sạch 100% khi gọi `teardown()`.

---

## 3. Quy trình Làm việc Bắt buộc cho Agent

1. **Đầu phiên:** Đọc `session_log.md` để nắm Phase hiện tại, các quyết định ADR và task kế tiếp.
2. **Triển khai theo TDD:** Với mọi task trong [Kế hoạch Phase 1](./docs/superpowers/plans/2026-12-05-phase1-core-theme-media.md), luôn viết test `node:test` thất bại trước → viết code tối thiểu cho pass → chạy lại `node --test`.
3. **Kiểm định trước khi bàn giao:**
   ```powershell
   node --test tests/*.test.mjs
   agy plugin validate --strict .
   ```
4. **Cuối phiên:** Cập nhật `session_log.md` với danh sách tệp đã tạo/sửa, kết quả chạy test thực tế, và bước tiếp theo.

---

## 4. Lưu ý PowerShell 5.1 trên Windows

* Shell mặc định là Windows PowerShell 5.1: **không dùng `&&` hay `||`** để nối lệnh (dùng `;` và kiểm tra `$LASTEXITCODE` hoặc `$?`).
* Dùng đường dẫn tuyệt đối hoặc `$PSScriptRoot` trong script `.ps1`.
