<div align="center">

<img src="assets/logo.svg" alt="AntiCustom Studio Logo" width="84" />

# AntiCustom Studio

**Bộ công cụ tùy biến giao diện, đo Token 5h cục bộ & tăng tốc quy trình cho Google Antigravity 2.0**

![Antigravity 2.0](https://img.shields.io/badge/Antigravity-2.0%20(v44.9.1)-3B82F6?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-24%20Zero--Dep-10B981?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-43%2F43%20Passing-22C55E?style=flat-square)
![Safety](https://img.shields.io/badge/app.asar-Zero%20Patch-8B5CF6?style=flat-square)
![Platform](https://img.shields.io/badge/Windows-10%2F11-0EA5E9?style=flat-square)

</div>

---

**AntiCustom Studio** là một Native Plugin + Sidecar không xâm lấn (*Zero `app.asar` Patching*, *Zero External Dependencies*) dành cho **Google Antigravity**, mang lại giao diện kính mờ **Prism Aurora · Nebula Glass**, thanh đo **Token Pool 5h & tốc độ Decode** theo thời gian thực ngay trong khung nhập chat, màn hình khóa 60fps, kho hình nền MP4/2K, ghép Prompt **Skill • Form • REA**, Việt hóa giao diện thông minh và sao lưu nguyên tử SHA-256.

---

## Giao diện thực tế

### Prism Aurora · Nebula Glass & Thanh Token nội tuyến
> Nền tối obsidian kết hợp quầng sáng **Nebula Aurora**, hạt code-dust siêu nhẹ, khung nhập chat kính mờ bo tròn và thanh **Token Telemetry** (`5h % · tok/s · Cache % · ◐ %`) gắn trực tiếp trên thanh công cụ chat.

![Prism Aurora Composer & Token Strip](assets/screenshots/prism-aurora-composer.png)

### Bảng điều khiển AntiCustom Studio (13 phân hệ)
> Hỗ trợ cả **Khung phụ (Aux Pane)** responsive lẫn **Studio Modal toàn màn hình** khi bấm trực tiếp vào thanh Token.

![AntiCustom Studio Dashboard](assets/screenshots/studio-dashboard.png)

---

## Tính năng nổi bật (13 phân hệ)

### Giao diện
| Phân hệ | Mô tả |
| :--- | :--- |
| **Chủ đề & Màu sắc** | 7 bộ theme (*Prism Aurora · Nebula Glass*, *Cyber Neon*, *Liquid Glass*, *Tokyo Neon Grid*, *Minimal Obsidian*, *Aurora Mesh*, *Organic Biophilic*), 3 chế độ bề mặt (*Liquid Glass*, *Soft Frost*, *Pure Solid*) và 8 gói font chữ. |
| **Ảnh nền & Video** | HTTP Media Server nội bộ hỗ trợ `Range 206` cho video MP4/WebM và ảnh PNG/JPG/WebP, chống trùng lặp MD5, tự tạm dừng video khi ẩn cửa sổ (`document.hidden`). |
| **Màn hình đăng nhập** | 8 bố cục (*MacOS Frosted*, *Cyberpunk HUD*, *Split Studio Pro*, *Terminal TTY*, v.v.), hiệu ứng hạt Canvas 60fps, **Boot Intro HUD** (`CẤP QUYỀN · GRANT ACCESS`), khóa nhanh `Ctrl+Shift+L` và mã PIN `scrypt`. |
| **Giọng đọc & Thông báo** | Hook `Stop` thông báo bằng giọng đọc Windows (`System.Speech`) hoặc System Beep khi Agent hoàn tất thực sự (có debounce chống báo sớm subagent). |
| **Cá nhân hóa (U1–U8)** | Lưu 8 hồ sơ riêng biệt: tên Studio, lời chào và mã Operator. |

### Công cụ
| Phân hệ | Mô tả |
| :--- | :--- |
| **Skill • Form • REA** | Tự lập chỉ mục kho Skills cục bộ, 70 mẫu Form (7 nhóm + 6 preset) và các công cụ REA; hỗ trợ xem trước Prompt và chèn thẳng vào ô chat Antigravity. |
| **Nội dung & Việt hóa** | Từ điển Việt hóa giao diện UI + từ điển tùy chỉnh; tự động bỏ qua `code`, `pre` và Monaco Editor để không ảnh hưởng code. |
| **Plug-ins mở rộng** | Quét toàn bộ plugin đã cài trong `~/.gemini/config/plugins/`, phát hiện trùng tên, trùng MCP server hoặc cấu hình hook sai vị trí. |

### Hệ thống
| Phân hệ | Mô tả |
| :--- | :--- |
| **Tổng quan & Token 5h** | Đọc chỉ đọc từ `transcript.jsonl` cục bộ để tính Pool Token 5h tự đặt, tốc độ Decode thuần (`tok/s`), tỉ lệ Cache Hit và mức chiếm dụng Context Window; hỗ trợ phanh mềm qua `PreInvocation` Hook. |
| **Hồ sơ & Môi trường** | Hiển thị thông tin runtime cục bộ (phiên bản Antigravity, Node.js, cổng loopback, đường dẫn dữ liệu). Tuyệt đối **không** đọc cookie hay token đăng nhập Google. |
| **Sức khỏe & Tối ưu** | Theo dõi RAM tiến trình Sidecar, dung lượng kho media, bật **GPU Saver Mode** (`Pure Solid` + giảm mật độ hạt) và dọn tệp tạm `.tmp` an toàn. |
| **Quản trị Máy tính** | Kiểm tra công cụ trên máy (`node`, `git`, `python`, `cargo`, `rg`, `agy`) và mở nhanh các thư mục dữ liệu trên Windows Explorer. |
| **Bảo mật & Sao lưu** | Tạo tối đa 10 snapshot atomic kèm kiểm tra toàn vẹn `SHA-256`, xuất/nhập JSON (tự động loại bỏ `pinHash`/`pinSalt` khi xuất). |

---

## Hướng dẫn cài đặt

### Yêu cầu hệ thống
* **Google Antigravity 2.0** (đã kiểm chứng trên `v44.9.1`).
* **Node.js `>= 22`** (khuyên dùng `v24+`) và CLI `agy`.
* **Windows 10 / 11** (PowerShell 5.1+).

### Bước 1 — Tải mã nguồn
```powershell
git clone https://github.com/HPhucTV/AntiCustomStudio.git
cd AntiCustomStudio
```

### Bước 2 — Kiểm tra và cài đặt Plugin
```powershell
agy plugin validate --strict .
agy plugin install .
agy plugin enable anti-custom-studio
```

### Bước 3 — Mở khung phụ & Kích hoạt Prism Aurora cho cửa sổ chính
1. Mở **AntiCustom Studio** trong khung phụ (Aux Pane) của Antigravity (qua mục **Plugins** hoặc liên kết `sidecar://anti-custom-studio/studio_hub/`).
2. Bấm nút **`⚡ Bật Prism Aurora cho cửa sổ chính & Khởi động lại`**.
   * Plugin sẽ tự tạo một lối tắt riêng **`Antigravity (AntiCustom).lnk`** trên Desktop (hoàn toàn **không** sửa `Antigravity.exe` hay `app.asar`) và khởi động lại Antigravity kèm cờ `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1`.
3. Những lần mở máy sau, bạn chỉ cần mở Antigravity bằng lối tắt **`Antigravity (AntiCustom).lnk`** trên Desktop để giao diện **Prism Aurora** và thanh Token tự động áp dụng.

> **Hoặc khởi động thủ công bằng PowerShell:**
> ```powershell
> powershell -ExecutionPolicy Bypass -File .\scripts\launch-with-cdp.ps1
> ```

---

## Cập nhật & Gỡ cài đặt (100% Reversible)

### Cập nhật lên bản mới
Do Windows khóa thư mục sidecar đang chạy, hãy tắt plugin (hoặc đóng Antigravity) trước khi cài đè:
```powershell
agy plugin disable anti-custom-studio
agy plugin install .
agy plugin enable anti-custom-studio
```

### Gỡ cài đặt hoàn toàn
```powershell
agy plugin disable anti-custom-studio
agy plugin uninstall anti-custom-studio
```
Sau đó xóa lối tắt `Antigravity (AntiCustom).lnk` trên Desktop nếu có — Antigravity trở về nguyên bản 100%, không để lại bất kỳ chỉnh sửa nào trong `app.asar` hay `Antigravity.exe`.

---

## Phím tắt & Thao tác nhanh

| Thao tác / Phím tắt | Chức năng |
| :--- | :--- |
| **Click thanh Token (`5h % · tok/s · Cache % · ◐ %`)** | Mở / đóng **AntiCustom Studio Modal** toàn màn hình |
| **`Ctrl + Shift + L`** | Khóa nhanh màn hình Antigravity bằng Lock Screen 60fps |
| **`Esc`** | Đóng Studio Modal |

---

## Xử lý lỗi thường gặp

<details>
<summary><b>1. Lỗi PowerShell <code>PSSecurityException: running scripts is disabled on this system</code></b></summary>

Windows mặc định chặn chạy file `.ps1` trực tiếp. Hãy chạy lệnh `agy plugin` trực tiếp trong PowerShell hoặc thêm `-ExecutionPolicy Bypass` khi gọi script:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-local.ps1
```
</details>

<details>
<summary><b>2. Lỗi <code>unlinkat ... The process cannot access the file because it is being used by another process</code></b></summary>

Tiến trình sidecar cũ của Antigravity vẫn đang giữ khóa file trong thư mục cài plugin. Hãy **tắt plugin** trong giao diện Plugins của Antigravity (hoặc đóng hẳn Antigravity) rồi chạy lại `agy plugin install .`.
</details>

<details>
<summary><b>3. Giao diện chỉ đổi ở khung phụ, chưa phủ lên cửa sổ chính Antigravity</b></summary>

Cửa sổ chính chỉ nhận style & thanh Token khi Antigravity được mở với cờ CDP loopback (`--remote-debugging-port=0`). Hãy mở khung phụ **AntiCustom Studio** và bấm **`⚡ Bật Prism Aurora cho cửa sổ chính & Khởi động lại`** (hoặc chạy `.\scripts\launch-with-cdp.ps1`).
</details>

---

## Kiến trúc & Cam kết An toàn

* **Không sửa file gốc:** Tuyệt đối không patch `resources/app.asar` hay `Antigravity.exe`.
* **Zero External Dependencies:** Toàn bộ Sidecar, WebSocket CDP client, bộ đếm telemetry, SHA-256 backup và MCP server đều viết bằng Node.js chuẩn, không `node_modules`.
* **Bảo mật Loopback:** HTTP server bind `127.0.0.1`, bảo vệ mọi route ghi bằng `Authorization: Bearer <sessionToken>` + kiểm tra `Origin` (`127.0.0.1`, `localhost`, `plugin://*`).
* **Không chạm dữ liệu xác thực Google:** Không đọc, giải mã DPAPI, hay can thiệp cookie/OAuth của tài khoản Google.

---

## Kiểm thử & Cấu trúc dự án

```powershell
# Chạy toàn bộ 43 unit & integration tests
node --test tests/*.test.mjs

# Kiểm tra chuẩn manifest plugin Antigravity
agy plugin validate --strict .
```

```text
Anti Custom/
├── plugin.json                  # Manifest chính của plugin
├── hooks.json & hooks/          # PreInvocation budget guard & Stop TTS notifier
├── mcp_config.json & mcp/       # MCP server (anti-custom-studio)
├── rules/AGENTS.md              # Quy tắc an toàn & điều hướng sidecar
├── skills/anti-custom-studio/   # Skill hướng dẫn sử dụng Studio
├── runtime/                     # Runtime JS modules (theme, token bar, lockscreen, i18n)
├── sidecars/studio_hub/         # Node.js 24 Sidecar server, CDP bridge, launcher & Web UI
├── scripts/                     # Script cài đặt & khởi chạy kèm CDP
├── docs/                        # Tài liệu thiết kế & phân tích kiến trúc chi tiết
└── tests/                       # 16 file test (43/43 passing)
```

Xem thêm tài liệu chi tiết tại [docs/README.md](docs/README.md).
