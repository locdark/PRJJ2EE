import React, { useState, useEffect } from 'react';
import {
  X,
  Star,
  BookOpen,
  MapPin,
  Calendar,
  Building,
  User,
  Send,
  CheckCircle2,
  Volume2,
  Square,
  Quote,
  Copy,
  Heart,
  ShoppingBag,
  ShieldCheck,
  QrCode,
  RefreshCw,
  Tablet,
  Sparkles,
} from 'lucide-react';
import { graphqlQuery } from '../services/api';
import { GET_BOOK_BY_ID, ADD_REVIEW } from '../services/graphqlQueries';
import { showToast } from './Toast';

const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80';

export default function BookDetailModal({
  bookId,
  isOpen,
  onClose,
  onBorrowClick,
  onReadEbook,
  onRentEbook,
  user,
  wishlistIds = [],
  onToggleWishlist,
}) {
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [citationFormat, setCitationFormat] = useState('APA');
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    if (isOpen && bookId) {
      loadBookDetail();
    }
    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
    };
  }, [isOpen, bookId]);

  const loadBookDetail = async () => {
    setLoading(true);
    try {
      const data = await graphqlQuery(GET_BOOK_BY_ID, { id: bookId });
      setBook(data.bookById);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSpeech = () => {
    if (!window.speechSynthesis) {
      showToast('Trình duyệt không hỗ trợ đọc giọng nói.', 'warning');
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const speechText = `Sách: ${book.title}. Tác giả: ${book.author?.name || 'Nhiều tác giả'}. Thể loại: ${
      book.category?.name || 'Tổng hợp'
    }. Năm xuất bản ${book.publishYear || 2024}. Tóm tắt: ${book.description || ''}`;
    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = 'vi-VN';
    const viVoice = window.speechSynthesis
      .getVoices()
      .find((v) => v.lang && v.lang.toLowerCase().includes('vi'));
    if (viVoice) utterance.voice = viVoice;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const getFormattedCitation = () => {
    if (!book) return '';
    const author = book.author?.name || 'Tác giả';
    const year = book.publishYear || 2024;
    const title = book.title || 'Tài liệu';
    const publisher = book.publisher?.name || 'NXB Tổng Hợp';
    const isbn = book.isbn || '978-604-000-000-0';
    if (citationFormat === 'IEEE') {
      return `[1] ${author}, "${title}," ${publisher}, ${year}, ISBN: ${isbn}.`;
    }
    if (citationFormat === 'BIBTEX') {
      const citeKey = `${author.split(' ').pop()?.toLowerCase() || 'book'}${year}`;
      return `@book{${citeKey},\n  author = {${author}},\n  title = {${title}},\n  publisher = {${publisher}},\n  year = {${year}},\n  isbn = {${isbn}}\n}`;
    }
    return `${author} (${year}). ${title}. ${publisher}. ISBN: ${isbn}.`;
  };

  const handleCopyCitation = () => {
    navigator.clipboard.writeText(getFormattedCitation());
    showToast(`Đã sao chép trích dẫn chuẩn ${citationFormat}!`, 'success', 2200);
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    try {
      await graphqlQuery(ADD_REVIEW, { bookId, rating: parseInt(rating, 10), comment });
      setComment('');
      setReviewSuccess(true);
      showToast('Đã gửi đánh giá sách thành công!', 'success');
      setTimeout(() => setReviewSuccess(false), 3000);
      loadBookDetail();
    } catch (err) {
      showToast(err.message || 'Lỗi thêm đánh giá', 'error');
    }
  };

  if (!isOpen) return null;

  const isSaved = book && wishlistIds.includes(String(book.id));
  const isAvailable = (book?.availableCopies ?? 0) > 0;
  const coverPrice = Number(book?.price || 150000);
  const numericId = Number(book?.id) || 1;
  const discount = 10 + ((numericId * 5) % 16);
  const salePrice = Math.round((coverPrice * (100 - discount)) / 100 / 1000) * 1000;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 140,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
      }}
      onClick={onClose}
    >
      <div
        className="modal-responsive-card animate-fade-in"
        style={{
          width: '100%',
          maxWidth: '940px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.28)',
          position: 'relative',
          color: 'var(--text-main)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close Bar */}
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            background: 'var(--bg-card)',
            borderBottom: '1px solid var(--border)',
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <BookOpen size={16} color="#c92127" />
            <span>{book?.category?.name || 'Chi tiết sách'}</span>
            {book?.shelfLocation && (
              <span
                style={{
                  background: '#fdecec',
                  color: '#c92127',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999,
                  fontSize: '0.72rem',
                }}
              >
                {book.shelfLocation}
              </span>
            )}
            {book?.hasEbook && (
              <span
                style={{
                  background: 'linear-gradient(135deg, #eef2ff, #f5f3ff)',
                  color: '#4f46e5',
                  border: '1px solid #c7d2fe',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 999,
                  fontSize: '0.72rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Tablet size={12} /> Có Ebook PDF
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết sách"
            style={{
              width: 34,
              height: 34,
              borderRadius: '999px',
              border: '1px solid var(--border)',
              background: 'var(--bg-elevated)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-main)',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {loading || !book ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#777' }}>
            Đang tải thông tin ấn phẩm...
          </div>
        ) : (
          <div style={{ padding: '20px 22px 26px' }}>
            {/* Top Product Split Layout (Fahasa Style) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: 24,
                alignItems: 'start',
              }}
            >
              {/* Left: Cover + Quick Buttons */}
              <div>
                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 20,
                    display: 'flex',
                    justifyContent: 'center',
                    position: 'relative',
                  }}
                >
                  <img
                    src={book.coverImage || FALLBACK_COVER}
                    alt={book.title}
                    style={{
                      width: '100%',
                      maxWidth: 230,
                      aspectRatio: '2 / 3',
                      objectFit: 'cover',
                      borderRadius: 6,
                      boxShadow: '8px 10px 24px rgba(0,0,0,0.22)',
                    }}
                  />
                  {isAvailable && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 12,
                        right: 12,
                        background: '#c92127',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        padding: '4px 10px',
                        borderRadius: 8,
                      }}
                    >
                      -{discount}%
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    className="st-btn st-btn-red"
                    style={{ flex: 1, padding: '11px 14px', fontSize: '0.92rem' }}
                    disabled={!isAvailable}
                    onClick={() => onBorrowClick && onBorrowClick(book)}
                  >
                    <ShoppingBag size={17} />
                    {isAvailable ? 'Mượn Sách Ngay' : 'Tạm Hết Sách'}
                  </button>
                  {onToggleWishlist && (
                    <button
                      type="button"
                      className="st-btn st-btn-outline"
                      style={{ padding: '11px 13px' }}
                      onClick={(e) => onToggleWishlist(book, e)}
                      title={isSaved ? 'Bỏ lưu yêu thích' : 'Lưu vào yêu thích'}
                    >
                      <Heart size={18} fill={isSaved ? '#c92127' : 'none'} />
                    </button>
                  )}
                </div>

                {/* Audio TTS Button */}
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  style={{
                    marginTop: 8,
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: isSpeaking ? 'var(--primary-light)' : 'var(--bg-elevated)',
                    color: isSpeaking ? 'var(--primary-text)' : 'var(--text-main)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  {isSpeaking ? <Square size={14} /> : <Volume2 size={15} />}
                  {isSpeaking ? 'Dừng đọc tóm tắt' : 'Nghe tóm tắt sách (Audio AI)'}
                </button>
              </div>

              {/* Right: Product Info, Price Box, Policies */}
              <div>
                <h2 style={{ margin: '0 0 8px', fontSize: '1.4rem', fontWeight: 900, lineHeight: 1.3 }}>
                  {book.title}
                </h2>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                    fontSize: '0.84rem',
                    color: 'var(--text-muted)',
                    marginBottom: 14,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#f7b500', fontWeight: 800 }}>
                    <Star size={15} fill="#f7b500" color="#f7b500" />
                    <span style={{ color: 'var(--text-main)' }}>{Number(book.rating || 4.8).toFixed(1)}</span>
                  </span>
                  <span style={{ color: '#ccc' }}>|</span>
                  <span>{book.reviews?.length || 0} đánh giá</span>
                  <span style={{ color: '#ccc' }}>|</span>
                  <span style={{ color: isAvailable ? '#0f9d58' : '#dc2626', fontWeight: 700 }}>
                    {isAvailable
                      ? `Còn ${book.availableCopies}/${book.totalCopies} bản trên kệ`
                      : 'Tạm hết bản in'}
                  </span>
                </div>

                {/* Red/Warm Price Box */}
                <div
                  className="st-detail-price-box"
                  style={{
                    background: 'linear-gradient(90deg, #fff5f5, #fffaf0)',
                    border: '1px solid #fecaca',
                    borderRadius: 12,
                    padding: '14px 16px',
                    marginBottom: 16,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '1.65rem', fontWeight: 900, color: '#ef4444' }}>
                      {salePrice.toLocaleString('vi-VN')}đ
                    </span>
                    <span style={{ color: 'var(--text-muted)', textDecoration: 'line-through', fontSize: '0.95rem' }}>
                      {coverPrice.toLocaleString('vi-VN')}đ
                    </span>
                    <span
                      style={{
                        background: '#c92127',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '0.72rem',
                        padding: '2px 7px',
                        borderRadius: 6,
                      }}
                    >
                      -{discount}%
                    </span>
                  </div>
                  <div className="st-detail-rental-note" style={{ marginTop: 6, fontSize: '0.82rem', color: '#7f1d1d', fontWeight: 600 }}>
                    Phí thuê thư viện: <strong style={{ color: '#ef4444' }}>2.000đ / ngày</strong> (14 ngày chỉ 28.000đ • Thanh toán SePay VietQR duyệt tự động)
                  </div>
                </div>

                {/* Ebook Digital Rental Box */}
                {book.hasEbook && (
                  <div
                    className="st-detail-ebook-box"
                    style={{
                      background: 'linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%)',
                      border: '1.5px solid #c7d2fe',
                      borderRadius: 12,
                      padding: '13px 15px',
                      marginBottom: 16,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                        marginBottom: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                            color: '#fff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Tablet size={15} />
                        </span>
                        <div>
                          <div className="st-detail-ebook-title" style={{ fontWeight: 800, fontSize: '0.88rem', color: '#312e81' }}>
                            Bản Ebook Đọc Trực Tuyến (Không cần đợi giao)
                          </div>
                          <div className="st-detail-ebook-sub" style={{ fontSize: '0.75rem', color: '#4338ca' }}>
                            {book.ebookTotalPages || 12} trang PDF • Đọc thử miễn phí{' '}
                            {book.ebookPreviewPages || 5} trang • Watermark bảo vệ bản quyền
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="st-detail-ebook-price" style={{ fontSize: '1.05rem', fontWeight: 900, color: '#4f46e5' }}>
                          {Number(book.ebookPrice || 15000).toLocaleString('vi-VN')}đ
                        </div>
                        <div className="st-detail-ebook-sub" style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: 700 }}>
                          gói 7 ngày
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => onReadEbook && onReadEbook(book)}
                        style={{
                          flex: 1,
                          minWidth: 140,
                          padding: '9px 12px',
                          borderRadius: 9,
                          border: '1.5px solid #4f46e5',
                          background: '#fff',
                          color: '#4f46e5',
                          fontWeight: 800,
                          fontSize: '0.82rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                        }}
                      >
                        <BookOpen size={15} /> Đọc thử {book.ebookPreviewPages || 5} trang
                      </button>
                      <button
                        type="button"
                        onClick={() => onRentEbook && onRentEbook(book)}
                        style={{
                          flex: 1,
                          minWidth: 150,
                          padding: '9px 12px',
                          borderRadius: 9,
                          border: 'none',
                          background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                          color: '#fff',
                          fontWeight: 800,
                          fontSize: '0.82rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          boxShadow: '0 4px 12px rgba(79, 70, 229, 0.28)',
                        }}
                      >
                        <Sparkles size={15} /> Thuê Ebook đọc ngay
                      </button>
                    </div>
                  </div>
                )}

                {/* Specs Table */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px 16px',
                    fontSize: '0.85rem',
                    padding: '12px 14px',
                    background: 'var(--bg-elevated)',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    marginBottom: 14,
                  }}
                >
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <User size={14} color="var(--text-muted)" />
                    <span style={{ color: 'var(--text-muted)' }}>Tác giả:</span>
                    <b style={{ color: 'var(--text-main)' }}>{book.author?.name || 'Nhiều tác giả'}</b>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Building size={14} color="var(--text-muted)" />
                    <span style={{ color: 'var(--text-muted)' }}>NXB:</span>
                    <b style={{ color: 'var(--text-main)' }}>{book.publisher?.name || 'NXB Tổng Hợp'}</b>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Calendar size={14} color="var(--text-muted)" />
                    <span style={{ color: 'var(--text-muted)' }}>Năm XB:</span>
                    <b style={{ color: 'var(--text-main)' }}>{book.publishYear || 2024}</b>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <MapPin size={14} color="var(--text-muted)" />
                    <span style={{ color: 'var(--text-muted)' }}>Vị trí:</span>
                    <b style={{ color: 'var(--text-main)' }}>{book.shelfLocation || 'Khu A'}</b>
                  </div>
                  <div style={{ gridColumn: '1 / -1', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    ISBN: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-main)' }}>{book.isbn || 'N/A'}</code>
                  </div>
                </div>

                {/* Bookstore Assurance Badges */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                  <span style={{ fontSize: '0.75rem', background: '#ecfdf5', color: '#065f46', padding: '4px 10px', borderRadius: 999, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <ShieldCheck size={13} /> Sách chuẩn bản quyền
                  </span>
                  <span style={{ fontSize: '0.75rem', background: '#eff6ff', color: '#1e40af', padding: '4px 10px', borderRadius: 999, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <QrCode size={13} /> Duyệt VietQR 5 giây
                  </span>
                  <span style={{ fontSize: '0.75rem', background: '#fff7ed', color: '#9a3412', padding: '4px 10px', borderRadius: 999, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <RefreshCw size={13} /> Gia hạn online 7 ngày
                  </span>
                </div>

                {/* Description */}
                <h4 style={{ margin: '0 0 6px', fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main)' }}>Giới thiệu nội dung</h4>
                <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
                  {book.description ||
                    'Tài liệu chuyên khảo được tuyển chọn kỹ lưỡng trong hệ thống SmartLibrary, hỗ trợ tối đa cho học tập, nghiên cứu và phát triển chuyên môn.'}
                </p>
              </div>
            </div>

            {/* Academic Citation Box */}
            <div
              style={{
                marginTop: 22,
                padding: 14,
                borderRadius: 10,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                <strong style={{ fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Quote size={15} color="#c92127" /> Trích dẫn tài liệu tham khảo
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  {['APA', 'IEEE', 'BIBTEX'].map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setCitationFormat(fmt)}
                      style={{
                        border: '1px solid #ddd',
                        background: citationFormat === fmt ? '#c92127' : '#fff',
                        color: citationFormat === fmt ? '#fff' : '#555',
                        borderRadius: 6,
                        padding: '3px 9px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {fmt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleCopyCitation}
                    style={{
                      border: '1px solid #c92127',
                      background: '#fff',
                      color: '#c92127',
                      borderRadius: 6,
                      padding: '3px 10px',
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
              <pre
                style={{
                  margin: 0,
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  fontSize: '0.78rem',
                  fontFamily: 'var(--font-mono)',
                  whiteSpace: 'pre-wrap',
                  color: 'var(--text-secondary)',
                }}
              >
                {getFormattedCitation()}
              </pre>
            </div>

            {/* Reader Reviews */}
            <div style={{ marginTop: 22, borderTop: '1px solid var(--border)', paddingTop: 18 }}>
              <h4 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Đánh giá từ độc giả ({book.reviews?.length || 0})
              </h4>

              {user && (
                <form
                  onSubmit={handleAddReview}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 16,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>Chọn số sao:</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setRating(s)}
                          style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 2 }}
                        >
                          <Star
                            size={20}
                            fill={s <= rating ? '#f7b500' : 'none'}
                            color={s <= rating ? '#f7b500' : '#ccc'}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Chia sẻ cảm nhận của bạn về cuốn sách này..."
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="st-btn st-btn-red">
                      <Send size={15} /> Gửi
                    </button>
                  </div>
                  {reviewSuccess && (
                    <div style={{ marginTop: 8, color: '#0f9d58', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <CheckCircle2 size={14} /> Cảm ơn bạn đã đánh giá!
                    </div>
                  )}
                </form>
              )}

              {(!book.reviews || book.reviews.length === 0) ? (
                <p style={{ color: '#888', fontSize: '0.85rem', margin: 0 }}>
                  Chưa có nhận xét nào cho cuốn sách này. Hãy là người đầu tiên đánh giá!
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {book.reviews.map((rev) => (
                    <div
                      key={rev.id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--bg-elevated)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <strong style={{ fontSize: '0.86rem', color: 'var(--text-main)' }}>{rev.user?.fullName || 'Độc giả'}</strong>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: '#f7b500', fontSize: '0.8rem', fontWeight: 700 }}>
                          <Star size={13} fill="#f7b500" color="#f7b500" /> {rev.rating}.0
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        {rev.comment}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
