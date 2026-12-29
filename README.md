# OfficeX — Free, Offline-First Scientific Office & SecVault

**OfficeX** là bộ công cụ văn phòng khoa học **miễn phí 100%, chạy hoàn toàn Offline trên trình duyệt / Desktop / Mobile**, tối ưu cho **LaTeX/KaTeX 60fps**, dán bảo toàn định dạng từ **NotebookLM / Word / Google Docs**, vẽ đồ thị khoa học **SVG 600-DPI**, quản lý trích dẫn **DOI / BibTeX**, và **SecVault (Két Mật Khẩu & Sổ Tay Bảo Mật AES-256-GCM + 2FA TOTP)**.

## ✨ Tính năng nổi bật (100% Client-Side Offline)
- **KaTeX 60fps Incremental Cache**: Biên dịch gia tăng `< 2ms` khi sửa tài liệu dài, đồng bộ 2 chiều Soạn ↔ Xem chuẩn từng dòng (`data-line`).
- **AI-to-Print Smart Paste**: Dán từ NotebookLM, ChatGPT, Google Docs, Word giữ nguyên bảng, in đậm, công thức LaTeX và độ rộng cột.
- **Xuất bản Khoa học**: Tra cứu **DOI 1-Click** (CrossRef API $\to$ ISO 690 / IEEE / APA 7), tự đánh số Hình/Bảng/Định lý (`\label`/`\ref`), đồ thị 2D `plot2d` & sơ đồ `mermaid` Vector SVG.
- **Aegis SecVault (AES-256-GCM Zero-Knowledge)**: Quản lý tài khoản/mật khẩu phân cấp **SSO Cha–Con (AD/Google)**, **OU**, **Độ ưu tiên P0–P3**, **Nhật ký lịch sử thay đổi**, **Đính kèm ảnh QR 2FA**, **Cảnh báo hạn dùng/yếu/trùng lặp** và **Cổng 2FA TOTP (RFC 6238)**.
- **Cài thành App Độc Lập (PWA)**: Chạy như ứng dụng riêng trên Windows, macOS, Android, iOS ngay cả khi mất mạng.

## 🚀 Chạy cục bộ (1 phút)
```bash
npm install
npm run dev
```

## ☁️ Tự động triển khai miễn phí \$0/tháng lên Cloudflare Pages
1. Vào [dash.cloudflare.com](https://dash.cloudflare.com) $\to$ **Workers & Pages** $\to$ **Create** $\to$ **Pages** $\to$ **Connect to Git** $\to$ chọn repo này (`officex`).
2. Cấu hình build:
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. *(Hoặc dùng GitHub Actions có sẵn trong `.github/workflows/deploy-cloudflare.yml` bằng cách thêm 2 Secrets: `CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID`).*

## 🧩 Nhúng vào bất kỳ Website / Blog / LMS nào (1 dòng HTML)
```html
<iframe
  src="https://office.dehoc.vn/officex/embed"
  style="width:100%; height:90vh; border:none; border-radius:12px;"
  allow="clipboard-read; clipboard-write"
></iframe>
```

## 📄 Giấy phép
[MIT License](./LICENSE) — Miễn phí tự do sử dụng, học tập, nghiên cứu và tích hợp cho mọi người!
