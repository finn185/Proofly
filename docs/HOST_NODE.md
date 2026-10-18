# Triển khai Proofly: Railway (Backend) & Cloudflare Pages (Frontend)

Tài liệu này hướng dẫn chạy Proofly ở môi trường Local cũng như triển khai lên web với mô hình:
- **Backend (Gateway Proxy)**: Chạy trên [Railway](https://railway.app/)
- **Frontend (SPA React Vite)**: Chạy trên [Cloudflare Pages](https://pages.cloudflare.com/)

---

## 1. Chạy ở môi trường Local

Ở local, Proofly tích hợp sẵn gateway proxy trực tiếp vào Vite dev server:

```bash
# Cài đặt dependencies
npm install

# Chạy development server (cả frontend + proxy gateway cùng chạy tại 127.0.0.1:5173)
npm run dev
```

Không cần bất kỳ cấu hình môi trường nào khi chạy local!

---

## 2. Triển khai Backend lên Railway

Backend chạy Node.js proxy gateway nhận các request `/api/preview-sessions` và `/__proofly__/s/:id/`.

### Các bước:
1. Đăng nhập [Railway](https://railway.app/) bằng tài khoản GitHub.
2. Chọn **New Project → Deploy from GitHub repo** và chọn repository **Proofly**.
3. Railway tự động nhận diện `Dockerfile` hoặc `package.json` và cấu hình theo `railway.json`.
4. Trong phần **Settings → Networking**:
   - Nhấn **Generate Domain** để nhận domain công khai (ví dụ: `https://proofly-production.up.railway.app`).
5. Cấu hình biến môi trường (tab **Variables**):
   - `PORT`: Mặc định Railway tự cấp (hoặc `3000`).
   - `NODE_ENV`: `production`
   - `PROOFLY_PUBLIC_ORIGIN`: (Tùy chọn) Domain HTTPS của Railway, ví dụ `https://proofly-production.up.railway.app`. Nếu không điền, server sẽ tự động nhận diện từ `RAILWAY_PUBLIC_DOMAIN`.
   - `PROOFLY_ALLOWED_ORIGINS`: (Tùy chọn) Domain frontend Cloudflare Pages của bạn, ví dụ `https://proofly.pages.dev` (hoặc để mặc định, hệ thống tự động cho phép mọi domain `*.pages.dev` và HTTPS hợp lệ).
6. Kiểm tra health check:
   Mở `https://<your-railway-app>.up.railway.app/healthz` trong trình duyệt. Phải trả về:
   ```json
   {"ok":true,"gateway":"proofly-preview-v1"}
   ```

---

## 3. Triển khai Frontend lên Cloudflare Pages

Frontend là ứng dụng React SPA Vite tĩnh, được phân phối toàn cầu qua mạng CDN của Cloudflare Pages.

### Các bước:
1. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com/) → Vào mục **Workers & Pages**.
2. Chọn **Create application → Pages → Connect to Git**.
3. Chọn repository **Proofly** và cấu hình build:
   - **Framework preset**: `Vite` (hoặc `None`)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Node.js version**: `22` (thêm biến môi trường `NODE_VERSION=22` nếu cần)
4. Cấu hình biến môi trường trong phần **Environment variables**:
   - `VITE_GATEWAY_URL`: URL backend Railway ở bước trên, ví dụ `https://proofly-production.up.railway.app` (không có dấu `/` ở cuối).
5. Nhấn **Save and Deploy**.
6. Cloudflare Pages sẽ build và tạo domain (ví dụ `https://proofly.pages.dev`).
   - Tệp `public/_redirects` (`/* /index.html 200`) đã được cấu hình sẵn để hỗ trợ SPA deep linking khi reload trang.

---

## 4. Chạy full-stack trên 1 server Node (Tùy chọn)

Nếu muốn chạy cả frontend và gateway trên cùng 1 server Node hoặc Docker container:

```bash
npm ci
npm run build
npm start
```

Server sẽ phục vụ cả các file tĩnh từ thư mục `dist/` và xử lý gateway proxy tại cổng cấu hình (`PORT=3000`).
