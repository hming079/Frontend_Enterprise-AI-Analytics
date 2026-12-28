# Chạy frontend và API local

## Khởi động backend bằng Docker

Từ thư mục `Text-sql`, khởi động các dịch vụ:

```powershell
docker compose up -d --build
```

Áp dụng migration và seed tài khoản theo hướng dẫn trong `Text-sql/README.md` trước khi đăng nhập. API được publish tại `http://localhost:8000`. Kiểm tra backend tại `http://localhost:8000/health` và mở Swagger tại `http://localhost:8000/docs`.

## Khởi động frontend

Từ thư mục `Frontend`, tạo `.env` từ `.env.example` nếu chưa có. Cấu hình:

```dotenv
VITE_API_BASE_URL=
API_PROXY_TARGET=http://localhost:8000
```

Sau đó chạy:

```powershell
npm install
npm run dev
```

Mở `http://localhost:8443`. Vite chuyển tiếp `/api` và `/health` sang backend ở cổng 8000. Giữ `VITE_API_BASE_URL` trống để trình duyệt gọi cùng origin qua proxy. Nếu trỏ biến này trực tiếp tới `http://localhost:8000`, backend cần cấu hình CORS tương ứng.

## Đăng nhập

Frontend gửi `POST /api/v1/auth/login` với `{ "username": "...", "password": "..." }`, sau đó lấy hồ sơ bằng `GET /api/v1/auth/me` kèm bearer token. Token được lưu trong `sessionStorage` và bị xóa khi đăng xuất hoặc API trả `401`.

Login dùng tài khoản trong `knowledge-db`. Text-to-SQL kiểm tra user và quyền trong `business-db`, nên chạy cả `scripts/auth/seed_rag_accounts.py` và `scripts/auth/seed_txt_accounts.py` theo README backend. Hai bản ghi cùng username cần có cùng `user_id`, đặc biệt khi dùng lại database volume cũ.

Tài khoản demo mặc định là `staff_demo` / `StaffDemo!2026`, `manager_demo` / `ManagerDemo!2026`, và `admin_demo` / `AdminDemo!2026`. Biến `DEMO_STAFF_PASSWORD`, `DEMO_MANAGER_PASSWORD`, và `DEMO_ADMIN_PASSWORD` có thể thay các mật khẩu này.

Form đăng ký hiện chưa tạo tài khoản.
