# Đặc Tả Thiết Kế Tổng Thể: AntiCustom Studio

**Ngày:** 2026-12-05  
**Trạng thái:** Đã duyệt thiết kế (Chờ rà soát tài liệu trước khi thực thi Phase 1)  
**Mã Plugin:** `anti-custom-studio`  
**Tên hiển thị mặc định:** `AntiCustom Studio` (tùy biến qua hồ sơ `U1–U8`)  
**Phiên bản Antigravity mục tiêu:** `2.0+` (đã khảo sát tĩnh trên `v44.9.1`)

---

## 1. Tóm tắt điều hành & Mục tiêu sản phẩm

**AntiCustom Studio** là bộ plugin tùy biến giao diện và trợ lý năng suất toàn diện cho **Google Antigravity 2.0** trên Windows, xây dựng theo kiến trúc **không xâm lấn (non-invasive)** và **không phụ thuộc thư viện bên ngoài (zero external dependencies)**.

Mục tiêu cốt lõi dựa trên 4 màn hình tham chiếu và các quyết định đã thống nhất:
1. **Giao diện & Thị giác 60fps:** Hệ thống chủ đề (Liquid Glass / Soft Frost / Pure Solid), 8 bộ font chữ, đồng bộ màu thanh tiêu đề Windows, kho ảnh nền 2K & video MP4 động phát qua HTTP Media Server nội bộ (`Range 206`), màn hình chào Intro HUD (`GRANT ACCESS` / `BỎ QUA`), và 8 bố cục Màn hình đăng nhập cục bộ (`Ctrl+Shift+L`).
2. **Xưởng Prompt Skill • Form • REA:** Quét động kho kỹ năng cục bộ (`1,390+` skills tại `~/.gemini/config/skills/`), tích hợp `70` Form mẫu nhiệm vụ, `274` công cụ REA chia theo hồ sơ chuyên ngành, ghép ràng buộc riêng với Live Preview, hỗ trợ **Chèn trực tiếp vào ô chat** (khi bật CDP) hoặc **Sao chép Prompt / `PreInvocation` Hook**.
3. **Việt hóa & Quản trị Plugin:** Từ điển Việt hóa giao diện có kiểm soát phạm vi (tắt là sạch 100% không dư thừa DOM) và trình quét xung đột plugin (`name`, `mcp_config.json`, `agy plugin validate --strict`).
4. **Âm thanh thông báo & Telemetry hệ thống:** Giọng đọc TTS / âm thanh báo hoàn thành tác vụ qua `Stop` hook (kèm bộ lọc chống báo sớm khi subagent/background task còn chạy), giám sát Token/USD/tốc độ giải mã (`tok/s`) & TTFT, kiểm tra sức khỏe RAM/GPU, chẩn đoán môi trường chỉ đọc, và sao lưu/khôi phục cấu hình atomic.

---

## 2. Ranh giới an toàn & Những việc KHÔNG làm (Non-Goals)

Dự án tuân thủ tuyệt đối các lằn ranh đỏ sau:
* **KHÔNG chỉnh sửa `app.asar` hay `Antigravity.exe`:** Mọi tùy biến chạy qua hệ thống plugin chính thức của Antigravity và lớp phủ runtime tùy chọn (CDP) để không bao giờ bị mất mod hoặc hỏng ứng dụng khi Antigravity tự cập nhật.
* **KHÔNG ghi tay vào `~/.gemini/config/config.json`:** Tệp `config.json` thuộc quyền quản lý độc quyền của Language Server ở chế độ `0600` (chứa `userSettings` và quyền cấp phép). Mọi thao tác bật/tắt plugin đều dùng liên kết `customization://<dir>` hoặc `agy plugin`.
* **KHÔNG đụng chạm xác thực Google:** Tuyệt đối không đọc, giải mã, sao chép hay can thiệp cookie, OAuth token, hoặc giới hạn quota của tài khoản Google. Mục *"Tài khoản Google"* trong ảnh mẫu được thay thế an toàn bằng **"Hồ sơ & Môi trường"** (chỉ hiển thị thông tin workspace, phiên bản Antigravity và trạng thái cấu hình cục bộ).
* **KHÔNG mở cổng ra mạng ngoài:** Toàn bộ HTTP API, SSE và Media Server chỉ bind `127.0.0.1`, yêu cầu Bearer session token ngẫu nhiên theo phiên và kiểm tra `Origin`/`Host`.

---

## 3. Kiến trúc được chọn & So sánh các phương án

| Tiêu chí | Phương án 1 *(Đã chọn)*: Native Plugin + Node.js v24 Zero-Dep Sidecar + Optional CDP | Phương án 2: Dual-Layer Rust Daemon + Plugin Shell | Phương án 3: Pure Official Plugin (Chỉ Aux Pane) |
| :--- | :--- | :--- | :--- |
| **Độ phủ tính năng (4 ảnh mẫu)** | **100%** | **100%** | **~45%** (thiếu nền video toàn cửa sổ, Lock Screen, Việt hóa DOM, chèn ô chat) |
| **Tốc độ phát triển & bảo trì** | Rất nhanh: chạy thẳng trên `Node.js v24.22.3`, có sẵn `node:test`, `node:http`, `node:crypto` | Trung bình: cần biên dịch Cargo cho mọi thay đổi backend | Nhanh nhất nhưng không đạt trải nghiệm thị giác |
| **Tính độc lập** | Zero `npm` dependencies, không cần build step cho backend/UI | Cần Rust toolchain để build | Zero dependencies |
| **Graceful Degradation** | Không có cờ CDP vẫn chạy full Aux Pane Studio, Media Preview, Prompt Builder, TTS Hooks, Telemetry | Tương tự | Luôn chạy trong Aux Pane |

### Nguyên tắc Graceful Degradation (Thoái hóa êm)
1. **Chế độ Chuẩn (Mặc định — Không cần cờ CDP):** Plugin nạp `sidecars/studio_hub`, mở giao diện quản trị đầy đủ ngay trong khung phụ (**Aux Pane**) qua link `sidecar://anti-custom-studio/studio_hub/`. Người dùng vẫn dùng được toàn bộ: chọn theme/font, quản lý & xem trước kho Ảnh/Video MP4, tạo Prompt từ `Skill • Form • REA` + Sao chép / tự động gắn ràng buộc qua `PreInvocation` hook, giọng đọc TTS khi xong tác vụ (`Stop` hook), quét xung đột plugin, telemetry và sao lưu.
2. **Chế độ Toàn diện (Tùy chọn — Bật `--remote-debugging-port`):** Khi `cdp_bridge.mjs` phát hiện cổng CDP hợp lệ của Antigravity, nó tự động gắn `runtime/engine.js`, `lockscreen.js`, `i18n_engine.js`, `chat_injector.js` vào đúng trang giao diện Antigravity (bỏ qua hoàn toàn các dev server cục bộ như `http://127.0.0.1:*`), kích hoạt nền video toàn IDE, kính mờ pre-baked 60fps, Intro HUD, Lock Screen toàn màn hình, Việt hóa DOM và nút **Chèn vào ô chat** trực tiếp.

---

## 4. Phân rã 4 Phân hệ & 13 Mục Sidebar theo 4 Phase

| Phase | Phân hệ | Mục Sidebar | Trách nhiệm chính |
| :--- | :--- | :--- | :--- |
| **Phase 1 (MVP)** | **Cốt lõi & GIAO DIỆN** | `Chủ đề & Màu sắc` | **Mặc định #1: `prism-aurora` (*Prism Aurora · Nebula Glass*)** + 6 preset khác (7 tổng), 3 surface modes, 8 bộ font, đồng bộ titlebar |
| **Phase 1 (MVP)** | **HỆ THỐNG (Telemetry)** | `Tổng quan & Token` | Đếm Token cục bộ (`transcript.jsonl`), **Pool Token 5h cá nhân**, `tok/s`, `Cache %`, `Context Fill ◐ %`, Phanh mềm `PreInvocation` |
| **Phase 1 (MVP)** | **GIAO DIỆN** | `Ảnh nền & Video` | Media Server `Range 206`, tách Ảnh tĩnh / Video MP4, MD5 dedup, gán `Áp dụng` / `+PL` / `Đ.Nhập` |
| **Phase 1 (MVP)** | **GIAO DIỆN** | `Cá nhân hóa (U1–U8)` | 8 hồ sơ tùy biến tên Studio, lời chào, mã Operator, avatar, liên kết preset |
| **Phase 2** | **GIAO DIỆN (FX & Audio)** | `Màn hình đăng nhập` | Boot Intro HUD + 8 bố cục Lock Screen + Canvas FX 60fps + `Ctrl+Shift+L` + PIN cục bộ |
| **Phase 2** | **GIAO DIỆN (FX & Audio)** | `Giọng đọc & Thông báo` | `Stop` hook thông minh có debounce chống báo sớm + phát giọng đọc/âm thanh bất đồng bộ |
| **Phase 3** | **CÔNG CỤ** | `Skill • Form • REA` | 4 tab (`Hội thoại 0S-REA`, `Skills` 1,390+, `Form` 70, `REA` 274), Live Preview, Chèn ô chat / Copy |
| **Phase 3** | **CÔNG CỤ** | `Nội dung & Việt hóa` | Từ điển Việt hóa giao diện Antigravity + từ điển tùy chỉnh, bật/tắt sạch DOM |
| **Phase 3** | **CÔNG CỤ** | `Plug-ins mở rộng` | Quét `~/.gemini/config/plugins/`, phát hiện trùng tên/MCP, chạy `agy plugin validate --strict` |
| **Phase 4** | **HỆ THỐNG** | `Tổng quan` | Trạng thái Sidecar/CDP/Hooks, thống kê Token/USD, Decode `tok/s` & TTFT |
| **Phase 4** | **HỆ THỐNG** | `Hồ sơ & Môi trường` | Thông tin phiên bản Antigravity, đường dẫn workspace/config cục bộ (không đụng auth) |
| **Phase 4** | **HỆ THỐNG** | `Sức khỏe & Tối ưu` | Theo dõi RAM/Heap, dung lượng cache media, bật/tắt chế độ tiết kiệm GPU |
| **Phase 4** | **HỆ THỐNG** | `Quản trị Máy tính` | Kiểm tra nhanh runtime (`node`, `cargo`, `python`, `git`, `agy`), cổng loopback, mở thư mục nhanh |
| **Phase 4** | **HỆ THỐNG** | `Bảo mật & Sao lưu` | Tạo snapshot cấu hình atomic, xuất/nhập gói JSON, khôi phục mặc định 1 nút |

---

## 5. Ranh giới cô lập giữa các thành phần (Component Isolation)

Mỗi module trong `sidecars/studio_hub/` được thiết kế đơn nhiệm với hợp đồng rõ ràng:

1. **`store.mjs`**
   * *Làm gì:* Đọc/ghi cấu hình chính và 8 hồ sơ `U1–U8` theo cơ chế atomic (ghi file tạm rồi `fs.rename`), kiểm tra schema và di trú phiên bản.
   * *Cách dùng:* `store.getConfig()`, `store.patchConfig(partial)`, `store.switchProfile("U1")`, `store.resetDefaults()`.
   * *Phụ thuộc:* Chỉ dùng `node:fs/promises`, `node:path`.
2. **`themes.mjs`**
   * *Làm gì:* Cung cấp danh mục 6 preset màu, 3 surface styles, 8 font packs và sinh chuỗi CSS variables hợp lệ.
   * *Cách dùng:* `themes.listThemes()`, `themes.resolveThemeTokens(config)`.
   * *Phụ thuộc:* Dữ liệu thuần (không I/O).
3. **`media_manager.mjs`**
   * *Làm gì:* Quản lý tệp ảnh/video cục bộ trong `PLUGIN_DATA/media/`, chống path traversal, kiểm tra MIME, tính MD5 streaming chống trùng lặp khi tải lên, quản lý danh sách playlist (`+PL`) và ảnh khóa (`Đ.Nhập`).
   * *Cách dùng:* `media.listMedia()`, `media.saveUpload(filename, buffer)`, `media.resolveSafePath(scope, filename)`, `media.deleteMedia(id)`.
   * *Phụ thuộc:* `node:fs/promises`, `node:path`, `node:crypto`.
4. **`server.mjs`**
   * *Làm gì:* Khởi chạy HTTP/1.1 loopback server trên `127.0.0.1`, phục vụ Dashboard SPA, REST API (bảo vệ bởi Bearer token + Origin check), SSE `/api/events`, và streaming video `Range 206` theo chunk `64 KiB`.
   * *Cách dùng:* `createStudioServer({ store, media, themes, ... })`.
   * *Phụ thuộc:* `node:http`, `node:fs`, `store.mjs`, `media_manager.mjs`, `themes.mjs`.
5. **`cdp_bridge.mjs`** *(Optional)*
   * *Làm gì:* Quét cổng CDP (`DevToolsActivePort` hoặc `AGY_CDP_PORT`), lọc chỉ các tab giao diện Antigravity hợp lệ, nạp `runtime/engine.js` và đẩy cập nhật delta qua binding/evaluate khi cấu hình đổi.
   * *Cách dùng:* `cdp.attachIfAvailable()`, `cdp.pushDelta(config)`.
   * *Phụ thuộc:* `node:net`, `node:fs/promises`, WebSocket client chuẩn Node 24.

---

## 6. Chiến lược Kiểm thử & Xử lý lỗi

* **Xử lý lỗi:**
  * Lỗi đọc JSON cấu hình hỏng → tự động sao lưu bản lỗi sang `*.corrupt.<timestamp>.json` và khôi phục về mặc định an toàn, không crash sidecar.
  * Lỗi CDP không khả dụng → ghi nhận trạng thái `cdpConnected: false` để UI hiển thị nhãn *"Chế độ Aux Pane (Chưa bật CDP)"*, mọi chức năng trong Sidecar tiếp tục chạy bình thường.
  * Lỗi đồng bộ GitHub (mất mạng hoặc rate-limit 403/429) → fallback về cache danh mục cục bộ kèm thông báo rõ thời gian thử lại.
* **Kiểm thử tự động:**
  * Toàn bộ logic lõi viết theo quy trình TDD bằng `node --test` (không cần framework ngoài): test atomic write/corrupt recovery, test path traversal & MIME guard, test HTTP `Range 206` & auth 401/403, test target-URL filter của CDP, test composer & i18n dictionary.
  * Kiểm định gói plugin bằng `agy plugin validate --strict`.

---

## 7. Tự rà soát đặc tả (Spec Self-Review)

| Tiêu chí kiểm tra | Kết quả | Ghi chú |
| :--- | :---: | :--- |
| Không còn placeholder / mục bỏ ngỏ | Đạt | Mọi module, ranh giới, phase đều định nghĩa tường minh |
| Tính nhất quán nội bộ | Đạt | Tên plugin `anti-custom-studio`, sidecar `studio_hub`, kiến trúc Phương án 1 thống nhất xuyên suốt |
| Phân rã phạm vi hợp lý | Đạt | Chia 4 Phase độc lập; Phase 1 có kế hoạch TDD chi tiết riêng |
| Tuân thủ ranh giới an toàn Antigravity | Đạt | Không patch `app.asar`, không sửa `config.json`, không đọc auth Google |
