const LOCK_LAYOUTS = [
  {
    id: "cyberpunk-hud",
    name: "Cyberpunk HUD",
    description: "Khung vát góc HUD, lưới neon và tia quét công nghệ",
    accent: "#38bdf8",
    cardStyle: "hud"
  },
  {
    id: "macos-frosted",
    name: "MacOS Frosted Glass",
    description: "Kính mờ trung tâm trong suốt, viền ánh sáng tinh gọn",
    accent: "#ec4899",
    cardStyle: "frosted"
  },
  {
    id: "split-studio-pro",
    name: "Split Studio Pro (2 Cột)",
    description: "Cột trái đồng hồ lớn + trạng thái, cột phải khung đăng nhập",
    accent: "#60a5fa",
    cardStyle: "split"
  },
  {
    id: "terminal-tty",
    name: "Terminal TTY / Dev Console",
    description: "Giao diện dòng lệnh lập trình viên monospace sắc nét",
    accent: "#22c55e",
    cardStyle: "terminal"
  },
  {
    id: "minimal-obsidian",
    name: "Minimal Obsidian",
    description: "Tối giản siêu sạch, tập trung vào đồng hồ & nút mở khóa",
    accent: "#e2e8f0",
    cardStyle: "minimal"
  },
  {
    id: "aurora-mesh",
    name: "Aurora Mesh",
    description: "Nền chuyển sắc cực quang chuyển động mượt mà",
    accent: "#34d399",
    cardStyle: "aurora"
  },
  {
    id: "tokyo-neon-grid",
    name: "Tokyo Neon Grid",
    description: "Lưới phối cảnh neon retro-cyber tím hồng",
    accent: "#c084fc",
    cardStyle: "tokyo"
  },
  {
    id: "github-theme-sync",
    name: "Đồng bộ Theme chính",
    description: "Tự động đồng bộ bảng màu từ chủ đề Studio đang kích hoạt",
    accent: "#60a5fa",
    cardStyle: "sync"
  }
];

const FX_TYPES = [
  { id: "neon_rain", name: "Mưa Neon (Neon Rain)" },
  { id: "particles", name: "Hạt Tinh Vân (Nebula Particles)" },
  { id: "aurora", name: "Sóng Cực Quang (Aurora Waves)" },
  { id: "matrix", name: "Ma Trận Mã (Code Matrix)" },
  { id: "none", name: "Tắt hiệu ứng hạt (Tiết kiệm GPU)" }
];

export function listLockLayouts() {
  return LOCK_LAYOUTS.map((item) => ({ ...item }));
}

export function listFxTypes() {
  return FX_TYPES.map((item) => ({ ...item }));
}
