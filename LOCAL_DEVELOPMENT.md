# Chạy frontend và API local

1. Chạy backend tại `C:\Users\hohai\Desktop\DACN\Text-sql`:
   ```powershell
   .\.venv\Scripts\Activate.ps1
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
2. Chạy frontend tại `C:\Users\hohai\Desktop\DACN\Frontend`:
   ```powershell
   npm install
   npm run dev
   ```
3. Mở địa chỉ Vite (mặc định `http://localhost:8443`). Vite chuyển tiếp `/api` và `/health` tới `http://localhost:8000`, nên trình duyệt dùng cùng origin và không cần CORS.

Hợp đồng đăng nhập: `POST /api/v1/auth/login` với `{ "username", "password" }`; trả `access_token`, `token_type: "bearer"`, `expires_in` (giây). Frontend gọi tiếp `GET /api/v1/auth/me` bằng `Authorization: Bearer <token>` và chỉ đăng nhập sau khi tải được profile cùng permissions. Token nằm trong `sessionStorage` và được xóa khi đăng xuất hoặc API trả `401`; hết hạn mặc định sau 480 phút (`JWT_ACCESS_TOKEN_EXPIRE_MINUTES`). Lỗi API dùng `{ "error": { "code", "message" } }`; lỗi xác thực đầu vào có thêm `details`. Có thể đặt `VITE_API_BASE_URL` cho API origin đã cấu hình CORS, hoặc `API_PROXY_TARGET` để đổi đích proxy.

Không có đăng nhập giả lập trong frontend. Database local cần migration `database/migrations/02_rbac_migration.sql` và tài khoản do `scripts/seed_demo_accounts.py` tạo; có thể dùng `staff_demo` / `staff@123`, `manager_demo` / `manager@123`, hoặc `admin_demo` / `admin@123`. Form đăng ký hiện thông báo chưa khả dụng và không tạo tài khoản.
