import React, { useState, useEffect } from 'react';
import {
  X,
  QrCode,
  CheckCircle2,
  BookOpen,
  Clock,
  Copy,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { getEbookAccess, rentEbook, checkSepayStatus } from '../services/api';
import { showToast } from './Toast';

export default function EbookRentModal({
  book,
  isOpen,
  onClose,
  onPaidSuccess,
  onOpenReader,
}) {
  const [access, setAccess] = useState(null);
  const [selectedDays, setSelectedDays] = useState(7);
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState(null);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    if (!isOpen || !book?.id) return;
    setOrder(null);
    setPaid(false);
    setSelectedDays(7);
    getEbookAccess(book.id)
      .then((info) => setAccess(info))
      .catch(() => {});
  }, [isOpen, book?.id]);

  // Auto-poll SePay payment status every 3s once QR is generated
  useEffect(() => {
    if (!isOpen || !order?.sepay?.transactionId || paid) return;
    const txId = order.sepay.transactionId;
    const timer = setInterval(async () => {
      try {
        const st = await checkSepayStatus(txId);
        if (st?.status === 'SUCCESS') {
          clearInterval(timer);
          setPaid(true);
          confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
          showToast('Thanh toán SePay thành công! Ebook đã được mở khóa trọn bộ!', 'success', 4500);
          if (onPaidSuccess) onPaidSuccess();
        }
      } catch {}
    }, 3000);
    return () => clearInterval(timer);
  }, [isOpen, order, paid, onPaidSuccess]);

  if (!isOpen || !book) return null;

  const base7d = Number(access?.ebookPrice7d || book.ebookPrice || 15000);
  const packages = [
    { days: 7, label: 'Gói 7 ngày', tag: 'Trải nghiệm', price: base7d },
    { days: 14, label: 'Gói 14 ngày', tag: 'Phổ biến nhất', price: Number(access?.ebookPrice14d || Math.round((base7d * 1.65) / 1000) * 1000) },
    { days: 30, label: 'Gói 30 ngày', tag: 'Tiết kiệm nhất', price: Number(access?.ebookPrice30d || Math.round((base7d * 2.8) / 1000) * 1000) },
  ];

  const activePkg = packages.find((p) => p.days === selectedDays) || packages[0];

  const handleCreateQr = async () => {
    setLoading(true);
    try {
      const res = await rentEbook(book.id, selectedDays);
      setOrder(res);
    } catch (err) {
      showToast(err.message || 'Không thể tạo mã thanh toán Ebook', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleManualCheck = async () => {
    if (!order?.sepay?.transactionId) return;
    try {
      const st = await checkSepayStatus(order.sepay.transactionId);
      if (st?.status === 'SUCCESS') {
        setPaid(true);
        confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
        showToast('Đã xác nhận thanh toán SePay! Mời bạn đọc Ebook ngay!', 'success', 4000);
        if (onPaidSuccess) onPaidSuccess();
      } else {
        showToast('Hệ thống chưa nhận được giao dịch. Nếu vừa chuyển khoản, vui lòng đợi 5–10 giây rồi kiểm tra lại.', 'info', 3000);
      }
    } catch {
      showToast('Không thể kiểm tra trạng thái lúc này.', 'warning');
    }
  };

  const copyText = (val, key) => {
    navigator.clipboard.writeText(String(val));
    setCopied(key);
    setTimeout(() => setCopied(''), 1800);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 170,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
      }}
      onClick={onClose}
    >
      <div
        className="modal-responsive-card animate-fade-in"
        style={{
          width: '100%',
          maxWidth: 540,
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          boxShadow: '0 24px 60px rgba(0,0,0,0.28)',
          color: 'var(--text-main)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(120deg, #b91c1c, #c92127 60%, #ea580c)',
            color: '#fff',
            padding: '16px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, opacity: 0.9, letterSpacing: '0.05em' }}>
              THUÊ EBOOK ĐỌC NGAY • SEPAY VIETQR 24/7
            </div>
            <h3 style={{ margin: '2px 0 0', fontSize: '1.08rem', fontWeight: 900 }}>{book.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: 'rgba(255,255,255,0.2)', color: '#fff', width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={17} />
          </button>
        </div>

        <div style={{ padding: 20 }}>
          {paid ? (
            <div style={{ textAlign: 'center', padding: '16px 8px' }}>
              <CheckCircle2 size={54} color="#10b981" style={{ marginBottom: 10 }} />
              <h3 style={{ margin: '0 0 6px', fontSize: '1.25rem', fontWeight: 900, color: 'var(--success-text)' }}>
                Mở khóa Ebook thành công!
              </h3>
              <p style={{ margin: '0 0 18px', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Bạn đã có toàn quyền đọc trọn bộ <strong>{access?.totalPages || 12} trang</strong> đến hết ngày{' '}
                <strong>{order?.dueDate}</strong>. Hệ thống tự lưu vị trí trang bạn đang đọc.
              </p>
              <button
                type="button"
                className="st-btn st-btn-red"
                style={{ width: '100%', padding: '12px 16px', fontSize: '0.95rem' }}
                onClick={() => {
                  onClose && onClose();
                  onOpenReader && onOpenReader(book);
                }}
              >
                <BookOpen size={18} /> Mở Đọc Ebook Ngay
              </button>
            </div>
          ) : !order ? (
            <>
              <div style={{ fontSize: '0.84rem', fontWeight: 800, marginBottom: 10, color: 'var(--text-main)' }}>
                Chọn gói thời gian đọc Ebook:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                {packages.map((pkg) => {
                  const active = selectedDays === pkg.days;
                  return (
                    <button
                      key={pkg.days}
                      type="button"
                      onClick={() => setSelectedDays(pkg.days)}
                      style={{
                        border: active ? '2px solid #ef4444' : '1px solid var(--border)',
                        background: active ? 'var(--primary-light)' : 'var(--bg-elevated)',
                        borderRadius: 12,
                        padding: '12px 8px',
                        cursor: 'pointer',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.68rem', fontWeight: 800, color: active ? '#ef4444' : 'var(--text-muted)' }}>
                        {pkg.tag}
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem', margin: '4px 0', color: 'var(--text-main)' }}>
                        {pkg.label}
                      </div>
                      <div style={{ fontWeight: 900, fontSize: '1.05rem', color: '#ef4444' }}>
                        {pkg.price.toLocaleString('vi-VN')}đ
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: '0.8rem',
                  color: 'var(--text-secondary)',
                  marginBottom: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={14} color="#c92127" />
                  <span>Đọc ngay sau khi quét mã VietQR (duyệt tự động 2–10 giây)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} color="#0b74e5" />
                  <span>Tự động lưu trang đang đọc • Hỗ trợ 3 chế độ Sáng / Sepia / Tối</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={14} color="#0f9d58" />
                  <span>Không giới hạn số lượt thuê cùng lúc • Hết hạn tự động đóng quyền</span>
                </div>
              </div>

              <button
                type="button"
                className="st-btn st-btn-red"
                disabled={loading}
                onClick={handleCreateQr}
                style={{ width: '100%', padding: '12px 16px', fontSize: '0.95rem' }}
              >
                <QrCode size={18} />
                {loading
                  ? 'Đang tạo mã VietQR SePay...'
                  : `Tạo mã VietQR thanh toán ${activePkg.price.toLocaleString('vi-VN')}đ`}
              </button>
            </>
          ) : (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
                Quét mã QR bằng ứng dụng ngân hàng để mở khóa Ebook <strong>{order.days} ngày</strong>:
              </div>

              <div
                style={{
                  display: 'inline-block',
                  padding: 10,
                  borderRadius: 12,
                  border: '2px solid #fecaca',
                  background: '#fff',
                  marginBottom: 12,
                }}
              >
                <img
                  src={order.sepay?.qrUrl}
                  alt="VietQR SePay"
                  style={{ width: 220, height: 220, objectFit: 'contain', display: 'block' }}
                />
              </div>

              <div
                style={{
                  textAlign: 'left',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: '0.82rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  marginBottom: 14,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Ngân hàng:</span>
                  <strong style={{ color: 'var(--text-main)' }}>{order.sepay?.bankCode} • {order.sepay?.accountName}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Số tài khoản:</span>
                  <button
                    type="button"
                    onClick={() => copyText(order.sepay?.accountNumber, 'acc')}
                    style={{ border: 'none', background: 'none', fontWeight: 800, cursor: 'pointer', color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    {order.sepay?.accountNumber} <Copy size={13} color="#ef4444" />
                    {copied === 'acc' && <span style={{ color: '#10b981', fontSize: '0.7rem' }}>Đã copy</span>}
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Số tiền:</span>
                  <strong style={{ color: '#ef4444', fontSize: '0.95rem' }}>
                    {Number(order.amount || 0).toLocaleString('vi-VN')}đ
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Nội dung CK (bắt buộc):</span>
                  <button
                    type="button"
                    onClick={() => copyText(order.sepay?.paymentCode, 'code')}
                    style={{ border: 'none', background: 'var(--primary-light)', color: 'var(--primary-text)', fontWeight: 900, padding: '2px 8px', borderRadius: 6, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    {order.sepay?.paymentCode} <Copy size={12} />
                    {copied === 'code' && <span style={{ color: '#10b981', fontSize: '0.7rem' }}>OK</span>}
                  </button>
                </div>
              </div>

              <div style={{ fontSize: '0.76rem', color: 'var(--info-text)', fontWeight: 700, marginBottom: 12 }}>
                Hệ thống đang tự động lắng nghe giao dịch SePay mỗi 3 giây...
              </div>

              <button
                type="button"
                className="st-btn st-btn-outline"
                style={{ width: '100%' }}
                onClick={handleManualCheck}
              >
                <RefreshCw size={15} /> Tôi đã chuyển khoản — Kiểm tra ngay
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

