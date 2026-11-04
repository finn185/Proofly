# Triển khai Proofly trên Railway (Full-stack Frontend & Backend)

Proofly hỗ trợ triển khai hoàn toàn trên **Railway** dưới dạng một container full-stack duy nhất phục vụ:
- **Frontend (SPA React Vite)**: Được build tối ưu hóa và phục vụ trực tiếp từ `dist/` (hỗ trợ SPA routing, asset caching bất biến, và security headers).
- **Backend Gateway & Collab API**: Xử lý trực tiếp các endpoint `/api/*` và reverse proxy gateway `/__proofly__/s/:id/` trên cùng origin, tránh hoàn toàn vấn đề CORS hay lệch phiên bản giữa FE & BE.

---

## 1. Chạy ở môi trường Local

Ở local, Proofly tích hợp sẵn gateway proxy trực tiếp vào Vite dev server:

```bash
# Cài đặt dependencies
npm install

# Chạy development server (cả frontend + proxy gateway cùng chạy tại 127.0.0.1:5173)
npm run dev
```

---

## 2. Triển khai trọn gói lên Railway (Frontend + Backend)

Toàn bộ ứng dụng được đóng gói qua multi-stage `Dockerfile`:
- **Stage 1 (builder)**: Chạy `npm run build` để biên dịch React SPA sang thư mục `dist/`.
- **Stage 2 (runner)**: Cài đặt production dependencies và khởi chạy `node server/index.mjs` với `dist/` đi kèm (chế độ `"fullstack"`).

### Các bước:
1. Đăng nhập [Railway](https://railway.com/) bằng tài khoản GitHub.
2. Chọn **New Project → Deploy from GitHub repo** và chọn repository **Proofly** (hoặc liên kết với service Proofly hiện có).
3. Railway tự động nhận diện `Dockerfile` và build full-stack container.
4. Cấu hình biến môi trường (tab **Variables** trên Railway):
   - `NODE_ENV`: `production`
   - `VITE_SUPABASE_URL`: URL dự án Supabase của bạn.
   - `VITE_SUPABASE_ANON_KEY`: Anon key của Supabase.
   - `PORT`: (Mặc định Railway tự cấp cổng, không cần gõ).
5. Trong phần **Settings → Networking**:
   - Nhấn **Generate Domain** để nhận domain công khai (ví dụ: `https://proofly-production.up.railway.app`).
6. Kiểm tra health check:
   Mở `https://<your-railway-app>.up.railway.app/healthz` trong trình duyệt. Phải trả về:
   ```json
   {"ok":true,"gateway":"proofly-preview-v1","mode":"fullstack"}
   ```
7. Mở `https://<your-railway-app>.up.railway.app/` để truy cập trực tiếp giao diện ứng dụng Proofly.

---

## 3. Tùy chọn tách rời Frontend (Cloudflare Pages) & Backend (Railway)

Nếu muốn tách riêng frontend tĩnh lên CDN Cloudflare Pages:
1. Triển khai backend lên Railway theo hướng dẫn ở trên.
2. Đăng nhập Cloudflare Dashboard → Workers & Pages → Connect to Git repo Proofly.
3. Build command: `npm run build`, Output directory: `dist`.
4. Biến môi trường trên Cloudflare Pages:
   - `VITE_GATEWAY_URL`: Domain của Railway Backend (ví dụ `https://proofly-production.up.railway.app`).
