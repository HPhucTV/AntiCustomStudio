const CATEGORY_TEMPLATES = [
  {
    id: "architecture",
    name: "Kiến trúc & Thiết kế",
    items: [
      ["arch-01", "Thiết kế kiến trúc hệ thống mới", "Phân tích yêu cầu, đề xuất 2-3 phương án kiến trúc kèm đánh đổi, ranh giới module và sơ đồ luồng dữ liệu."],
      ["arch-02", "Chia tách Monolith thành Module độc lập", "Xác định ranh giới domain, định nghĩa interface rõ ràng và lập lộ trình tách từng bước không gián đoạn."],
      ["arch-03", "Thiết kế hợp đồng API REST / JSON", "Đặc tả endpoint, schema request/response, mã lỗi chuẩn, phân trang và cơ chế xác thực."],
      ["arch-04", "Thiết kế Schema cơ sở dữ liệu", "Chuẩn hóa bảng/collection, chỉ mục truy vấn trọng yếu, ràng buộc toàn vẹn và chiến lược migration."],
      ["arch-05", "Đánh giá thiết kế trước khi code (Design Review)", "Rà soát lỗ hổng kiến trúc, điểm nghẽn mở rộng, phụ thuộc ẩn và đề xuất đơn giản hóa."],
      ["arch-06", "Thiết kế hệ thống Plugin / Extension", "Định nghĩa manifest, lifecycle hooks, cơ chế cô lập lỗi và quy trình cài đặt/gỡ bỏ an toàn."],
      ["arch-07", "Thiết kế hàng đợi & xử lý bất đồng bộ", "Thiết kế retry, backoff, idempotency key và xử lý dead-letter cho tác vụ nền."],
      ["arch-08", "Thiết kế hệ thống State & Lưu trữ cục bộ", "Lựa chọn cơ chế lưu trữ atomic, phiên bản hóa schema và tự phục hồi khi file cấu hình hỏng."],
      ["arch-09", "Thiết kế luồng xác thực & phân quyền", "Đặc tả session, token rotation, kiểm tra quyền theo vai trò và nguyên tắc đặc quyền tối thiểu."],
      ["arch-10", "Lập bản đặc tả kỹ thuật (RFC / Spec)", "Viết tài liệu đặc tả đầy đủ mục tiêu, non-goals, kiến trúc, rủi ro và tiêu chí nghiệm thu."]
    ]
  },
  {
    id: "debugging",
    name: "Gỡ lỗi & Phân tích sự cố",
    items: [
      ["dbg-01", "Truy tìm nguyên nhân gốc rễ (Root Cause)", "Tái hiện lỗi, khoanh vùng dữ liệu đầu vào, kiểm tra giả thuyết từng bước trước khi sửa."],
      ["dbg-02", "Phân tích Stack Trace & Crash Dump", "Đọc log lỗi, xác định chính xác dòng phát sinh ngoại lệ và chuỗi gọi hàm dẫn tới crash."],
      ["dbg-03", "Sửa lỗi Race Condition / Bất đồng bộ", "Kiểm tra thứ tự await, khóa tài nguyên, hủy listener/timer khi teardown để triệt tiêu trạng thái tranh chấp."],
      ["dbg-04", "Chẩn đoán Memory Leak / Treo tiến trình", "Tìm tham chiếu không được giải phóng, interval/observer rò rỉ hoặc stream chưa đóng."],
      ["dbg-05", "Sửa lỗi API / CORS / Network Timeout", "Kiểm tra header, status code, proxy/loopback binding và cơ chế timeout/retry."],
      ["dbg-06", "Khắc phục lỗi Build / Dependency", "Phân tích xung đột phiên bản, đường dẫn import, cấu hình TypeScript/ESM và môi trường Windows."],
      ["dbg-07", "Gỡ lỗi Encoding & Đường dẫn Windows", "Xử lý UTF-8, khoảng trắng trong path, ký tự xuống dòng CRLF/LF và lệnh PowerShell 5.1."],
      ["dbg-08", "Kiểm tra lỗi UI không cập nhật State", "Truy vết luồng sự kiện SSE/DOM, kiểm tra tính bất biến dữ liệu và binding sự kiện."],
      ["dbg-09", "Viết báo cáo Post-Mortem sự cố", "Tổng hợp dòng thời gian, nguyên nhân gốc, phạm vi ảnh hưởng và biện pháp phòng ngừa tái diễn."],
      ["dbg-10", "Sửa lỗi Test Flaky / Không ổn định", "Loại bỏ phụ thuộc thời gian thực, cô lập thư mục tạm và dọn dẹp port/socket sau mỗi test."]
    ]
  },
  {
    id: "uiux",
    name: "Giao diện & UX",
    items: [
      ["ui-01", "Thiết kế giao diện Dark Glassmorphism 60fps", "Dùng bảng màu tối sâu, viền mảnh 1px, hạn chế live blur lồng nhau và 0 selector :has()."],
      ["ui-02", "Tối ưu bố cục Responsive & Aux Pane", "Đảm bảo bảng điều khiển hiển thị gọn gàng cả ở khung phụ hẹp (360px) lẫn màn hình rộng."],
      ["ui-03", "Thiết kế hệ thống Design Tokens & CSS Vars", "Chuẩn hóa biến màu, font, spacing, radius để đổi theme tức thì không giật khung hình."],
      ["ui-04", "Xây dựng Micro-interaction & Trạng thái Loading", "Bổ sung phản hồi tức thì khi hover/click, skeleton/loading và thông báo lỗi dễ hiểu."],
      ["ui-05", "Kiểm tra Khả năng tiếp cận (A11y & Keyboard)", "Hỗ trợ điều hướng bàn phím, Enter/Escape, độ tương phản chữ và nhãn aria đầy đủ."],
      ["ui-06", "Thiết kế Dashboard Giám sát Telemetry", "Trực quan hóa chỉ số theo thời gian thực với thanh tiến trình, SVG nhẹ và số liệu tabular-nums."],
      ["ui-07", "Thiết kế Form nhập liệu & Validate tức thì", "Kiểm tra hợp lệ đầu vào ngay trên UI, giữ lại giá trị đang nhập và báo lỗi rõ từng trường."],
      ["ui-08", "Tối ưu Video nền & Canvas Animation", "Tự tạm dừng khi document.hidden, dùng requestAnimationFrame sạch sẽ và giải phóng tài nguyên khi đóng."],
      ["ui-09", "Việt hóa thuật ngữ giao diện tự nhiên", "Dịch ngắn gọn, nhất quán, giữ nguyên từ khóa kỹ thuật chuẩn và không chạm vùng code editor."],
      ["ui-10", "Rà soát thẩm mỹ & độ sắc nét UI (Polish)", "Kiểm tra căn lề, phân cấp chữ, khoảng trắng và loại bỏ chi tiết thừa trên màn hình."]
    ]
  },
  {
    id: "security",
    name: "Bảo mật & Audit",
    items: [
      ["sec-01", "Audit lỗ hổng XSS & HTML Injection", "Kiểm tra mọi điểm render chuỗi người dùng, áp dụng escapeHtml và loại bỏ eval/innerHTML thô."],
      ["sec-02", "Kiểm tra Path Traversal & File Upload", "Chuẩn hóa đường dẫn bằng path.resolve, kiểm tra prefix thư mục gốc và whitelist MIME/đuôi file."],
      ["sec-03", "Audit bảo mật Local HTTP / Loopback API", "Xác minh bind 127.0.0.1, Bearer token ngẫu nhiên và kiểm tra header Origin/Host chống CSRF."],
      ["sec-04", "Kiểm tra Command Injection trong Hook / CLI", "Loại bỏ nội suy chuỗi vào shell, truyền tham số qua biến môi trường hoặc mảng args tách biệt."],
      ["sec-05", "Đánh giá lưu trữ Secret & Hash cục bộ", "Không lưu mật khẩu/PIN dạng plaintext, dùng scrypt + salt ngẫu nhiên và timingSafeEqual."],
      ["sec-06", "Rà soát quyền hạn Electron / Preload / CSP", "Kiểm tra contextIsolation, nodeIntegration, webPreferences và bề mặt contextBridge."],
      ["sec-07", "Kiểm tra lộ thông tin nhạy cảm trong Log", "Đảm bảo token, khóa bí mật và dữ liệu riêng tư không bị ghi ra console hoặc tệp log."],
      ["sec-08", "Lập Threat Model cho tính năng mới", "Liệt kê tài sản cần bảo vệ, bề mặt tấn công, kịch bản lạm dụng và biện pháp giảm thiểu."],
      ["sec-09", "Kiểm tra tính toàn vẹn gói phân phối (Supply Chain)", "Xác minh SHA-256, kiểm tra dependency bằng 0 hoặc khóa phiên bản an toàn."],
      ["sec-10", "Viết bộ Test phủ định bảo mật (Negative Tests)", "Tạo test tự động xác nhận hệ thống chặn đúng request 401, path traversal và file độc hại."]
    ]
  },
  {
    id: "rea",
    name: "Dịch ngược REA",
    items: [
      ["rea-01", "Kiểm kê cấu trúc Archive / ASAR / APK", "Dùng inspect_artifact (summary) để lập bản đồ tệp, kiểm tra hash và phát hiện điểm bất thường."],
      ["rea-02", "Phân tích ứng dụng Electron / JS tĩnh", "Dùng analyze_javascript_application để khảo sát BrowserWindow, contextBridge, IPC và URL schemes."],
      ["rea-03", "Kiểm tra Electron Fuses & Hardening", "Dùng inspect_electron_fuses hoặc inspect_binary_hardening để ghi nhận trạng thái bảo vệ tĩnh."],
      ["rea-04", "Truy vết tính năng trong gói ứng dụng", "Dùng trace_application_feature từ một seed cụ thể (route, IPC, export) kèm Evidence ID."],
      ["rea-05", "Phân tích gói Android APK / DEX / JNI", "Dùng inspect_android_package, search_android_classes và inspect_android_jni_bindings."],
      ["rea-06", "Phân tích Binary Native PE / ELF / Mach-O", "Mở target bằng open_binary, dùng binary_overview, analyze_function và decompile có dẫn chứng."],
      ["rea-07", "So sánh 2 phiên bản ứng dụng (Diff)", "Dùng compare_application_versions hoặc compare_functions để xác định thay đổi cấu trúc/hành vi."],
      ["rea-08", "Phân tích bản ghi mạng HAR / SAZ / PCAP", "Dùng inspect_web_network_capture hoặc inspect_pcap_capture với detail summary trước khi phân trang."],
      ["rea-09", "Kiểm tra mức độ phơi nhiễm phát hành", "Dùng audit_release_exposure để rà soát cấu hình đóng gói, debug flag và dấu vết nhạy cảm."],
      ["rea-10", "Tổng hợp Evidence Ledger (Observed vs Unknown)", "Phân tách rạch ròi điều quan sát trực tiếp (kèm Evidence ID), suy luận và phạm vi chưa kiểm tra."]
    ]
  },
  {
    id: "performance",
    name: "Tối ưu Hiệu năng",
    items: [
      ["perf-01", "Đo & tối ưu thời gian khởi động / quét file", "Chuyển đọc tuần tự sang batch song song, giới hạn byte đọc đầu file và thêm cache TTL."],
      ["perf-02", "Giảm chiếm dụng GPU / CPU cho CSS & Canvas", "Loại bỏ selector đắt đỏ, giới hạn blur sống, tạm dừng animation/video khi tab ẩn."],
      ["perf-03", "Tối ưu Streaming Media & Cache HTTP", "Hỗ trợ Range 206 với chunk 64 KiB, đặt Cache-Control hợp lý và chống lưu trùng MD5."],
      ["perf-04", "Tối ưu tìm kiếm & phân trang danh sách lớn", "Đánh chỉ mục trước trong RAM, debounce ô tìm kiếm và phân trang 50 mục mỗi lần."],
      ["perf-05", "Giảm bộ nhớ Heap & tránh rò rỉ Event", "Thu hồi URL/buffer cũ, dọn listener và timer trong hàm teardown()."],
      ["perf-06", "Tối ưu Hook chạy dưới 150ms", "Tránh spawn nặng đồng bộ, dùng detached process cho tác vụ nền như TTS/audio."],
      ["perf-07", "Tối ưu đọc Log / JSONL kích thước lớn", "Giới hạn số file theo thời gian sửa đổi gần nhất, bỏ qua dòng lỗi mà không dừng toàn bộ."],
      ["perf-08", "Giảm kích thước Bundle & Zero Dependencies", "Loại bỏ thư viện thừa, tận dụng API chuẩn của Node.js v24 và trình duyệt hiện đại."],
      ["perf-09", "Kiểm tra Bottleneck I/O ổ đĩa", "Gộp thao tác ghi file atomic, tránh ghi cấu hình liên tục khi người dùng kéo thanh trượt."],
      ["perf-10", "Đặt ngưỡng ngân sách hiệu năng (Perf Budget)", "Định nghĩa ngưỡng ms/MB cụ thể và viết benchmark kiểm chứng trước/sau tối ưu."]
    ]
  },
  {
    id: "devops",
    name: "Kiểm thử & DevOps",
    items: [
      ["dev-01", "Viết bộ Unit Test theo chuẩn TDD (node:test)", "Viết test thất bại trước, cài đặt tối thiểu cho pass, giữ test cô lập bằng thư mục tạm."],
      ["dev-02", "Viết Integration Test đầu-cuối (E2E)", "Khởi động server trên port 0, kiểm tra toàn bộ luồng HTTP/SSE và đóng sạch tài nguyên."],
      ["dev-03", "Tự động hóa Script cài đặt & kiểm định Windows", "Viết script PowerShell 5.1 an toàn ($LASTEXITCODE, không dùng &&) và kiểm tra trước khi chạy."],
      ["dev-04", "Kiểm định Plugin Antigravity (agy validate)", "Đảm bảo plugin.json, sidecar.json, hooks.json, mcp_config.json pass agy plugin validate --strict."],
      ["dev-05", "Chuẩn hóa quy trình Git Commit & Changelog", "Chia commit nhỏ theo từng tính năng/phase, thông điệp rõ ràng và không đẩy file rác."],
      ["dev-06", "Thiết kế cơ chế Backup & Rollback an toàn", "Tạo snapshot cấu hình kèm SHA-256 checksum và khôi phục atomic khi người dùng cần."],
      ["dev-07", "Viết tài liệu hướng dẫn vận hành (Runbook)", "Ghi rõ lệnh cài đặt, cấu hình, xử lý sự cố thường gặp và cách gỡ bỏ sạch 100%."],
      ["dev-08", "Rà soát code trước khi hoàn tất (Code Review)", "Loại bỏ code trùng lặp, tách hàm nhỏ đơn nhiệm và kiểm tra xử lý lỗi biên."],
      ["dev-09", "Kiểm tra tương thích đa phiên bản Antigravity", "Đảm bảo thoái hóa êm (graceful degradation) khi thiếu cờ CDP hoặc thay đổi nhỏ ở host."],
      ["dev-10", "Tổng kết phiên làm việc & bàn giao ngữ cảnh", "Cập nhật session_log.md với bằng chứng test thực tế, quyết định ADR và bước kế tiếp."]
    ]
  }
];

const COMBO_PRESETS = [
  {
    id: "studio-full-rea",
    name: "Studio Full REA",
    description: "Toàn bộ sức mạnh điều tra REA + kiến trúc chuẩn mực",
    reaProfileId: "electron-js",
    formId: "rea-02",
    suggestedSkills: ["reverse-engineer-anything", "brainstorming", "systematic-debugging"],
    constraints: "Luôn trích dẫn Evidence ID, phân tách Observed / Inferred / Unknowns, không suy đoán."
  },
  {
    id: "code-senior",
    name: "Code Senior",
    description: "Phát triển tính năng sạch, TDD và không lặp logic",
    reaProfileId: "managed-runtimes",
    formId: "dev-01",
    suggestedSkills: ["test-driven-development", "writing-plans", "simplify-code"],
    constraints: "Viết test node:test trước, giữ hàm nhỏ gọn, không thêm thư viện ngoài."
  },
  {
    id: "web-ui",
    name: "Web UI",
    description: "Thiết kế giao diện Glassmorphism 60fps tinh tế",
    reaProfileId: "electron-js",
    formId: "ui-01",
    suggestedSkills: ["frontend-design", "ui-skills", "web-design-guidelines"],
    constraints: "0 selector :has() toàn cục, dùng biến CSS, escapeHtml mọi chuỗi hiển thị."
  },
  {
    id: "re-binary",
    name: "RE / Binary",
    description: "Phân tích nhị phân PE/ELF/APK và bằng chứng tĩnh",
    reaProfileId: "native-binary",
    formId: "rea-06",
    suggestedSkills: ["reverse-engineer-anything", "firmware-analyst"],
    constraints: "Chỉ phân tích tĩnh theo phạm vi được chọn, giữ nguyên giới hạn chưa kiểm tra."
  },
  {
    id: "security-audit",
    name: "Bảo mật",
    description: "Rà soát XSS, Path Traversal, Auth và Command Injection",
    reaProfileId: "network-signals",
    formId: "sec-08",
    suggestedSkills: ["security-auditor", "differential-review", "sharp-edges"],
    constraints: "Kiểm tra ranh giới loopback 127.0.0.1, Bearer token, và không đụng credential."
  },
  {
    id: "ram-optimizer",
    name: "Tối ưu RAM",
    description: "Giảm tiêu thụ RAM/GPU, batch song song và cache thông minh",
    reaProfileId: "data-containers",
    formId: "perf-02",
    suggestedSkills: ["performance-profiling", "performance-engineer"],
    constraints: "Tạm dừng animation/video khi ẩn, giải phóng listener và timer khi teardown."
  }
];

const ALL_FORMS = CATEGORY_TEMPLATES.flatMap((cat) =>
  cat.items.map(([id, title, template]) => ({
    id,
    categoryId: cat.id,
    categoryName: cat.name,
    title,
    template
  }))
);

export function listFormCategories() {
  return CATEGORY_TEMPLATES.map((c) => ({ id: c.id, name: c.name, count: c.items.length }));
}

export function listForms({ category = "" } = {}) {
  if (!category) return ALL_FORMS.map((f) => ({ ...f }));
  return ALL_FORMS.filter((f) => f.categoryId === category).map((f) => ({ ...f }));
}

export function getFormById(id) {
  const found = ALL_FORMS.find((f) => f.id === id);
  return found ? { ...found } : null;
}

export function listComboPresets() {
  return COMBO_PRESETS.map((p) => ({ ...p, suggestedSkills: [...p.suggestedSkills] }));
}
