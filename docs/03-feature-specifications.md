# Đặc Tả Chức Năng Chi Tiết (13 Module & 4 Phân Hệ)

Tài liệu này mô tả chi tiết giao diện, hành vi, cấu trúc dữ liệu và tiêu chí nghiệm thu cho toàn bộ **13 mục Sidebar** chia theo **3 nhóm** (`HỆ THỐNG`, `CÔNG CỤ`, `GIAO DIỆN`) trong **AntiCustom Studio**.

---

## Nhóm 1: GIAO DIỆN (5 Module)

### 1. Chủ đề & Màu sắc (`themes.mjs`) — *Phase 1*
* **7 Bộ chủ đề (Presets) tích hợp sẵn (Mặc định #1: `prism-aurora`):**
  1. `prism-aurora` — *Prism Aurora · Nebula Glass* **(Mặc định)**: Nền không gian tối sâu (`#090B10`), sidebar obsidian (`#0D1119`), quầng sáng cực quang đa sắc dưới đáy (hổ phách ấm + ngọc lam + tím indigo), họa tiết code-dust chìm tinh tế, khung chat kính mờ bo tròn `20px–22px` kèm vòng nhẫn cầu vồng lăng kính (`conic-gradient`) quanh nút tác vụ chính.
  2. `cyber-neon` — *Cyber Neon · Night City* (màu nhấn Cyan/Blue `#38bdf8`, nền tối sâu `#080c14`)
  3. `liquid-glass` — *Liquid Glass · Crystal* (nền mờ trong suốt viền sáng tinh tế)
  4. `tokyo-night` — *Tokyo Neon Grid* (tím/hồng neon `#a855f7` & `#ec4899`)
  5. `minimal-obsidian` — *Minimal Obsidian* (tối giản tương phản cao `#0b0d12`)
  6. `aurora-mesh` — *Aurora Mesh* (chuyển sắc xanh ngọc `#10b981` → `#0ea5e9`)
  7. `organic-biophilic` — *Organic Biophilic · Light* (tông sáng dịu mắt `#f4f7f5`, nhấn xanh lá `#15803d`)
* **3 Chế độ bề mặt (`surfaceMode`):**
  * `liquid-glass`: Nền bán trong suốt + viền highlight + hiệu ứng pre-baked glass.
  * `soft-frost`: Kính mờ dịu nhẹ, giảm độ bão hòa nền phía sau để dễ đọc code.
  * `pure-solid`: Nền đặc 100%, tắt blur để tiết kiệm tối đa GPU/RAM.
* **8 Bộ font chữ (`fontId`):** `auto` (theo theme), `native`, `cyberpunk`, `biophilic`, `editorial-serif`, `geek-mono`, `clean-sans`, `custom` (tên font local đã sanitize chống CSS injection).
* **Tùy chỉnh nâng cao:** Độ mờ nền (`opacity`: `0.15..1.0`), bán kính mờ (`blurPx`: `0..24`), đồng bộ màu thanh tiêu đề Windows (`syncTitlebar`), nút đồng bộ Theme GitHub.

### 2. Ảnh nền & Video (`media_manager.mjs`) — *Phase 1*
* **Phân loại & Lọc nhanh:** Tabs `Tất cả`, `Video động MP4`, `Ảnh 2K`, `Kho GitHub`, `Nền Gốc` + ô tìm kiếm nhanh theo tên/tag.
* **Thao tác trên mỗi thẻ Media:**
  * `Áp dụng` / `Đang dùng`: Đặt làm nền chính ngay lập tức (hot-reload qua SSE & CDP).
  * `+PL`: Thêm/bớt khỏi Playlist xoay vòng tự động theo chu kỳ (`playlistIntervalSec`).
  * `Đ.Nhập`: Đặt làm nền riêng cho Màn hình đăng nhập (ưu tiên đè lên nền mặc định của bố cục Lock Screen, có nút `Gỡ nền riêng`).
  * `Xóa`: Xóa tệp tải lên cục bộ khỏi ổ đĩa (không xóa preset gốc).
* **Upload & Chống trùng lặp:** Hỗ trợ `.mp4`, `.webm`, `.png`, `.jpg`, `.jpeg`, `.webp` (giới hạn kích thước an toàn), tính **MD5 streaming** khi nhận file để chống lưu trùng lặp, phục vụ qua HTTP `Range 206` (`64 KiB` chunk) + `Cache-Control: public, max-age=86400`.
* **Đồng bộ Kho GitHub:** Đọc manifest JSON từ danh sách repo cộng đồng đã cấu hình, lưu cache cục bộ để hiển thị ngay khi Offline (gắn nhãn `Offline` khi chưa tải file media về máy).

### 3. Màn hình đăng nhập & Intro HUD (`lockscreen.js`) — *Phase 2*
* **Boot Intro HUD (Màn hình chào khởi động):**
  * Hiển thị thông tin Studio, lời chào từ hồ sơ `U1–U8`, mã Operator (`ID CONFIRMED`), tiêu đề `YÊU CẦU QUYỀN TRUY CẬP`, nút `CẤP QUYỀN / GRANT ACCESS` (hoặc phím `Enter` / `Space`), và nút `BỎ QUA` ở góc trên bên phải.
* **8 Bố cục Màn hình đăng nhập (`layoutId`):**
  1. `cyberpunk-hud` — Khung vát góc HUD, lưới neon và tia quét công nghệ
  2. `macos-frosted` — Kính mờ trung tâm trong suốt, viền ánh sáng tinh gọn
  3. `split-studio-pro` — Chia 2 cột: trái đồng hồ lớn + trạng thái, phải khung đăng nhập
  4. `terminal-tty` — Giao diện dòng lệnh lập trình viên monospace sắc nét
  5. `minimal-obsidian` — Tối giản siêu sạch, tập trung vào đồng hồ & nút mở khóa
  6. `aurora-mesh` — Nền chuyển sắc cực quang chuyển động mượt
  7. `tokyo-neon-grid` — Lưới phối cảnh neon retro-cyber
  8. `github-theme-sync` — Tự động đồng bộ bảng màu từ theme chính đang chọn
* **Live Preview 60fps & Canvas FX:** Khung xem trước trực tiếp ngay trong Studio (có video + Canvas hạt thật `neon_rain`, `particles`, `aurora`, `matrix`), nút `Xem thử toàn màn hình`, `Test Mở khóa`, `Khóa ngay (Ctrl+Shift+L)`, `Mặc định`.
* **Bảo mật PIN cục bộ:** Hỗ trợ đặt PIN/mật khẩu tùy chọn lưu bằng `crypto.scryptSync` + salt ngẫu nhiên. Tài liệu ghi rõ đây là **lớp khóa thẩm mỹ UI cục bộ**, không thay thế khóa hệ điều hành Windows.

### 4. Giọng đọc & Thông báo (`hooks/stop_notify.mjs`) — *Phase 2*
* **Kích hoạt thông minh qua `Stop` hook:** Khi `terminationReason === "NO_TOOL_CALL"`, `fullyIdle === true`, và `continuationActive === false`, hook kiểm tra qua cửa sổ debounce (`debounceMs`) để tránh báo sớm khi subagent hoặc tác vụ nền chưa xong.
* **Thực thi không chặn (Non-blocking):** Hook gọi `spawn(..., { detached: true, stdio: "ignore" })` tới script PowerShell `System.Speech.Synthesis.SpeechSynthesizer` hoặc phát file `.wav`/`.mp3` tùy chỉnh và trả về `{}` cho Antigravity trong `<150ms`.

### 5. Cá nhân hóa `U1–U8` (`store.mjs`) — *Phase 1*
* **8 khe hồ sơ độc lập (`U1` đến `U8`):** Mỗi hồ sơ lưu `studioTitle` (vd: `AntiCustom Studio`), `greeting` (vd: `Chào mừng chủ nhân về nhà`), `operatorId` (vd: `#0042`), `avatarUrl`, `chatBubbleStyle`, và bộ `themeId` / `wallpaperId` / `lockLayoutId` gắn kèm. Chuyển đổi qua lại 1 chạm.

---

## Nhóm 2: CÔNG CỤ (3 Module)

### 6. Skill • Form • REA (`skills_rea_indexer.mjs`) — *Phase 3*
Khớp trực tiếp với bố cục 4 tab và các điều khiển trong ảnh mẫu:
* **4 Tab chính:**
  1. `Hội thoại (0S-REA)`: Màn hình chính ghép nhanh Prompt theo ngữ cảnh hội thoại hiện tại.
  2. `Skills (1,390+)`: Tự động quét và đánh chỉ mục từ `C:\Users\tranh\.gemini\config\skills\*\SKILL.md` (đọc YAML frontmatter `name`, `description`), hỗ trợ tìm kiếm tức thì và chọn nhiều skill.
  3. `Form (70)`: Kho **70 Form mẫu nhiệm vụ** chia đều 7 nhóm (mỗi nhóm 10 mẫu): *Kiến trúc & Thiết kế*, *Gỡ lỗi & Phân tích sự cố*, *Giao diện & UX*, *Bảo mật & Audit*, *Dịch ngược REA*, *Tối ưu Hiệu năng*, *Kiểm thử & DevOps*.
  4. `REA (274 tools)`: Quét động 274 tệp schema tại `C:\Users\tranh\.gemini\antigravity\mcp\rea\*.json`, nhóm thành **8 Hồ sơ REA chuyên sâu**:
     * `[Mobile] Android APK / DEX / JNI & ADB Runtime`
     * `[Electron / JS] ASAR, Web Bundle & Browser Runtime`
     * `[Native] PE / ELF / Mach-O & Decompilation`
     * `[Firmware / IoT] UEFI, ESP32 & Embedded`
     * `[Managed] .NET, Java, Python, Go, Rust & WASM`
     * `[Network] PCAP, HAR, SAZ & Signal Decoding`
     * `[Data & Containers] SQLite & OCI Image Layout`
     * `[Dynamic] Frida Instrumentation & Process Scenarios`
* **6 Nút Combo Preset nhanh:** `Studio Full REA`, `Code Senior`, `Web UI`, `RE / Binary`, `Bảo mật`, `Tối ưu RAM`.
* **4 Thành phần cấu thành Prompt:** `(1) Skills áp dụng` + `(2) Form mẫu nhiệm vụ` + `(3) Hồ sơ REA / chọn tool lẻ` + `(4) Ràng buộc riêng cho hội thoại này` (textarea).
* **Hành động:** `Live Preview` (xem trước prompt tổng hợp), `Chèn vào ô chat` (CDP), `Sao chép Prompt`, `Lưu cấu hình`, `Xóa sạch`, `Quét dự án` (nhận diện tech stack workspace hiện tại), `Đồng bộ GitHub`.

### 7. Nội dung & Việt hóa (`i18n_catalog.mjs` & `i18n_engine.js`) — *Phase 3*
* **Từ điển chuẩn + Tùy chỉnh:** Cung cấp bộ từ điển Việt hóa giao diện Antigravity (menu, nút bấm, nhãn trạng thái) và cho phép người dùng thêm/sửa cụm từ riêng.
* **Cơ chế an toàn DOM:** Chỉ thay thế các `Text` node nằm trong selector UI hợp lệ, **bỏ qua tuyệt đối** vùng editor code (`monaco`, `textarea`, `input`, `pre`, `code`) và nội dung tin nhắn chat. Lưu bản gốc vào `WeakMap` để khôi phục nguyên trạng ngay khi tắt.

### 8. Plug-ins mở rộng (`conflict_scanner.mjs`) — *Phase 3*
* Quét tất cả thư mục trong `~/.gemini/config/plugins/` (hiện có `25+` plugin).
* Phát hiện xung đột: trùng khóa `name` trong `plugin.json` (Antigravity sẽ âm thầm bỏ qua plugin sau), trùng tên server trong `mcp_config.json`, hoặc `hooks.json` đặt sai vị trí.
* Cho phép chạy kiểm định `agy plugin validate --strict` và hiển thị liên kết mở trang quản trị `[Tên Plugin](customization://<dir>)`.

---

## Nhóm 3: HỆ THỐNG (5 Module) — *Phase 1 & Phase 4*

### 9. Tổng quan & Pool Token 5h Cá nhân (`telemetry.mjs` & `runtime/token_bar.js`) — *Đã bật từ Phase 1*
* **Đọc chỉ đọc `transcript.jsonl` cục bộ** (`~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl`, các trường `source: "MODEL"`, `created_at`, `model`, `input_tokens`, `cache_read_tokens`, `output_tokens`).
* **Thanh Telemetry Gọn (Inline Strip):** Hiển thị chính xác định dạng `5h <pct>% · <speed> tok/s · Cache <pct>% · ◐ <pct>%`:
  * `5h <pct>%`: Phần trăm còn lại của **Pool Token 5h tự đặt** (`limit5hTokens`, mặc định `2,000,000`, trọng số `cacheReadWeight` mặc định `0.1`), kèm tốc độ đốt EMA và thời gian hồi dần.
  * `<speed> tok/s`: Tốc độ giải mã thuần theo trọng số output (lọc bỏ `<50 tok`, `<0.35s`, `>180s`, `>800 tok/s`).
  * `Cache <pct>%`: `cache_read_tokens / (input_tokens + cache_read_tokens)`.
  * `◐ <pct>%`: Vòng SVG radial biểu diễn mức lấp đầy Context Window (`1M` cho Gemini, `200K` cho Claude/mặc định, có thể override).
* **Phanh mềm tùy chọn (`hooks/pre_invocation_budget.mjs`):** Mặc định tắt (`softGateEnabled: false`); khi bật sẽ cảnh báo `/compact` hoặc chặn nhẹ khi Pool 5h về `0%`.
* Hiển thị trạng thái kết nối Sidecar, CDP Runtime, Hooks.

### 10. Hồ sơ & Môi trường *(Thay thế an toàn cho "Tài khoản Google")*
* Hiển thị phiên bản Antigravity (`44.9.1`), đường dẫn cài đặt, thư mục `~/.gemini/config/`, workspace đang mở, trạng thái `NODE_ENV` — **tuyệt đối không đọc cookie, token hay thông tin tài khoản Google**.

### 11. Sức khỏe & Tối ưu
* Đo mức tiêu thụ RAM của tiến trình Sidecar (`process.memoryUsage()`), tổng dung lượng thư mục `media/` và cache, cung cấp công tắc **Chế độ tiết kiệm GPU** (ép `pure-solid` + pause video khi ẩn) và nút dọn cache an toàn.

### 12. Quản trị Máy tính
* Kiểm tra phiên bản sẵn có của `node`, `npm`, `cargo`, `python`, `git`, `agy`; kiểm tra cổng loopback đang sử dụng; cung cấp nút mở nhanh thư mục plugin/data trong File Explorer.

### 13. Bảo mật & Sao lưu
* Xuất/nhập toàn bộ cấu hình (`studio_config.json`, hồ sơ `U1–U8`, từ điển Việt hóa, danh sách playlist) thành 1 gói JSON có SHA-256 checksum; khôi phục mặc định 1 nút; xác nhận ghi atomic không mất dữ liệu.
