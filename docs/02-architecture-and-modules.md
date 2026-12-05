# Kiến Trúc Kỹ Thuật & Thiết Kế Module: AntiCustom Studio

**Phiên bản tài liệu:** 1.0  
**Kiến trúc:** Native Antigravity Plugin + Node.js v24 Zero-Dep Sidecar + Optional CDP Runtime Styler

---

## 1. Sơ đồ Kiến trúc Tổng thể

```mermaid
flowchart TD
    User["Người dùng Antigravity 2.0"] --> AuxLink["Mở khung phụ: sidecar://anti-custom-studio/studio_hub/"]
    User --> MainWin["Cửa sổ chính Antigravity (Electron)"]

    subgraph PluginBundle ["Gói Native Plugin: anti-custom-studio"]
        Manifest["plugin.json + rules/AGENTS.md + skills/"]
        Hooks["hooks.json (PreInvocation, Stop)"]
        MCP["mcp_config.json (anti-custom-studio)"]
        Sidecar["sidecars/studio_hub/server.mjs (Node v24)"]
    end

    AuxLink --> Sidecar
    Sidecar --> Store["store.mjs (Atomic JSON + U1–U8)"]
    Sidecar --> Media["media_manager.mjs (MD5 Dedup + Range 206)"]
    Sidecar --> Indexer["skills_rea_indexer.mjs (1,390 Skills + 70 Forms + 274 REA)"]
    Sidecar --> Telemetry["telemetry.mjs (Read-only Logs/RAM)"]
    Sidecar --> CDP["cdp_bridge.mjs (Tùy chọn khi có CDP Port)"]

    CDP -- "Có --remote-debugging-port" --> Runtime["runtime/engine.js + lockscreen.js + i18n_engine.js"]
    Runtime --> MainWin
    CDP -- "Không có CDP (Graceful Degradation)" --> AuxOnly["Chạy 100% trong Aux Pane + Copy/Hooks"]

    Hooks --> Audio["TTS / Âm thanh bất đồng bộ (Detached)"]
```

---

## 2. Luồng Dữ Liệu Chính (Sequence Diagrams)

### 2.1 Streaming Video MP4 (`Range 206`) & Hot-Reload Giao diện
```mermaid
sequenceDiagram
    participant UI as Studio Web UI / Runtime Engine
    participant Srv as server.mjs (127.0.0.1)
    participant Store as store.mjs
    participant CDP as cdp_bridge.mjs

    UI->>Srv: PATCH /api/config (Bearer Token + Origin)
    Srv->>Store: writeAtomic(config.tmp -> config.json)
    Store-->>Srv: Updated Config
    Srv-->>UI: SSE event "config:updated"
    Srv->>CDP: pushDelta(config)
    CDP-->>MainWin: Runtime.evaluate / Binding update (skipSave: true)
    MainWin->>Srv: GET /media/user/bg.mp4 (Range: bytes=0-65535)
    Srv-->>MainWin: HTTP 206 Partial Content (64 KiB stream, Cache-Control: 86400s)
```

### 2.2 Xưởng Prompt `Skill • Form • REA` (Chèn ô chat vs Fallback)
```mermaid
sequenceDiagram
    participant User as Người dùng
    participant Studio as Studio Web UI
    participant Srv as server.mjs
    participant CDP as cdp_bridge.mjs
    participant Hook as PreInvocation Hook

    User->>Studio: Chọn Skills + Form + REA Profile + Ràng buộc
    Studio->>Srv: POST /api/prompt/compose
    Srv-->>Studio: Prompt tổng hợp (Live Preview)
    alt CDP đang kết nối
        User->>Studio: Bấm "Chèn vào ô chat"
        Studio->>Srv: POST /api/prompt/inject
        Srv->>CDP: Đẩy text vào ô nhập liệu Antigravity
    else Chế độ Aux Pane thuần
        User->>Studio: Bấm "Sao chép Prompt" hoặc "Gắn vào phiên"
        Srv->>Store: Lưu ràng buộc phiên
        Hook->>Store: Đọc ràng buộc & injectSteps khi model chạy
    end
```

### 2.3 Thông báo Hoàn thành Tác vụ Chống Báo Sớm (`Stop` Hook)
```mermaid
sequenceDiagram
    participant Agy as Antigravity Executor
    participant Hook as hooks/stop_notify.mjs
    participant State as studio_data/turn_state.json
    participant TTS as PowerShell / Audio (Detached)

    Agy->>Hook: stdin JSON (Stop event, continuationActive, fullyIdle)
    Hook->>State: Kiểm tra debounce & trạng thái subagent/task
    alt fullyIdle == false hoặc continuationActive == true
        Hook-->>Agy: stdout {} (Bỏ qua, chưa đọc thông báo)
    else Đã hoàn thành thực sự
        Hook-)TTS: spawn(..., { detached: true, stdio: "ignore" })
        Hook-->>Agy: stdout {} (Trả về ngay < 150ms)
    end
```

---

## 3. Cấu trúc Thư mục Mục tiêu

```text
anti-custom-studio/
├── plugin.json                     # Metadata chính thức của plugin
├── hooks.json                      # Đăng ký SessionStart, PreInvocation, Stop
├── mcp_config.json                 # Đăng ký MCP server "anti-custom-studio"
├── rules/
│   └── AGENTS.md                   # Hướng dẫn agent nhận diện studio & ràng buộc
├── skills/
│   └── anti-custom-studio/
│       └── SKILL.md                # Skill kích hoạt qua /anti-custom-studio
├── assets/
│   ├── logo.svg                    # Biểu tượng plugin (>=128x128, nền trong suốt)
│   └── presets/                    # Hình nền & âm thanh mẫu nhẹ
├── sidecars/
│   └── studio_hub/
│       ├── sidecar.json            # Cấu hình Aux Pane (has_web_ui: true)
│       ├── server.mjs              # Loopback HTTP API, SSE, Range 206 Media Server
│       ├── store.mjs               # Atomic config & U1–U8 profile persistence
│       ├── themes.mjs              # 6 themes, 3 surface modes, 8 font packs
│       ├── media_manager.mjs       # Quản lý ảnh/video, MD5 dedup, GitHub sync
│       ├── skills_rea_indexer.mjs  # Quét 1,390 skills + 70 forms + 274 REA tools
│       ├── i18n_catalog.mjs        # Quản lý từ điển Việt hóa mặc định & tùy chỉnh
│       ├── conflict_scanner.mjs    # Kiểm tra trùng plugin name / MCP server
│       ├── telemetry.mjs           # Đọc log/metrics read-only (Token, TTFT, RAM)
│       ├── cdp_bridge.mjs          # Optional CDP client & target filter
│       └── web/
│           ├── index.html          # Giao diện Studio Dashboard
│           ├── styles.css          # Dark cyber-glass UI
│           └── app.js              # Logic SPA thuần ESM (không framework)
├── runtime/
│   ├── engine.js                   # Theme CSS, Video layer, Pre-baked Canvas Glass
│   ├── lockscreen.js               # Intro HUD + 8 Lock Screen layouts + Canvas FX
│   ├── i18n_engine.js              # Scoped MutationObserver Việt hóa
│   └── chat_injector.js            # Tiêm prompt vào ô chat & nút mở nhanh
├── hooks/
│   ├── session_start.mjs           # Khởi tạo ngữ cảnh phiên
│   ├── pre_invocation.mjs          # Tiêm ràng buộc riêng nếu user bật
│   └── stop_notify.mjs             # Bộ lọc chống báo sớm + gọi TTS detached
├── mcp/
│   └── studio_mcp.mjs              # MCP stdio server cung cấp tool cho agent
├── scripts/
│   ├── install-local.ps1           # Cài/liên kết plugin vào ~/.gemini/config/plugins/
│   └── launch-with-cdp.ps1         # Tùy chọn mở Antigravity kèm --remote-debugging-port
├── tests/                          # Bộ test node --test cho toàn bộ module
├── docs/                           # Bộ tài liệu kỹ thuật
├── agent.md                        # Sổ tay vận hành cho AI Agent
└── session_log.md                  # Nhật ký phiên phát triển
```

---

## 4. Hợp đồng HTTP API & SSE Nội bộ (`server.mjs`)

* **Địa chỉ bind bắt buộc:** `127.0.0.1` với cổng động (`0`) hoặc `AGY_STUDIO_PORT` (mặc định thử `47831`).
* **Bảo mật:** Mọi request `POST`/`PATCH`/`DELETE` tới `/api/*` bắt buộc có header `Authorization: Bearer <sessionToken>` và `Origin`/`Host` thuộc loopback (`127.0.0.1` hoặc `localhost`).

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Trả về trạng thái server, uptime, `cdpConnected`, phiên bản |
| `GET` | `/api/config` | Lấy cấu hình hiện tại + hồ sơ `U1–U8` đang kích hoạt |
| `PATCH` | `/api/config` | Cập nhật từng phần cấu hình (atomic write) + phát SSE |
| `POST` | `/api/config/reset` | Khôi phục cấu hình mặc định |
| `POST` | `/api/config/backup` | Tạo bản sao lưu snapshot JSON có checksum |
| `POST` | `/api/config/restore` | Khôi phục cấu hình từ snapshot JSON hợp lệ |
| `GET` | `/api/events` | Luồng SSE đẩy sự kiện `config:updated`, `media:updated`, `cdp:status` |
| `GET` | `/api/media/list` | Liệt kê ảnh tĩnh, video MP4, cờ `+PL` và `Đ.Nhập` |
| `POST` | `/api/media/upload` | Tải tệp media mới (stream MD5 dedup, whitelist MIME) |
| `PATCH` | `/api/media/:id` | Cập nhật cờ `inPlaylist` (`+PL`) hoặc `isLockScreen` (`Đ.Nhập`) |
| `DELETE` | `/api/media/:id` | Xóa tệp media khỏi ổ đĩa và danh mục |
| `GET` | `/media/:scope/:filename` | Phục vụ file media (`Range 206`, chunk `64 KiB`, `Cache-Control: public, max-age=86400`) |
| `POST` | `/api/media/sync-github` | Đồng bộ danh mục ảnh/video từ danh sách repo GitHub cấu hình |
| `GET` | `/api/catalog/skills` | Tìm kiếm / phân trang kho `1,390+` skills cục bộ |
| `GET` | `/api/catalog/forms` | Lấy danh sách `70` form mẫu nhiệm vụ theo nhóm |
| `GET` | `/api/catalog/rea` | Lấy danh sách `274` công cụ REA & hồ sơ chuyên ngành |
| `GET` | `/api/catalog/plugins` | Quét `~/.gemini/config/plugins/` và báo cáo xung đột |
| `POST` | `/api/prompt/compose` | Ghép Skills + Form + REA + Ràng buộc thành Prompt chuẩn |
| `POST` | `/api/prompt/inject` | Gửi prompt vào ô chat Antigravity qua CDP (hoặc lưu cho Hook) |
| `GET` | `/api/telemetry/summary` | Thống kê Token, USD, tốc độ decode (`tok/s`), TTFT, RAM |
| `GET` | `/api/system/diagnostics` | Kiểm tra read-only `node`, `cargo`, `python`, `git`, `agy` |

---

## 5. Thiết kế Lưu trữ Atomic (`store.mjs`)

* Vị trí dữ liệu bền vững: ưu tiên biến môi trường `PLUGIN_DATA`, fallback về `<plugin_root>/data/`.
* **Cơ chế ghi Atomic:** Mọi thay đổi được ghi ra tệp tạm `<file>.tmp.<pid>.<random>`, gọi flush/close xong mới `fs.rename` đè lên tệp đích để đảm bảo không bao giờ hỏng JSON khi mất điện hoặc tắt đột ngột.
* **Schema chính (`studio_config.json`):**
  * `schemaVersion`: `1`
  * `activeProfileId`: `"U1"` (`U1`..`U8`)
  * `profiles`: Map `U1`..`U8` chứa `studioTitle`, `greeting`, `operatorId`, `avatarUrl`, `themeId`, `surfaceMode`, `fontId`, `wallpaperId`, `lockLayoutId`
  * `theme`: `{ id, surfaceMode, fontId, opacity, blurPx, syncTitlebar, customCssVars }`
  * `media`: `{ activeId, lockScreenId, playlistIds, playlistIntervalSec, pauseWhenHidden }`
  * `lockScreen`: `{ enabled, showBootHud, layoutId, fxType, fxDensity, shortcut, pinHash, pinSalt }`
  * `audio`: `{ enabled, voiceEnabled, volume, debounceMs }`
  * `i18n`: `{ enabled, customTerms }`
  * `telemetry`: `{ gpuSaverMode, showTokenDock }`

---

## 6. Chuẩn Hiệu Năng 60fps cho Runtime Engine (`runtime/engine.js`)

1. **0 `:has()` toàn cục:** Tuyệt đối không chèn selector `:has(...)` ở tầng global vì gây ép tính toán lại layout/style trên toàn cây DOM Electron.
2. **Pre-baked Canvas Glass:** Thay vì đặt `backdrop-filter: blur(...)` sống trên hàng chục panel lồng nhau (gây tụt FPS trên GPU tích hợp), chỉ dùng blur nhẹ trên lớp chính hoặc dựng trước lớp kính mờ lên offscreen Canvas (`syncPrebakedGlass`) khi kích thước/ảnh nền thay đổi qua `ResizeObserver`.
3. **Quản lý Video thông minh:** Tự động gọi `video.pause()` khi `document.hidden === true` hoặc cửa sổ mất tiêu điểm ở chế độ tiết kiệm pin; thu hồi `blob:` URL cũ theo chiến lược LRU.
4. **Tháo dỡ sạch sẽ (Zero Residue):** Mọi style tag, canvas overlay, event listener và `MutationObserver` đều được gắn ID riêng (`data-anticustom-studio`) để khi người dùng tắt module hoặc tắt plugin, `teardown()` gỡ sạch 100% không để lại rác.
