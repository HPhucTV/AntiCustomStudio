# Kế Hoạch Triển Khai Tổng Thể 4 Phase: AntiCustom Studio

Tài liệu này là lộ trình kỹ thuật xuyên suốt **4 Phase** để xây dựng hoàn chỉnh **AntiCustom Studio**. Trong đó, **Phase 1 (MVP)** đã có bản kế hoạch thực thi TDD chi tiết từng dòng lệnh tại [Kế hoạch TDD Phase 1](./superpowers/plans/2026-12-05-phase1-core-theme-media.md).

---

## 1. Biểu đồ Phụ thuộc giữa các Phase

```mermaid
flowchart LR
    P1["Phase 1 (MVP): Core Plugin + Studio UI + Theme + Media Server + CDP"] --> P2["Phase 2: Intro HUD + 8 Lock Screens + TTS Stop Hook"]
    P1 --> P3["Phase 3: Skill-Form-REA + Việt hóa + Plugin Conflict"]
    P2 --> P4["Phase 4: Telemetry + Sức khỏe + Chẩn đoán + Sao lưu"]
    P3 --> P4
```

---

## 2. Phase 1 (MVP) — Core Plugin, Prism Aurora UI, Kho Media MP4 & Pool Token 5h (ĐÃ HOÀN THÀNH)

* **Trạng thái:** **ĐÃ HOÀN THÀNH** (`18/18` tests pass, `agy plugin validate --strict .` đạt)
* **Tài liệu kế hoạch chi tiết:** [2026-12-05-phase1-core-theme-media.md](./superpowers/plans/2026-12-05-phase1-core-theme-media.md)
* **Phạm vi đã triển khai:** Manifest plugin chuẩn, Sidecar `studio_hub` (Aux Pane, `ANTIGRAVITY_SIDECAR_WEB_PORT`, relative `./` URLs), lưu trữ atomic & hồ sơ `U1–U8`, **7 themes với `prism-aurora` (*Prism Aurora · Nebula Glass*) làm mặc định** / 3 surface modes / 8 fonts, **Token Telemetry (`5h %`, `tok/s`, `Cache %`, `Context ◐ %`) + `PreInvocation` Soft Budget Hook**, Media Manager (MD5 dedup + `Range 206` streaming), Dashboard UI và Optional CDP Runtime Styler (`engine.js` + `token_bar.js`).
* **Tiêu chí hoàn thành (DoD):**
  * `node --test tests/*.test.mjs` đạt 100% pass (`18/18`).
  * `agy plugin validate --strict .` trả về exit code `0`.
  * Mở được Studio trong Aux Pane của Antigravity và chuyển theme/media tức thì qua SSE.

---

## 3. Phase 2 — Intro HUD, 8 Lock Screens 60fps & Giọng đọc Hooks (ĐÃ HOÀN THÀNH)

* **Trạng thái:** **ĐÃ HOÀN THÀNH** (`pin_auth.mjs`, `lock_catalog.mjs`, `audio_notifier.mjs`, `hooks/stop_notify.mjs`, `runtime/lockscreen.js`, Studio UI)

* **Mục tiêu:** Hoàn thiện lớp trải nghiệm thị giác mở khóa và thông báo âm thanh thông minh.
* **Các mốc công việc & Tệp mục tiêu:**
  1. **`runtime/lockscreen.js`:**
     * Boot Intro HUD (`CẤP QUYỀN / GRANT ACCESS`, `BỎ QUA`, `Enter/Space`, đồng hồ & mã Operator từ `U1–U8`).
     * 8 bố cục Lock Screen (`cyberpunk-hud`, `macos-frosted`, `split-studio-pro`, `terminal-tty`, `minimal-obsidian`, `aurora-mesh`, `tokyo-neon-grid`, `github-theme-sync`).
     * Canvas FX 60fps (`neon_rain`, `particles`, `aurora`, `matrix`), tự pause khi ẩn cửa sổ.
     * Phím tắt `Ctrl+Shift+L` và PIN cục bộ băm bằng `crypto.scryptSync`.
  2. **`sidecars/studio_hub/web/` (Tab Màn hình đăng nhập & Giọng đọc):**
     * Khung Live Preview 60fps thu nhỏ ngay trong Studio + nút `Xem thử toàn màn hình`, `Test Mở khóa`, `Khóa ngay`.
  3. **`hooks.json` + `hooks/stop_notify.mjs`:**
     * Cài đặt `Stop` hook tại plugin root.
     * Bộ lọc chống báo sớm (`fullyIdle === true`, `continuationActive === false`, debounce theo cấu hình).
     * Gọi PowerShell `System.Speech` / phát file âm thanh ở chế độ `detached: true` để trả về cho Antigravity trong `<150ms`.
* **Tiêu chí hoàn thành (DoD):**
  * Test đơn vị cho scrypt PIN verify, debounce anti-premature gate, và 8 layout render không lỗi.
  * `Stop` hook đo thời gian phản hồi thực tế `<150ms` không làm treo vòng lặp agent.

---

## 4. Phase 3 — Skill • Form • REA Studio, Việt hóa & Quản trị Plugin (ĐÃ HOÀN THÀNH)

* **Trạng thái:** **ĐÃ HOÀN THÀNH** (`forms_catalog.mjs`, `skills_rea_indexer.mjs`, `i18n_catalog.mjs`, `conflict_scanner.mjs`, `runtime/i18n_engine.js`, `runtime/chat_injector.js`, `mcp/studio_mcp.mjs`, `mcp_config.json`, Studio UI)

* **Mục tiêu:** Biến Studio thành trung tâm điều phối năng suất AI cho `1,390+` skills, `70` forms và `274` công cụ REA.
* **Các mốc công việc & Tệp mục tiêu:**
  1. **`sidecars/studio_hub/skills_rea_indexer.mjs` & `data/forms_70.json`:**
     * Quét động `C:\Users\tranh\.gemini\config\skills\*\SKILL.md` (chỉ đọc frontmatter `name`, `description` để giữ RAM thấp).
     * Quét động `C:\Users\tranh\.gemini\antigravity\mcp\rea\*.json` và phân nhóm theo 8 hồ sơ REA.
     * Đóng gói 70 Form mẫu nhiệm vụ (7 nhóm x 10 mẫu) + 6 nút preset nhanh (`Studio Full REA`, `Code Senior`, `Web UI`, `RE / Binary`, `Bảo mật`, `Tối ưu RAM`).
     * Tích hợp `POST /api/prompt/compose` (Live Preview), `Quét dự án` (nhận diện `package.json`, `Cargo.toml`, `pyproject.toml`), `Chèn vào ô chat` (`runtime/chat_injector.js`) và `hooks/pre_invocation.mjs`.
  2. **`sidecars/studio_hub/i18n_catalog.mjs` & `runtime/i18n_engine.js`:**
     * Bộ từ điển Việt hóa giao diện + từ điển tùy chỉnh.
     * `MutationObserver` có phạm vi hẹp, bỏ qua vùng code/terminal/chat, lưu text gốc trong `WeakMap` để tắt sạch 100%.
  3. **`sidecars/studio_hub/conflict_scanner.mjs`:**
     * Quét `~/.gemini/config/plugins/`, báo cáo trùng `name` / MCP server key, chạy `agy plugin validate --strict`.
  4. **`mcp_config.json` & `mcp/studio_mcp.mjs`:**
     * Expose tool MCP namespaced `anti-custom-studio` để agent có thể tra cứu form/preset trực tiếp.
* **Tiêu chí hoàn thành (DoD):**
  * Quét xong `1,390+` skills và `274` REA tools trong `<500ms` với tìm kiếm tức thì.
  * Tắt Việt hóa khôi phục 100% DOM gốc; kiểm tra xung đột plugin phát hiện chính xác các case test giả lập trùng `name`.

---

## 5. Phase 4 — Telemetry, Sức khỏe, Chẩn đoán & Sao lưu Hệ thống (ĐÃ HOÀN THÀNH)

* **Trạng thái:** **ĐÃ HOÀN THÀNH** (`system_diag.mjs`, `backup_manager.mjs`, 4 tab nhóm `HỆ THỐNG` trên Studio UI)

* **Mục tiêu:** Hoàn thiện nhóm **HỆ THỐNG** an toàn, minh bạch và ổn định dài hạn.
* **Các mốc công việc & Tệp mục tiêu:**
  1. **`sidecars/studio_hub/telemetry.mjs`:**
     * Đọc chỉ đọc transcript/log cục bộ để tính Token, chi phí USD ước tính, TTFT và tốc độ giải mã thuần (`Decode tok/s`, lọc burst `<50 tok`, `<0.35s`, `>800 tok/s`).
  2. **Tab `Hồ sơ & Môi trường`:**
     * Hiển thị phiên bản Antigravity, thư mục config/workspace, trạng thái runtime — **tuyệt đối không đụng cookie/token Google**.
  3. **Tab `Sức khỏe & Tối ưu` & `Quản trị Máy tính`:**
     * Đo RAM/Heap của Sidecar, kích thước media cache, công tắc GPU-saver, dò read-only `node/cargo/python/git/agy`.
  4. **Tab `Bảo mật & Sao lưu`:**
     * Xuất/nhập gói JSON cấu hình đầy đủ kèm SHA-256 checksum và khôi phục mặc định 1 nút.
* **Tiêu chí hoàn thành (DoD):**
  * Xuất và nhập lại snapshot cấu hình bảo toàn 100% hồ sơ `U1–U8` và từ điển tùy chỉnh.
  * Toàn bộ test suite (`tests/*.test.mjs`) + `agy plugin validate --strict` đạt 100% pass.
