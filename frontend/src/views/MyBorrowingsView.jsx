import React, { useState, useEffect } from 'react';
import {
  BookMarked,
  Calendar,
  AlertTriangle,
  RefreshCw,
  CreditCard,
  CheckCircle2,
  QrCode,
  Clock,
  MapPin,
  Download,
  BookOpen,
  Tablet,
  Eye,
  X,
  Copy,
  Printer,
} from 'lucide-react';
import { graphqlQuery } from '../services/api';
import { GET_MY_BORROWINGS, RENEW_BORROW } from '../services/graphqlQueries';
import { showToast } from '../components/Toast';

const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=300&auto=format&fit=crop&q=80';

export default function MyBorrowingsView({ user, onPayFine, onReadEbook }) {
  const [borrowings, setBorrowings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedSlip, setSelectedSlip] = useState(null);

  useEffect(() => {
    loadMyBorrowings();
  }, []);

  const loadMyBorrowings = async () => {
    setLoading(true);
    try {
      const data = await graphqlQuery(GET_MY_BORROWINGS);
      setBorrowings(data.myBorrowRecords || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRenew = async (recordId) => {
    try {
      await graphqlQuery(RENEW_BORROW, { recordId, extraDays: 7 });
      setActionMessage('Gia hạn sách thêm 7 ngày thành công!');
      showToast('Đã gia hạn sách thêm 7 ngày!', 'success');
      setTimeout(() => setActionMessage(''), 3000);
      loadMyBorrowings();
    } catch (err) {
      showToast(err.message || 'Không thể gia hạn sách', 'error');
    }
  };

  const handleExportCSV = () => {
    if (!borrowings || borrowings.length === 0) {
      showToast('Chưa có dữ liệu phiếu mượn để xuất file', 'warning');
      return;
    }
    const headers = [
      'Mã Phiếu',
      'Tên Sách',
      'Vị Trí Kệ',
      'Ngày Mượn',
      'Hạn Trả',
      'Ngày Trả Thực Tế',
      'Trạng Thái',
      'Phí Phạt (VNĐ)',
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = borrowings.map((rec) => [
      rec.borrowCode || `PM-${rec.id}`,
      rec.book?.title || 'Tài liệu',
      rec.book?.shelfLocation || 'A-01',
      rec.borrowDate || '',
      rec.dueDate || '',
      rec.returnDate || 'Chưa trả',
      rec.status,
      rec.fineAmount || 0,
    ]);
    const csvContent =
      '\uFEFF' +
      [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `don-muon-sach-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Đã xuất lịch sử mượn sách ra file CSV!', 'success');
  };

  const isRecordOverdue = (rec) =>
    rec.status === 'OVERDUE' ||
    (rec.status === 'BORROWED' && rec.dueDate && new Date(rec.dueDate) < new Date());

  const getDueMetrics = (rec) => {
    if (!rec.dueDate) return { pct: 30, color: '#0f9d58', label: 'Đang mượn' };
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const due = new Date(rec.dueDate);
    due.setHours(0, 0, 0, 0);
    const start = rec.borrowDate
      ? new Date(rec.borrowDate)
      : new Date(now.getTime() - 7 * 86400000);
    start.setHours(0, 0, 0, 0);
    const total = Math.max(1, Math.round((due - start) / 86400000));
    const left = Math.round((due - now) / 86400000);
    const pct = Math.min(100, Math.max(8, Math.round(((total - left) / total) * 100)));
    if (left < 0 || rec.status === 'OVERDUE') {
      return { pct: 100, color: '#c92127', label: `Quá hạn ${Math.abs(left)} ngày` };
    }
    if (left <= 3) {
      return { pct: Math.max(75, pct), color: '#d97706', label: left === 0 ? 'Hạn trả hôm nay' : `Còn ${left} ngày` };
    }
    return { pct, color: '#0f9d58', label: `Còn ${left} ngày` };
  };

  const activeCount = borrowings.filter((r) => r.status === 'BORROWED' || r.status === 'PENDING').length;
  const ebookCount = borrowings.filter((r) => r.borrowType === 'EBOOK').length;
  const overdueCount = borrowings.filter(isRecordOverdue).length;
  const returnedCount = borrowings.filter((r) => r.status === 'RETURNED').length;
  const totalFines = borrowings.reduce((sum, r) => sum + Number(r.fineAmount || 0), 0);

  const filteredList = borrowings.filter((rec) => {
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'EBOOK') return rec.borrowType === 'EBOOK';
    if (statusFilter === 'ACTIVE') return rec.status === 'BORROWED' || rec.status === 'PENDING';
    if (statusFilter === 'OVERDUE') return isRecordOverdue(rec);
    if (statusFilter === 'RETURNED') return rec.status === 'RETURNED';
    return true;
  });

  const statusMeta = (rec) => {
    if (isRecordOverdue(rec)) return { label: 'Quá hạn', bg: '#fef2f2', color: '#c92127' };
    if (rec.status === 'PENDING') return { label: 'Chờ thanh toán / duyệt', bg: '#fff7ed', color: '#c2410c' };
    if (rec.status === 'BORROWED') return { label: 'Đang mượn', bg: '#eff6ff', color: '#0b74e5' };
    if (rec.status === 'RETURNED') return { label: 'Đã hoàn trả', bg: '#ecfdf5', color: '#0f9d58' };
    return { label: rec.status, bg: '#f3f4f6', color: '#555' };
  };

  return (
    <div className="st-page">
      <div className="st-container">
        {/* Header Banner */}
        <div
          className="st-cat-banner"
          style={{ background: 'linear-gradient(110deg, #b91c1c, #dc2626 55%, #f97316)' }}
        >
          <div>
            <h1>Đơn Mượn Sách &amp; Thanh Toán</h1>
            <p>
              Xin chào <strong>{user?.fullName || user?.email}</strong> • Quản lý phiếu mượn, gia hạn online &amp; thanh toán SePay VietQR 24/7.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="st-btn"
              style={{ background: '#fff', color: '#c92127' }}
              onClick={handleExportCSV}
            >
              <Download size={15} /> Xuất CSV
            </button>
            <button
              type="button"
              className="st-btn"
              style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}
              onClick={loadMyBorrowings}
            >
              <RefreshCw size={15} /> Làm mới
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="st-services" style={{ marginBottom: 14 }}>
          <div className="st-service">
            <div className="ico" style={{ background: '#eff6ff', color: '#0b74e5' }}>
              <BookMarked size={20} />
            </div>
            <div>
              <b>{activeCount} phiếu</b>
              <span>Đang mượn / Chờ duyệt</span>
            </div>
          </div>
          <div className="st-service">
            <div className="ico" style={{ background: '#fef2f2', color: '#c92127' }}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <b>{overdueCount} phiếu</b>
              <span>Cần gia hạn / Quá hạn</span>
            </div>
          </div>
          <div className="st-service">
            <div className="ico" style={{ background: '#ecfdf5', color: '#0f9d58' }}>
              <CheckCircle2 size={20} />
            </div>
            <div>
              <b>{returnedCount} cuốn</b>
              <span>Đã hoàn trả thành công</span>
            </div>
          </div>
          <div className="st-service">
            <div className="ico" style={{ background: '#fff7ed', color: '#ea580c' }}>
              <CreditCard size={20} />
            </div>
            <div>
              <b>{totalFines.toLocaleString('vi-VN')}đ</b>
              <span>Tổng phí phát sinh</span>
            </div>
          </div>
        </div>

        {actionMessage && (
          <div
            style={{
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#065f46',
              padding: '10px 14px',
              borderRadius: 10,
              marginBottom: 12,
              fontWeight: 700,
              fontSize: '0.88rem',
            }}
          >
            {actionMessage}
          </div>
        )}

        {/* Order Status Tabs */}
        <div className="st-sortbar">
          <div className="st-tabs">
            {[
              { id: 'ALL', label: `Tất cả (${borrowings.length})` },
              { id: 'EBOOK', label: `Tủ Ebook (${ebookCount})` },
              { id: 'ACTIVE', label: `Đang mượn (${activeCount})` },
              { id: 'OVERDUE', label: `Quá hạn (${overdueCount})` },
              { id: 'RETURNED', label: `Đã trả (${returnedCount})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`st-tab ${statusFilter === t.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Order Cards List */}
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="st-skel" style={{ height: 130 }} />
            ))}
          </div>
        ) : filteredList.length === 0 ? (
          <div className="st-empty">
            <BookOpen size={44} color="#ccc" />
            <h3>Chưa có phiếu mượn nào ở mục này</h3>
            <p>Hãy ghé Kho sách để chọn những cuốn sách yêu thích với phí thuê chỉ 2.000đ/ngày.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredList.map((rec) => {
              const st = statusMeta(rec);
              const due = getDueMetrics(rec);
              const isEbook = rec.borrowType === 'EBOOK';
              const needsPay =
                rec.status === 'PENDING' ||
                isRecordOverdue(rec) ||
                Number(rec.fineAmount || 0) > 0;
              const computePayAmount = () => {
                if (Number(rec.fineAmount || 0) > 0) return Number(rec.fineAmount);
                if (isEbook) return Number(rec.book?.ebookPrice || 15000);
                if (rec.borrowDate && rec.dueDate) {
                  const d = Math.max(
                    1,
                    Math.round((new Date(rec.dueDate) - new Date(rec.borrowDate)) / 86400000)
                  );
                  return d * 2000;
                }
                return 28000;
              };
              const payAmt = computePayAmount();

              const canReadEbookDirectly =
                isEbook && rec.status === 'BORROWED' && !isRecordOverdue(rec) && onReadEbook;

              return (
                <div
                  key={rec.id}
                  className="st-card"
                  style={{ padding: 16, cursor: 'pointer', transition: 'box-shadow 150ms ease' }}
                  onClick={() => {
                    if (canReadEbookDirectly) onReadEbook(rec.book);
                    else if (!isEbook) setSelectedSlip(rec);
                  }}
                  title={
                    canReadEbookDirectly
                      ? 'Bấm để mở đọc Ebook ngay'
                      : isEbook
                      ? 'Thanh toán SePay để mở khóa đọc Ebook ngay'
                      : 'Bấm để xem chi tiết phiếu & mã QR nhận sách'
                  }
                >
                  {/* Order Top Row */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      paddingBottom: 10,
                      marginBottom: 12,
                      borderBottom: '1px solid var(--border)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.84rem', flexWrap: 'wrap' }}>
                      <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>
                        #{rec.borrowCode || `PM-${rec.id}`}
                      </strong>
                      {isEbook ? (
                        <span
                          style={{
                            background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                            color: '#fff',
                            fontWeight: 800,
                            fontSize: '0.7rem',
                            padding: '2px 8px',
                            borderRadius: 999,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Tablet size={11} /> EBOOK PDF
                        </span>
                      ) : (
                        rec.book?.shelfLocation && (
                          <span style={{ color: '#777', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <MapPin size={13} /> {rec.book.shelfLocation}
                          </span>
                        )
                      )}
                      {isEbook && rec.status === 'BORROWED' && (
                        <span
                          style={{
                            background: '#eef2ff',
                            color: '#4338ca',
                            fontWeight: 700,
                            fontSize: '0.74rem',
                            padding: '2px 8px',
                            borderRadius: 999,
                          }}
                        >
                          Đang đọc trang {rec.lastReadPage || 1}
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        background: st.bg,
                        color: st.color,
                        fontWeight: 800,
                        fontSize: '0.76rem',
                        padding: '4px 10px',
                        borderRadius: 999,
                      }}
                    >
                      {st.label}
                    </span>
                  </div>

                  {/* Order Body */}
                  <div
                    style={{
                      display: 'flex',
                      gap: 16,
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                    }}
                  >
                    <img
                      src={rec.book?.coverImage || FALLBACK_COVER}
                      alt={rec.book?.title}
                      style={{
                        width: 68,
                        height: 94,
                        objectFit: 'cover',
                        borderRadius: 6,
                        boxShadow: '2px 3px 10px rgba(0,0,0,0.14)',
                        flexShrink: 0,
                      }}
                    />

                    <div style={{ flex: 1, minWidth: 220 }}>
                      <h3 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                        {rec.book?.title || 'Tài liệu thư viện'}
                      </h3>
                      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={13} /> Mượn: <b>{rec.borrowDate || '—'}</b>
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={13} /> Hạn trả: <b>{rec.dueDate || '—'}</b>
                        </span>
                        {rec.returnDate && (
                          <span style={{ color: '#0f9d58', fontWeight: 700 }}>
                            Đã trả: {rec.returnDate}
                          </span>
                        )}
                      </div>

                      {rec.notes && (
                        <div style={{ marginTop: 6, fontSize: '0.8rem', color: '#777' }}>
                          Ghi chú: {rec.notes}
                        </div>
                      )}

                      {rec.status !== 'RETURNED' && (
                        <div style={{ marginTop: 10, maxWidth: 360 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: 4 }}>
                            <span style={{ color: 'var(--text-muted)' }}>Tiến độ hạn mượn</span>
                            <strong style={{ color: due.color }}>{due.label}</strong>
                          </div>
                          <div style={{ height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                            <div style={{ width: `${due.pct}%`, height: '100%', background: due.color, borderRadius: 999 }} />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Action Buttons */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        alignItems: 'flex-end',
                        minWidth: 170,
                      }}
                    >
                      {Number(rec.fineAmount || 0) > 0 && (
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.72rem', color: '#777' }}>Phí phạt quá hạn</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#c92127' }}>
                            {Number(rec.fineAmount).toLocaleString('vi-VN')}đ
                          </div>
                        </div>
                      )}

                      <div
                        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isEbook && (
                          <button
                            type="button"
                            className="st-btn st-btn-outline"
                            style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                            onClick={() => setSelectedSlip(rec)}
                            title="Xem chi tiết phiếu & mã QR nhận sách tại quầy"
                          >
                            <Eye size={14} /> Chi tiết phiếu
                          </button>
                        )}
                        {isEbook && rec.status === 'BORROWED' && !isRecordOverdue(rec) && onReadEbook && (
                          <button
                            type="button"
                            onClick={() => onReadEbook(rec.book)}
                            style={{
                              padding: '8px 14px',
                              fontSize: '0.82rem',
                              fontWeight: 800,
                              borderRadius: 8,
                              border: 'none',
                              background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                              color: '#fff',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
                            }}
                          >
                            <BookOpen size={14} /> Đọc Ebook ngay
                          </button>
                        )}
                        {rec.status === 'BORROWED' && !isRecordOverdue(rec) && !isEbook && onPayFine && (
                          <button
                            type="button"
                            className="st-btn st-btn-outline"
                            style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                            onClick={() => onPayFine(rec, 14000)}
                            title="Thanh toán 14.000đ qua SePay VietQR để tự động cộng thêm 7 ngày"
                          >
                            <RefreshCw size={14} /> Gia hạn +7 ngày (14.000đ)
                          </button>
                        )}
                        {needsPay && onPayFine && (
                          <button
                            type="button"
                            className="st-btn st-btn-red"
                            style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                            onClick={() => onPayFine(rec, payAmt)}
                          >
                            <QrCode size={14} /> Thanh toán SePay
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Customer Borrow Slip Detail & Pickup QR Modal */}
      {selectedSlip && (() => {
        const slip = selectedSlip;
        const slipIsEbook = slip.borrowType === 'EBOOK';
        const slipMeta = statusMeta(slip);
        const slipCode = slip.borrowCode || `PM-${slip.id}`;
        const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=8&data=${encodeURIComponent(slipCode)}`;
        return (
          <div
            onClick={() => setSelectedSlip(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 140,
              background: 'rgba(15, 23, 42, 0.72)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 500,
                maxHeight: '92vh',
                overflowY: 'auto',
                background: 'var(--bg-card)',
                color: 'var(--text-main)',
                borderRadius: 18,
                border: '1px solid var(--border)',
                boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
                padding: 24,
                position: 'relative',
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedSlip(null)}
                aria-label="Đóng"
                style={{
                  position: 'absolute',
                  top: 16,
                  right: 16,
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={17} />
              </button>

              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <span
                  style={{
                    display: 'inline-block',
                    background: slipMeta.bg,
                    color: slipMeta.color,
                    padding: '4px 12px',
                    borderRadius: 999,
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    marginBottom: 8,
                  }}
                >
                  {slipMeta.label}
                </span>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>
                  {slipIsEbook ? 'Chi Tiết Phiếu Thuê Ebook' : 'Phiếu Nhận Sách Điện Tử'}
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  {slipIsEbook
                    ? 'Tài liệu số đã kích hoạt trong tài khoản của bạn'
                    : 'Xuất trình mã QR hoặc mã phiếu này tại quầy để nhận sách bản giấy'}
                </div>
              </div>

              {/* Pickup QR Code Box */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1px dashed #cbd5e1',
                  borderRadius: 14,
                  padding: '16px 14px',
                  textAlign: 'center',
                  marginBottom: 16,
                  color: '#0f172a',
                }}
              >
                <img
                  src={qrImgUrl}
                  alt={`QR ${slipCode}`}
                  style={{ width: 156, height: 156, display: 'block', margin: '0 auto 10px', borderRadius: 8 }}
                />
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: '1.05rem', fontFamily: 'var(--font-mono)', color: '#c92127', letterSpacing: '0.04em' }}>
                    #{slipCode}
                  </strong>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(slipCode);
                      showToast(`Đã sao chép mã phiếu ${slipCode}`, 'success', 2000);
                    }}
                    style={{
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc',
                      color: '#334155',
                      borderRadius: 6,
                      padding: '3px 8px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
              </div>

              {/* Book & Slip Details */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  fontSize: '0.84rem',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Độc giả</span>
                  <strong style={{ textAlign: 'right' }}>{user?.fullName || user?.email}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Tác phẩm</span>
                  <strong style={{ textAlign: 'right' }}>{slip.book?.title}</strong>
                </div>
                {!slipIsEbook && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Vị trí kệ sách</span>
                    <strong>{slip.book?.shelfLocation || 'Kệ A-01'}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Ngày mượn / Hạn trả</span>
                  <strong>{slip.borrowDate} → {slip.dueDate}</strong>
                </div>
                {slip.returnDate && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Ngày hoàn trả</span>
                    <strong style={{ color: '#059669' }}>{slip.returnDate}</strong>
                  </div>
                )}
                {Number(slip.fineAmount || 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Phí phạt chưa nộp</span>
                    <strong style={{ color: '#c92127' }}>{Number(slip.fineAmount).toLocaleString('vi-VN')}đ</strong>
                  </div>
                )}
                {slip.notes && (
                  <div style={{ paddingTop: 6, borderTop: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <strong>Ghi chú:</strong> {slip.notes}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="st-btn st-btn-outline"
                  style={{ padding: '8px 12px', fontSize: '0.82rem' }}
                  onClick={() => window.print()}
                >
                  <Printer size={14} /> In phiếu
                </button>
                {slipIsEbook && slip.status === 'BORROWED' && !isRecordOverdue(slip) && onReadEbook && (
                  <button
                    type="button"
                    className="st-btn st-btn-red"
                    style={{ padding: '8px 14px', fontSize: '0.82rem' }}
                    onClick={() => {
                      const b = slip.book;
                      setSelectedSlip(null);
                      onReadEbook(b);
                    }}
                  >
                    <BookOpen size={14} /> Đọc Ebook ngay
                  </button>
                )}
                <button
                  type="button"
                  className="st-btn st-btn-red"
                  style={{ padding: '8px 16px', fontSize: '0.82rem' }}
                  onClick={() => setSelectedSlip(null)}
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
