import React, { useState } from 'react';
import {
  BookOpen,
  Mail,
  MapPin,
  Phone,
  Clock,
  ArrowUp,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { showToast } from './Toast';

export default function Footer({ settings, stats, onOpenPolicy }) {
  const [subEmail, setSubEmail] = useState('');

  const siteTitle = settings?.siteTitle || 'SmartLibrary';
  const siteSubtitle = settings?.siteSubtitle || 'Nhà Sách & Thư Viện Số';
  const address =
    settings?.address || '828 Sư Vạn Hạnh, Phường 13, Quận 10, TP. Hồ Chí Minh';
  const phone = settings?.contactPhone || '1900 6868';
  const email = settings?.contactEmail || 'hotro@smartlib.edu.vn';
  const openingHours = settings?.openingHours || 'Thứ 2 – Thứ 7 • 07:30 – 21:00';
  const totalBooks = stats?.totalBooks || 100;
  const totalCopies = stats?.totalCopies || 520;
  const onlineReaders = stats?.onlineReaders || 24;

  const handleSubscribe = (e) => {
    e.preventDefault();
    if (!subEmail.trim() || !subEmail.includes('@')) {
      showToast('Vui lòng nhập địa chỉ email hợp lệ.', 'warning', 2200);
      return;
    }
    showToast(`Đã đăng ký nhận bản tin sách mới cho ${subEmail.trim()}!`, 'success', 3000);
    setSubEmail('');
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer>
      {/* Red Newsletter Strip (Fahasa style) */}
      <div className="st-newsletter">
        <div className="st-container st-newsletter-inner">
          <h3>
            <Mail size={20} />
            ĐĂNG KÝ NHẬN BẢN TIN SÁCH MỚI &amp; ƯU ĐÃI MỖI TUẦN
          </h3>
          <form onSubmit={handleSubscribe}>
            <input
              type="email"
              placeholder="Nhập địa chỉ email của bạn..."
              value={subEmail}
              onChange={(e) => setSubEmail(e.target.value)}
              aria-label="Email đăng ký bản tin"
            />
            <button type="submit">
              <Send size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Đăng ký
            </button>
          </form>
        </div>
      </div>

      {/* Main White 4-Column Store Footer */}
      <div className="st-footer">
        <div className="st-container st-footer-grid">
          {/* Column 1: Brand & Contact */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div className="st-logo-mark" style={{ width: 38, height: 38 }}>
                <BookOpen size={20} />
              </div>
              <div>
                <div className="st-logo-title" style={{ fontSize: '1.2rem' }}>
                  {siteTitle}
                </div>
                <div className="st-logo-sub">{siteSubtitle}</div>
              </div>
            </div>

            <div className="st-footer-contact">
              <MapPin size={16} color="#c92127" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{address}</span>
            </div>
            <div className="st-footer-contact">
              <Phone size={15} color="#c92127" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>Hotline: <strong>{phone}</strong></span>
            </div>
            <div className="st-footer-contact">
              <Mail size={15} color="#c92127" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{email}</span>
            </div>
            <div className="st-footer-contact">
              <Clock size={15} color="#c92127" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{openingHours}</span>
            </div>

            <div className="st-footer-stats">
              <div>
                <b>{totalBooks}+</b>
                <span>Đầu sách</span>
              </div>
              <div>
                <b>{totalCopies}+</b>
                <span>Bản in</span>
              </div>
              <div>
                <b>{onlineReaders}</b>
                <span>Đang đọc</span>
              </div>
            </div>
          </div>

          {/* Column 2: Dịch vụ */}
          <div>
            <h4>Dịch vụ độc giả</h4>
            <ul>
              <li>
                <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('rules')}>
                  Nội quy &amp; Biểu phí mượn sách
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('hours')}>
                  Giờ mở cửa &amp; Vị trí quầy sách
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('privacy')}>
                  Chính sách bảo mật thông tin
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('faq')}>
                  Hướng dẫn mượn &amp; Gia hạn online
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Hỗ trợ */}
          <div>
            <h4>Hỗ trợ &amp; Chính sách</h4>
            <ul>
              <li>
                <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('faq')}>
                  Câu hỏi thường gặp (FAQ)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('rules')}>
                  Chính sách đổi trả &amp; Bồi hoàn
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('privacy')}>
                  Điều khoản sử dụng hệ thống
                </button>
              </li>
              <li>
                <button type="button" onClick={scrollToTop}>
                  <ArrowUp size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  Về đầu trang
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Payment & Verification */}
          <div>
            <h4>Thanh toán &amp; Chứng nhận</h4>
            <p style={{ margin: '0 0 8px', lineHeight: 1.55, color: '#666' }}>
              Hỗ trợ thanh toán phí mượn &amp; gia hạn tự động 24/7 qua mã QR ngân hàng.
            </p>
            <div className="st-pay-logos">
              <span style={{ color: '#0b74e5', borderColor: '#bfdbfe' }}>SePay VietQR</span>
              <span style={{ color: '#7c3aed', borderColor: '#ddd6fe' }}>TPBank 24/7</span>
              <span style={{ color: '#c92127', borderColor: '#fecaca' }}>VNPay</span>
              <span>Tiền mặt quầy</span>
            </div>

            {settings?.moitVerificationEnabled !== false && (
              <div
                style={{
                  marginTop: 14,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  color: '#065f46',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                <ShieldCheck size={18} color="#059669" />
                Hệ thống Thư viện Số xác thực an toàn
              </div>
            )}
          </div>
        </div>

        <div className="st-container st-footer-bottom">
          <span>
            © {new Date().getFullYear()} {siteTitle}. Hệ thống Quản lý &amp; Cho thuê Sách Trực tuyến.
          </span>
          <span>Phí mượn tiêu chuẩn: 2.000đ/ngày • Tối đa {settings?.maxBorrowLimit || 5} cuốn/độc giả</span>
        </div>
      </div>
    </footer>
  );
}
