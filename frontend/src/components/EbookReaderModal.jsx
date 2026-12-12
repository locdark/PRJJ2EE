import React, { useState, useEffect, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Sun,
  Moon,
  BookOpen,
  Lock,
  Bookmark,
  ShieldCheck,
  Loader2,
  QrCode,
} from 'lucide-react';
import {
  getEbookAccess,
  fetchProtectedEbookPdf,
  saveEbookBookmark,
} from '../services/api';
import { showToast } from './Toast';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const READER_THEMES = {
  light: {
    label: 'Sáng',
    bg: '#f1f5f9',
    barBg: '#ffffff',
    barBorder: '#e2e8f0',
    text: '#0f172a',
    canvasFilter: 'none',
  },
  sepia: {
    label: 'Vàng giấy',
    bg: '#ede3cf',
    barBg: '#f6efe0',
    barBorder: '#d8cab0',
    text: '#3b2f1e',
    canvasFilter: 'sepia(0.28) brightness(0.98)',
  },
  dark: {
    label: 'Ban đêm',
    bg: '#0b0e14',
    barBg: '#121722',
    barBorder: '#232c3d',
    text: '#f3f4f6',
    canvasFilter: 'invert(0.88) hue-rotate(180deg) contrast(0.95)',
  },
};

export default function EbookReaderModal({
  book,
  isOpen,
  onClose,
  onOpenRentEbook,
}) {
  const [access, setAccess] = useState(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.15);
  const [readerTheme, setReaderTheme] = useState('sepia');
  const [loading, setLoading] = useState(true);
  const [pageRendering, setPageRendering] = useState(false);
  const [error, setError] = useState('');
  const [bookmarkSaved, setBookmarkSaved] = useState(false);

  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);

  const bookId = book?.id;

  useEffect(() => {
    if (!isOpen || !bookId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      setPdfDoc(null);
      try {
        const info = await getEbookAccess(bookId);
        if (cancelled) return;
        setAccess(info);
        if (!info.hasEbook) {
          setError('Cuốn sách này chưa có tệp Ebook PDF.');
          setLoading(false);
          return;
        }
        const mode = info.hasFullAccess ? 'full' : 'preview';
        const arrayBuf = await fetchProtectedEbookPdf(bookId, mode);
        if (cancelled) return;

        const loadingTask = pdfjsLib.getDocument({ data: arrayBuf });
        const doc = await loadingTask.promise;
        if (cancelled) {
          doc.destroy();
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        const startPage = info.hasFullAccess
          ? Math.min(Math.max(1, info.lastReadPage || 1), doc.numPages)
          : 1;
        setCurrentPage(startPage);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Không thể mở Ebook.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, bookId]);

  // Render active page onto protected <canvas>
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let active = true;

    async function renderPage() {
      setPageRendering(true);
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
        }
        const page = await pdfDoc.getPage(currentPage);
        if (!active) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (active) setPageRendering(false);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error('PDF render error:', err);
          if (active) setPageRendering(false);
        }
      }
    }

    renderPage();
    return () => {
      active = false;
    };
  }, [pdfDoc, currentPage, scale, loading]);

  // Keyboard navigation + anti-print shortcut
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose && onClose();
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setCurrentPage((p) => Math.min(numPages || 1, p + 1));
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setCurrentPage((p) => Math.max(1, p - 1));
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'p' || e.key.toLowerCase() === 's')) {
        e.preventDefault();
        showToast('Nội dung Ebook được bảo vệ bản quyền — không hỗ trợ tải xuống hoặc in.', 'info', 2200);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, numPages, onClose]);

  // Auto-save reading bookmark for full-access renters
  useEffect(() => {
    if (!isOpen || !access?.hasFullAccess || !bookId || currentPage < 1) return;
    const timer = setTimeout(() => {
      saveEbookBookmark(bookId, currentPage)
        .then((res) => {
          if (res?.saved) {
            setBookmarkSaved(true);
            setTimeout(() => setBookmarkSaved(false), 1500);
          }
        })
        .catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [currentPage, access, bookId, isOpen]);

  if (!isOpen || !book) return null;

  const rt = READER_THEMES[readerTheme] || READER_THEMES.sepia;
  const isPreview = access && !access.hasFullAccess;
  const atEndOfPreview = isPreview && numPages > 0 && currentPage >= numPages;
  const watermarkText = access?.watermarkText || 'SmartLibrary Protected Ebook';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 180,
        background: rt.bg,
        color: rt.text,
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        showToast('Nội dung Ebook được bảo vệ bản quyền.', 'info', 1800);
      }}
    >
      {/* Top Reader Bar */}
      <header
        style={{
          background: rt.barBg,
          borderBottom: `1px solid ${rt.barBorder}`,
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              background: 'linear-gradient(135deg, #c92127, #f7941d)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <BookOpen size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 800,
                fontSize: '0.92rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: 'min(360px, 50vw)',
              }}
            >
              {book.title}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.72rem', opacity: 0.8 }}>
              {access?.hasFullAccess ? (
                <span style={{ color: '#059669', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <ShieldCheck size={12} /> BẢN ĐẦY ĐỦ {access.dueDate ? `• HSD ${access.dueDate}` : '(Nhân sự)'}
                </span>
              ) : (
                <span style={{ color: '#c92127', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Lock size={12} /> BẢN ĐỌC THỬ ({access?.previewPages || 5}/{access?.totalPages || 12} trang đầu)
                </span>
              )}
              {bookmarkSaved && (
                <span style={{ color: '#0b74e5', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Bookmark size={11} /> Đã lưu trang {currentPage}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center/Right Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Theme Switch */}
          <div
            style={{
              display: 'inline-flex',
              borderRadius: 8,
              border: `1px solid ${rt.barBorder}`,
              overflow: 'hidden',
            }}
          >
            {[
              { id: 'light', label: 'Sáng', ico: Sun },
              { id: 'sepia', label: 'Sepia', ico: BookOpen },
              { id: 'dark', label: 'Tối', ico: Moon },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setReaderTheme(t.id)}
                style={{
                  border: 'none',
                  padding: '5px 10px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: readerTheme === t.id ? '#c92127' : 'transparent',
                  color: readerTheme === t.id ? '#fff' : rt.text,
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Zoom */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.75, +(s - 0.15).toFixed(2)))}
              title="Thu nhỏ"
              style={{
                border: `1px solid ${rt.barBorder}`,
                background: 'transparent',
                color: rt.text,
                borderRadius: 7,
                padding: '5px 7px',
                cursor: 'pointer',
              }}
            >
              <ZoomOut size={15} />
            </button>
            <span style={{ fontSize: '0.76rem', fontWeight: 800, minWidth: 42, textAlign: 'center' }}>
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(1.85, +(s + 0.15).toFixed(2)))}
              title="Phóng to"
              style={{
                border: `1px solid ${rt.barBorder}`,
                background: 'transparent',
                color: rt.text,
                borderRadius: 7,
                padding: '5px 7px',
                cursor: 'pointer',
              }}
            >
              <ZoomIn size={15} />
            </button>
          </div>

          {isPreview && onOpenRentEbook && (
            <button
              type="button"
              className="st-btn st-btn-red"
              style={{ padding: '6px 12px', fontSize: '0.78rem' }}
              onClick={() => {
                onClose && onClose();
                onOpenRentEbook(book);
              }}
            >
              <QrCode size={14} /> Thuê đọc trọn bộ
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình đọc Ebook"
            style={{
              border: `1px solid ${rt.barBorder}`,
              background: 'transparent',
              color: rt.text,
              borderRadius: 8,
              padding: '6px 10px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontWeight: 700,
              fontSize: '0.78rem',
            }}
          >
            <X size={16} /> Đóng
          </button>
        </div>
      </header>

      {/* Main Canvas Scroll Area */}
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '20px 12px 32px',
          gap: 18,
        }}
      >
        {loading ? (
          <div style={{ padding: 60, textAlign: 'center', opacity: 0.8 }}>
            <Loader2 size={32} className="animate-spin" style={{ marginBottom: 10 }} />
            <div style={{ fontWeight: 700 }}>Đang tải trang Ebook bảo mật...</div>
          </div>
        ) : error ? (
          <div
            style={{
              maxWidth: 460,
              background: rt.barBg,
              border: `1px solid ${rt.barBorder}`,
              borderRadius: 12,
              padding: 28,
              textAlign: 'center',
            }}
          >
            <Lock size={34} color="#c92127" />
            <h3 style={{ margin: '10px 0 6px' }}>Không thể mở Ebook</h3>
            <p style={{ fontSize: '0.86rem', opacity: 0.8 }}>{error}</p>
          </div>
        ) : (
          <>
            {/* Protected Page Container with Dynamic Watermark */}
            <div
              style={{
                position: 'relative',
                background: '#ffffff',
                borderRadius: 8,
                boxShadow: '0 12px 34px rgba(0,0,0,0.22)',
                overflow: 'hidden',
                lineHeight: 0,
              }}
            >
              <canvas
                ref={canvasRef}
                style={{
                  display: 'block',
                  filter: rt.canvasFilter,
                  pointerEvents: 'none',
                  opacity: pageRendering ? 0.65 : 1,
                  transition: 'opacity 160ms ease',
                }}
              />

              {/* Diagonal Anti-Piracy Watermark Overlay */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-around',
                  alignItems: 'center',
                }}
              >
                {[0, 1, 2].map((row) => (
                  <div
                    key={row}
                    style={{
                      transform: 'rotate(-26deg)',
                      fontSize: '0.9rem',
                      fontWeight: 800,
                      letterSpacing: '0.08em',
                      color: readerTheme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(201,33,39,0.13)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {watermarkText}
                  </div>
                ))}
              </div>
            </div>

            {/* End-of-Preview Paywall Banner */}
            {atEndOfPreview && (
              <div
                style={{
                  width: '100%',
                  maxWidth: 640,
                  borderRadius: 14,
                  padding: '20px 24px',
                  background: 'linear-gradient(120deg, #b91c1c, #c92127 55%, #ea580c)',
                  color: '#fff',
                  textAlign: 'center',
                  boxShadow: '0 10px 28px rgba(201, 33, 39, 0.3)',
                }}
              >
                <div style={{ fontSize: '1.05rem', fontWeight: 900, marginBottom: 6 }}>
                  Bạn đã đọc hết {numPages} trang đọc thử miễn phí!
                </div>
                <p style={{ margin: '0 0 14px', fontSize: '0.85rem', opacity: 0.94 }}>
                  Thuê bản Ebook đầy đủ ({access?.totalPages || 12} trang) chỉ từ{' '}
                  <strong>{Number(access?.ebookPrice7d || 15000).toLocaleString('vi-VN')}đ / 7 ngày</strong> — quét mã SePay VietQR mở khóa đọc ngay trong 5 giây!
                </p>
                {onOpenRentEbook && (
                  <button
                    type="button"
                    className="st-btn"
                    style={{ background: '#ffd400', color: '#6b1600', padding: '10px 22px' }}
                    onClick={() => {
                      onClose && onClose();
                      onOpenRentEbook(book);
                    }}
                  >
                    <QrCode size={16} /> Thuê Ebook Đọc Trọn Bộ Ngay
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Page Navigation Bar */}
      {numPages > 0 && (
        <footer
          style={{
            background: rt.barBg,
            borderTop: `1px solid ${rt.barBorder}`,
            padding: '10px 16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {/* Quick Page Pills & Smooth Range Slider */}
          <div
            style={{
              width: '100%',
              maxWidth: 720,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            {numPages <= 20 ? (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                {Array.from({ length: numPages }, (_, idx) => idx + 1).map((p) => {
                  const isActive = p === currentPage;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setCurrentPage(p)}
                      aria-label={`Đi tới trang ${p}`}
                      style={{
                        minWidth: 30,
                        height: 28,
                        borderRadius: 7,
                        border: isActive ? '1px solid #c92127' : `1px solid ${rt.barBorder}`,
                        background: isActive ? '#c92127' : 'transparent',
                        color: isActive ? '#ffffff' : rt.text,
                        fontWeight: 800,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                        transition: 'all 140ms ease',
                      }}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            ) : (
              <input
                type="range"
                min={1}
                max={numPages}
                value={currentPage}
                onChange={(e) => setCurrentPage(Number(e.target.value))}
                aria-label="Thanh trượt chuyển trang nhanh"
                style={{ width: '100%', maxWidth: 420, accentColor: '#c92127', cursor: 'pointer' }}
              />
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="st-btn st-btn-outline"
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            >
              <ChevronLeft size={15} /> Trang trước
            </button>

            <span style={{ fontSize: '0.84rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
              Trang {currentPage} / {numPages}
              {isPreview && access?.totalPages > numPages ? ` (Đọc thử / Tổng ${access.totalPages} trang)` : ''}
            </span>

            <button
              type="button"
              disabled={currentPage >= numPages}
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              className="st-btn st-btn-red"
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            >
              Trang sau <ChevronRight size={15} />
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}

