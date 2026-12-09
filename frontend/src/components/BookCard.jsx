import React from 'react';
import { Heart, Star, ShoppingBag, Flame, CheckCircle2, BookOpen } from 'lucide-react';

const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&auto=format&fit=crop&q=80';

/**
 * Reusable Fahasa / Tiki style book card.
 * Displays cover shadow, tag/discount badge, wishlist toggle,
 * 2-line title, author, cover price & rental rate (2.000đ/ngày),
 * star rating, optional Flash Sale stock progress bar, and quick borrow action.
 */
export default function BookCard({
  book,
  onSelect,
  onBorrow,
  isSaved = false,
  onToggleWishlist,
  showStockBar = false,
  badgeType = null, // 'hot' | 'new' | null
  discountPercent = null,
}) {
  if (!book) return null;

  const isAvailable = (book.availableCopies ?? 0) > 0;
  const totalCopies = Math.max(book.totalCopies || 10, book.availableCopies || 1, 1);
  const borrowedCopies = Math.max(0, totalCopies - (book.availableCopies ?? 0));
  const ratingValue = Number(book.rating || 4.8);
  const coverPrice = Number(book.price || 150000);
  // Deterministic attractive discount display for bookstore presentation
  const numericId = Number(book.id) || 1;
  const computedDiscount =
    discountPercent ?? (showStockBar ? 25 + ((numericId * 7) % 21) : 10 + ((numericId * 5) % 16));
  const salePrice = Math.round((coverPrice * (100 - computedDiscount)) / 100 / 1000) * 1000;
  const soldPercent = Math.min(92, Math.max(24, Math.round(((borrowedCopies + 3) / (totalCopies + 3)) * 100)));

  const effectiveTag = !isAvailable
    ? { cls: 'out', label: 'Tạm hết' }
    : badgeType === 'hot'
      ? { cls: 'hot', label: 'HOT' }
      : badgeType === 'new' || (book.publishYear && book.publishYear >= 2024)
        ? { cls: 'new', label: 'MỚI' }
        : null;

  return (
    <div
      className="st-card-book"
      role="button"
      tabIndex={0}
      onClick={() => onSelect && onSelect(book)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect && onSelect(book);
        }
      }}
      aria-label={`Xem chi tiết sách ${book.title}`}
    >
      <div className="st-card-cover">
        <img
          src={book.coverImage || FALLBACK_COVER}
          alt={book.title}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = FALLBACK_COVER;
          }}
        />

        {effectiveTag && (
          <span className={`st-card-tag ${effectiveTag.cls}`}>{effectiveTag.label}</span>
        )}

        {isAvailable && computedDiscount > 0 && (
          <span className="st-card-discount">-{computedDiscount}%</span>
        )}

        {book.hasEbook && (
          <span
            title={`Có bản Ebook (${book.ebookTotalPages || 12} trang) • Thuê từ ${Number(book.ebookPrice || 15000).toLocaleString('vi-VN')}đ`}
            style={{
              position: 'absolute',
              bottom: 8,
              left: 8,
              background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
              color: '#fff',
              fontSize: '0.64rem',
              fontWeight: 800,
              letterSpacing: '0.03em',
              padding: '3px 7px',
              borderRadius: 6,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              boxShadow: '0 2px 8px rgba(79, 70, 229, 0.35)',
              zIndex: 2,
            }}
          >
            <BookOpen size={10} /> EBOOK
          </span>
        )}

        {onToggleWishlist && (
          <button
            type="button"
            className={`st-card-wish ${isSaved ? 'on' : ''}`}
            title={isSaved ? 'Bỏ khỏi Tủ sách Yêu thích' : 'Lưu vào Tủ sách Yêu thích'}
            aria-label={isSaved ? 'Bỏ lưu sách' : 'Lưu sách yêu thích'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(book, e);
            }}
          >
            <Heart size={16} fill={isSaved ? '#e11d48' : 'none'} />
          </button>
        )}
      </div>

      <h3 className="st-card-title" title={book.title}>
        {book.title}
      </h3>

      <div className="st-card-author">
        {book.author?.name || 'Nhiều tác giả'}
        {book.publishYear ? ` • ${book.publishYear}` : ''}
      </div>

      <div className="st-price-row">
        <span className="st-price">
          {salePrice.toLocaleString('vi-VN')}
          <small>đ</small>
        </span>
        <span className="st-price-old">{coverPrice.toLocaleString('vi-VN')}đ</span>
      </div>

      <div className="st-card-meta">
        <span className="st-stars" aria-label={`Đánh giá ${ratingValue.toFixed(1)} trên 5 sao`}>
          <Star size={12} fill="#f7b500" color="#f7b500" />
          <b style={{ color: 'var(--text-main)', marginLeft: 2 }}>{ratingValue.toFixed(1)}</b>
        </span>
        <span className="sep" />
        <span style={{ color: isAvailable ? '#10b981' : 'var(--text-muted)', fontWeight: 600 }}>
          {isAvailable ? `Thuê 2.000đ/ngày` : 'Hết bản in'}
        </span>
      </div>

      {showStockBar ? (
        <div className="st-stock-bar" title={`Còn ${book.availableCopies}/${totalCopies} bản`}>
          <span style={{ width: `${soldPercent}%` }} />
          <em>
            <Flame size={10} style={{ verticalAlign: '-1px', marginRight: 3 }} />
            {isAvailable ? `Còn ${book.availableCopies} bản • Đang hot` : 'Đã mượn hết'}
          </em>
        </div>
      ) : (
        <div
          style={{
            marginTop: 6,
            fontSize: '0.72rem',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <CheckCircle2 size={11} color={isAvailable ? '#0f9d58' : '#aaa'} />
            Còn {book.availableCopies ?? 0}/{totalCopies}
          </span>
          {book.shelfLocation && (
            <span style={{ color: '#999', fontSize: '0.68rem' }}>{book.shelfLocation}</span>
          )}
        </div>
      )}

      {onBorrow && (
        <div className="st-card-actions">
          <button
            type="button"
            className={`st-btn ${isAvailable ? 'st-btn-outline' : 'st-btn-ghost'}`}
            disabled={!isAvailable}
            onClick={(e) => {
              e.stopPropagation();
              onBorrow(book);
            }}
          >
            <ShoppingBag size={14} />
            {isAvailable ? 'Mượn ngay' : 'Tạm hết sách'}
          </button>
        </div>
      )}
    </div>
  );
}

