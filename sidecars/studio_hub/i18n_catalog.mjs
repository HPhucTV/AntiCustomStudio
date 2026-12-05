const DEFAULT_GLOSSARY = {
  "New Conversation": "Cuộc trò chuyện mới",
  "Conversations": "Hội thoại",
  "Projects": "Dự án",
  "Plugins": "Plug-ins",
  "Automations": "Tự động hóa",
  "Customizations": "Tùy biến",
  "Settings": "Cài đặt",
  "Workspace": "Không gian làm việc",
  "View": "Hiển thị",
  "Window": "Cửa sổ",
  "File": "Tệp",
  "Edit": "Chỉnh sửa",
  "Help": "Trợ giúp",
  "Search": "Tìm kiếm",
  "Show More": "Xem thêm",
  "Show Less": "Thu gọn",
  "Downloads": "Tải xuống",
  "How can I help you today?": "Hôm nay tôi có thể giúp gì cho bạn?",
  "Ask anything": "Hỏi bất kỳ điều gì",
  "Thinking": "Đang suy nghĩ",
  "Planning": "Đang lập kế hoạch",
  "Executing": "Đang thực thi",
  "Completed": "Hoàn thành",
  "Canceled": "Đã hủy",
  "Failed": "Thất bại",
  "Approve": "Phê duyệt",
  "Deny": "Từ chối",
  "Always Allow": "Luôn cho phép",
  "Cancel": "Hủy bỏ",
  "Retry": "Thử lại",
  "Save": "Lưu lại",
  "Delete": "Xóa",
  "Close": "Đóng",
  "Open": "Mở",
  "Copy": "Sao chép",
  "Copied": "Đã sao chép",
  "Enable": "Bật",
  "Disable": "Tắt",
  "Enabled": "Đang bật",
  "Disabled": "Đang tắt",
  "Install": "Cài đặt",
  "Uninstall": "Gỡ bỏ",
  "Update": "Cập nhật",
  "Restart to Update": "Khởi động lại để cập nhật",
  "Marketplace": "Chợ Plugin",
  "Skills": "Kỹ năng (Skills)",
  "Rules": "Quy tắc (Rules)",
  "Hooks": "Vòng đời (Hooks)",
  "MCP Servers": "Máy chủ MCP",
  "Sidecars": "Bảng phụ (Sidecars)",
  "Context": "Ngữ cảnh",
  "Compact": "Nén ngữ cảnh",
  "Model": "Mô hình",
  "Fast": "Nhanh",
  "Auto": "Tự động"
};

export function getDefaultGlossary() {
  return { ...DEFAULT_GLOSSARY };
}

export function mergeGlossary(customTerms = {}) {
  const merged = getDefaultGlossary();
  if (customTerms && typeof customTerms === "object") {
    for (const [k, v] of Object.entries(customTerms)) {
      const key = String(k || "").trim();
      const val = String(v || "").trim();
      if (key && val) {
        merged[key] = val;
      }
    }
  }
  return merged;
}
