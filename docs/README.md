# Tài Liệu Dự Án: AntiCustom Studio

**Trạng thái:** Đã hoàn tất đặc tả & kế hoạch Phase 1 (Chờ duyệt để bắt đầu code)  
**Nền tảng:** Google Antigravity 2.0 (`v44.9.1` verified) • Node.js `v24.22.3` (Zero Dependencies)

---

## Bản đồ Tài liệu (Đọc theo thứ tự)

1. **[Đặc tả Thiết kế Tổng thể (Design Spec)](./superpowers/specs/2026-12-05-anti-custom-studio-design.md)** — Mục tiêu, ranh giới an toàn, lựa chọn kiến trúc và phân rã 4 Phase.
2. **[Báo cáo Phân tích Tĩnh REA](./01-rea-analysis-report.md)** — Bằng chứng kỹ thuật từ `Antigravity.exe` và `app.asar` (Evidence IDs, Electron fuses, scheme `"plugin"`, `contextBridge`, kiểm kê `1,390` skills / `274` REA tools).
3. **[Kiến trúc Kỹ thuật & Module](./02-architecture-and-modules.md)** — Sơ đồ Mermaid, hợp đồng HTTP/SSE/`Range 206`, lưu trữ atomic và chuẩn 60fps.
4. **[Đặc tả Chức năng 13 Module](./03-feature-specifications.md)** — Chi tiết từng mục Sidebar (`HỆ THỐNG`, `CÔNG CỤ`, `GIAO DIỆN`), 8 Lock Layouts, 70 Forms, 274 REA Profiles.
5. **[Kế hoạch Triển khai Tổng thể 4 Phase](./04-implementation-plan.md)** — Lộ trình phụ thuộc và tiêu chí nghiệm thu Phase 1–4.
6. **[Kế hoạch TDD Chi tiết Phase 1 (MVP)](./superpowers/plans/2026-12-05-phase1-core-theme-media.md)** — 8 Task TDD đầy đủ code test, implementation và lệnh xác minh.
7. **[Bảo mật, Kiểm thử & Vận hành](./05-security-testing-and-ops.md)** — Threat model, ma trận `node --test` và hướng dẫn cài đặt/gỡ bỏ trên Windows.

---

## Tài liệu Điều hành Dự án (Tại thư mục gốc)

* **[agent.md](../agent.md)** — Sổ tay hướng dẫn bắt buộc cho AI Agent khi làm việc trên repo này.
* **[session_log.md](../session_log.md)** — Nhật ký phiên làm việc, quyết định kiến trúc (ADR) và điểm nối tiếp cho phiên sau.

## Lệnh nhanh

```powershell
# Chạy toàn bộ unit & integration tests (sau khi bắt đầu Phase 1)
node --test tests/*.test.mjs

# Kiểm định cấu trúc plugin chuẩn Antigravity
agy plugin validate --strict .
```
