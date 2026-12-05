# Báo Cáo Phân Tích Tĩnh REA: Google Antigravity Desktop

**Ngày khảo sát:** 2026-12-05  
**Mục tiêu khảo sát:** Bản cài đặt Google Antigravity trên Windows tại `C:\Users\tranh\AppData\Local\Programs\Antigravity`  
**Phiên bản ứng dụng:** `44.9.1` (đọc từ tệp `version`)  
**Phương pháp:** Phân tích tĩnh chỉ đọc (Read-Only) qua REA MCP tools — **không thực thi, không chỉnh sửa bất kỳ tệp cài đặt nào**.

---

## 1. Thông tin định danh Artifact

| Artifact | Đường dẫn cục bộ | Định dạng | Kích thước | SHA-256 |
| :--- | :--- | :--- | ---: | :--- |
| Tệp thực thi chính | `C:\Users\tranh\AppData\Local\Programs\Antigravity\Antigravity.exe` | PE (`x86_64`) | `246,610,072` bytes | `a2cfe25aa124735d61eade534e78968863bb1608849c533ba51e673c28cd148b` |
| Gói ứng dụng Electron | `C:\Users\tranh\AppData\Local\Programs\Antigravity\resources\app.asar` | ASAR | `7,237,899` bytes | `2c503f76478789fdb3eb6d50fbcaa679ce3ad953fe7ac2c08a93d368981ef192` |

---

## 2. Phân tích Electron Fuses (`Antigravity.exe`)

* **Công cụ REA:** `inspect_electron_fuses`
* **Evidence ID:** `ev_97880f43fb3981660e427863d2d4b748969253b28ed8330db7f8f17e5b62d52d`
* **Sentinel:** `1` sentinel tìm thấy tại file offset `199556088`, `wire_version: 1`, `declared_length: 9`.

| Index | Tên Fuse | Trạng thái quan sát | Raw Byte | Ý nghĩa kỹ thuật (Observed Derivation) |
| :---: | :--- | :--- | :---: | :--- |
| `0` | `RunAsNode` | `enabled` | `49` | `ELECTRON_RUN_AS_NODE` được tôn trọng (`honored`) |
| `1` | `EnableCookieEncryption` | `disabled` | `48` | Mã hóa cookie mặc định của Electron tắt |
| `2` | `EnableNodeOptionsEnvironmentVariable` | `enabled` | `49` | Tôn trọng biến môi trường `NODE_OPTIONS` |
| `3` | `EnableNodeCliInspectArguments` | `enabled` | `49` | Cho phép tham số inspect/debug (`honored`) |
| `4` | `EnableEmbeddedAsarIntegrityValidation` | `disabled` | `48` | Không ép buộc kiểm tra toàn vẹn ASAR nhúng (`not_enforced`) |
| `5` | `OnlyLoadAppFromAsar` | `disabled` | `48` | Không giới hạn chỉ tải ứng dụng từ ASAR (`not_restricted_to_app_asar`) |
| `6` | `LoadBrowserProcessSpecificV8Snapshot` | `disabled` | `48` | Dùng V8 snapshot chung |
| `7` | `GrantFileProtocolExtraPrivileges` | `enabled` | `49` | Cấp quyền mở rộng cho giao thức `file://` |
| `8` | `WasmTrapHandlers` | `enabled` | `49` | Bật WebAssembly trap handlers |

> **Giới hạn bằng chứng:** Trạng thái fuse tĩnh không chứng minh ứng dụng bật/tắt Inspector thông qua cơ chế khác trong code (ví dụ `app.commandLine`) và có thể thay đổi ở các bản cập nhật Antigravity sau này.

---

## 3. Kiểm kê cấu trúc `app.asar`

* **Công cụ REA:** `inspect_artifact` (`detail: "summary"`) và `inspect_analysis_view` (`kind: "inventory"`)
* **Parent Evidence ID:** `ev_3d1a0ad24b5ee0ba35a0b67a7f24111b35f7125413036eafb21feeb37c05a937`
* **Summary View ID:** `ev_d30d874cec2eb656774d22ab0648546bfdc38678d5541210cbdbf447ddfc8a01`
* **Inventory Evidence ID:** `ev_7771c1b31a0fb1e7b00e625e85bfc0919ee9324e891298849907649b61b0dd73`

### Kết quả quan sát:
* **Tổng số đối tượng:** `1,324` nodes, `1,341` occurrences (`1,193` files, `148` directories, `0` symlinks).
* **Kiểm tra toàn vẹn:** `0` integrity contradictions (`source_complete: true`).
* **Cấu trúc cấp cao:** Antigravity `44.9.1` là ứng dụng **Electron thuần** (không phải VS Code workbench), gồm `package.json`, `icon.png`, `trayTemplate.png`, `node_modules/`, và thư mục `dist/` (`217` mục).
* **Các module trọng yếu trong `dist/`:**
  * Khởi tạo & Cửa sổ: `dist/main.js` (`40,928` B), `dist/preload.js` (`56,133` B), `dist/loadingOverlay.js` (`9,043` B), `dist/customWindowControls.js` (`1,763` B), `dist/windowState.js` (`19,005` B).
  * Giao thức & Giao tiếp: `dist/customScheme.js` (`4,858` B), `dist/ipcHandlers.js` (`52,567` B), `dist/languageServer.js` (`25,654` B).
  * Plugin/MCP UI & Browser: `dist/mcpAppViews.js` (`19,442` B), `dist/mcpAppViewPreload.js` (`1,549` B), `dist/wcvBrowserRegistry.js` (`99,415` B), `dist/webviewBrowser.js` (`125,438` B).
  * Dịch vụ & Lưu trữ: `dist/services/settingsService.js` (`2,342` B), `dist/storage.js` (`11,420` B).

---

## 4. Phân tích tĩnh JavaScript/Electron (`structure-only`)

* **Công cụ REA:** `analyze_javascript_application` (`semantic_analysis: "structure-only"`)
* **Phạm vi chọn (`source_paths`):** 6 tệp (`package.json`, `dist/main.js`, `dist/preload.js`, `dist/loadingOverlay.js`, `dist/customWindowControls.js`, `dist/customScheme.js`).
* **Parent Evidence ID:** `ev_d70fade5be30acd911872e8ed9d5a3eae2a3852db10475f1ef5a073962d2550e`
* **Summary View ID:** `ev_5e27c3d29f6201894a1ea3f20d694cf88365cb5e988d205de97a2e76934928ab`
* **Phạm vi chưa chọn:** `891` tệp khác trong ASAR chưa được phân tích sâu và giữ nguyên trạng thái `unknown`.

### Các bề mặt kỹ thuật quan sát được (`5` tệp JS đã parse, `12,163` AST nodes, `255` findings):
1. **URL Scheme (`7` đăng ký):**
   * Quan sát thấy scheme tùy chỉnh `"plugin"` được cấp các quyền đặc biệt: `allowServiceWorkers`, `codeCache`, `corsEnabled`, `secure`, `standard`, `supportFetchAPI`.
2. **Bảo mật `BrowserWindow` (quan sát tại `dist/loadingOverlay.js`):**
   * `contextIsolation: true`
   * `nodeIntegration: false`
3. **Bề mặt `contextBridge` (`17` APIs quan sát được):**
   * Bao gồm: `agent`, `extensions`, `ide`, `nativeNotifications`, `nativeStorage`, `electronNative`, `deepLink`, `electronUpdater`, `dialog`, `wsl`, `desktopMic`, `sshRemote`, `logs`, `agyComputerPreview`.
4. **Kênh IPC (`168` operations, `156` literal channels):**
   * Có `140` renderer transmissions và `27` renderer listeners trong các tệp đã chọn.

---

## 5. Hợp đồng Mở rộng Chính thức của Antigravity & Môi trường Cục bộ

### 5.1 Hợp đồng Plugin / Sidecar / Hooks (Từ tài liệu built-in Antigravity)
* **Thư mục plugin người dùng:** `C:\Users\tranh\.gemini\config\plugins\<dir>\`
* **`plugin.json` (JSONC):** Chỉ chấp nhận các khóa: `name`, `displayName`, `version`, `description`, `logo`, `suggestedPrompts` (tối đa 3), `author`, `homepage`, `repository`, `disabled`. Mọi khóa lạ bị bỏ qua âm thầm.
* **`sidecars/<id>/sidecar.json`:** Hỗ trợ `"has_web_ui": true` và `"entrypoint": "SIDECAR_UI_ENTRYPOINT_AUX_PANE"` để mở giao diện web trực tiếp trong khung phụ qua liên kết `sidecar://<plugin>/<sidecar>/`.
* **`hooks.json`:** Đối với native plugin, tệp `hooks.json` **bắt buộc** đặt trực tiếp ở thư mục gốc plugin. Hỗ trợ 6 sự kiện: `SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, `Stop` (chỉ hỗ trợ `"type": "command"`, giao tiếp JSON camelCase qua `stdin`/`stdout`, chạy đồng bộ).
* **Liên kết quản trị:** `customization://<install-dir>` (luôn dùng tên thư mục cài đặt, không dùng `plugin.json` `name`, không dùng `plugin://`).

### 5.2 Tài nguyên sẵn có trên máy phát triển
* **Công cụ hệ thống:** `Node.js v24.22.3`, `npm`, `Rust/Cargo 1.99.1`, `Python 3.12.10`, `Git 2.56.0`, `agy CLI 1.5.2`.
* **Tùy biến cục bộ:** `1,390` skills trong `~/.gemini/config/skills/`, `274` REA MCP tool schemas trong `~/.gemini/antigravity/mcp/rea/`, `25` plugins đang cài trong `~/.gemini/config/plugins/`.

---

## 6. Sổ Cái Bằng Chứng (Evidence Ledger)

| Mục | Phân loại | Nguồn / Evidence ID | Ghi chú giới hạn |
| :--- | :--- | :--- | :--- |
| Electron fuses của `Antigravity.exe` `v44.9.1` | **Observed** | `ev_97880f43...` | Chỉ phản ánh cấu hình tĩnh tại offset `199556088` |
| Cấu trúc `app.asar` (`1,193` files, `0` lỗi toàn vẹn) | **Observed** | `ev_3d1a0ad2...`, `ev_d30d874c...` | Không chứng minh hành vi runtime |
| Scheme `"plugin"`, `contextIsolation: true`, `17` `contextBridge` APIs | **Observed** | `ev_d70fade5...`, `ev_5e27c3d2...` | `891` tệp khác chưa chọn nên giữ trạng thái `unknown` |
| Số lượng `1,390` skills, `274` REA tools, `25` plugins, `Node v24.22.3` | **Observed** | Kiểm tra trực tiếp trên máy local | Đếm tại thời điểm 2026-12-05 |
| Khả năng gắn CSS/Video/LockScreen qua Optional CDP mà không sửa `app.asar` | **Inferred** | Dựa trên `EnableNodeCliInspectArguments = enabled` + benchmark *Tawa* & *AGY Beautify* | Phụ thuộc vào việc user chủ động khởi chạy với `--remote-debugging-port` |
| DOM selector chi tiết của giao diện renderer bên trong Antigravity | **Unknown** | Nằm ngoài 6 tệp đã phân tích tĩnh | Sẽ xác minh trực tiếp khi triển khai `runtime/engine.js` ở Phase 1 Task 7 |
