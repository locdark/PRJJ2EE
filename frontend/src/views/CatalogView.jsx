import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  SlidersHorizontal,
  X,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  Heart,
  Star,
  Mic,
  MicOff,
  BookOpen,
} from 'lucide-react';
import { graphqlQuery } from '../services/api';
import { GET_BOOKS, GET_CATEGORIES } from '../services/graphqlQueries';
import { showToast } from '../components/Toast';
import BookCard from '../components/BookCard';

export default function CatalogView({
  initialKeyword = '',
  initialCategoryId = null,
  initialScope = 'all',
  initialSavedOnly = false,
  initialEbookOnly = false,
  wishlistIds = [],
  onToggleWishlist,
  onSelectBook,
  onBorrowClick,
}) {
  const [allBooks, setAllBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [keyword, setKeyword] = useState(initialKeyword);
  const [searchScope, setSearchScope] = useState(initialScope);
  const [selectedCategory, setSelectedCategory] = useState(initialCategoryId || 'all');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [priceFilter, setPriceFilter] = useState('all');
  const [savedOnly, setSavedOnly] = useState(Boolean(initialSavedOnly));
  const [ebookOnly, setEbookOnly] = useState(Boolean(initialEbookOnly));
  const [sortBy, setSortBy] = useState('rating_desc');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 16;

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      graphqlQuery(GET_BOOKS, { page: 0, size: 120 }),
      graphqlQuery(GET_CATEGORIES),
    ])
      .then(([booksRes, catRes]) => {
        if (!mounted) return;
        setAllBooks(booksRes?.books?.content || []);
        setCategories(catRes?.categories || []);
      })
      .catch((err) => {
        console.error('Lỗi tải kho sách:', err);
        showToast('Không thể tải mục lục kho sách', 'error');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (initialKeyword !== undefined) setKeyword(initialKeyword);
    if (initialCategoryId !== undefined) setSelectedCategory(initialCategoryId || 'all');
    if (initialScope !== undefined) setSearchScope(initialScope || 'all');
    if (initialSavedOnly !== undefined) setSavedOnly(Boolean(initialSavedOnly));
    if (initialEbookOnly !== undefined) setEbookOnly(Boolean(initialEbookOnly));
    setCurrentPage(1);
  }, [initialKeyword, initialCategoryId, initialScope, initialSavedOnly, initialEbookOnly]);

  const handleVoiceSearch = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Trình duyệt chưa hỗ trợ tìm kiếm giọng nói.', 'warning');
      return;
    }
    if (isListening) return;
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'vi-VN';
      recognition.interimResults = false;
      recognition.onstart = () => {
        setIsListening(true);
        showToast('Đang lắng nghe... Hãy nói tên sách hoặc chủ đề!', 'info', 2200);
      };
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          setKeyword(transcript);
          setCurrentPage(1);
          showToast(`Đã lọc theo giọng nói: "${transcript}"`, 'success', 2500);
        }
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleResetFilters = () => {
    setKeyword('');
    setSearchScope('all');
    setSelectedCategory('all');
    setAvailabilityFilter('all');
    setYearFilter('all');
    setRatingFilter('all');
    setPriceFilter('all');
    setSavedOnly(false);
    setEbookOnly(false);
    setSortBy('rating_desc');
    setCurrentPage(1);
  };

  const categoryCounts = useMemo(() => {
    const map = {};
    allBooks.forEach((b) => {
      const cid = String(b.category?.id || '');
      if (cid) map[cid] = (map[cid] || 0) + 1;
    });
    return map;
  }, [allBooks]);

  const filteredBooks = useMemo(() => {
    return allBooks
      .filter((book) => {
        if (savedOnly && !wishlistIds.includes(String(book.id))) return false;
        if (ebookOnly && !book.hasEbook) return false;

        if (keyword.trim()) {
          const q = keyword.toLowerCase().trim();
          const matchTitle = book.title?.toLowerCase().includes(q);
          const matchAuthor = book.author?.name?.toLowerCase().includes(q);
          const matchIsbn = book.isbn?.toLowerCase().includes(q);
          const matchDesc = book.description?.toLowerCase().includes(q);
          const matchCat = book.category?.name?.toLowerCase().includes(q);
          const matchPub = book.publisher?.name?.toLowerCase().includes(q);

          if (searchScope === 'title' && !matchTitle) return false;
          if (searchScope === 'author' && !matchAuthor) return false;
          if (searchScope === 'isbn' && !matchIsbn) return false;
          if (searchScope === 'category' && !matchCat) return false;
          if (
            searchScope === 'all' &&
            !matchTitle &&
            !matchAuthor &&
            !matchIsbn &&
            !matchDesc &&
            !matchCat &&
            !matchPub
          ) {
            return false;
          }
        }

        if (selectedCategory !== 'all' && String(book.category?.id) !== String(selectedCategory)) {
          return false;
        }

        if (availabilityFilter === 'available' && (book.availableCopies ?? 0) <= 0) return false;
        if (availabilityFilter === 'out_of_stock' && (book.availableCopies ?? 0) > 0) return false;

        const year = Number(book.publishYear || 0);
        if (yearFilter === '2024-2026' && year < 2024) return false;
        if (yearFilter === '2020-2023' && (year < 2020 || year > 2023)) return false;
        if (yearFilter === 'before-2020' && year >= 2020) return false;

        const r = Number(book.rating || 0);
        if (ratingFilter === '4.8' && r < 4.8) return false;
        if (ratingFilter === '4.5' && r < 4.5) return false;
        if (ratingFilter === '4.0' && r < 4.0) return false;

        const p = Number(book.price || 0);
        if (priceFilter === 'under-120' && p >= 120000) return false;
        if (priceFilter === '120-220' && (p < 120000 || p > 220000)) return false;
        if (priceFilter === 'over-220' && p <= 220000) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') return (b.publishYear || 0) - (a.publishYear || 0);
        if (sortBy === 'title_asc') return (a.title || '').localeCompare(b.title || '', 'vi');
        if (sortBy === 'price_asc') return (a.price || 0) - (b.price || 0);
        if (sortBy === 'price_desc') return (b.price || 0) - (a.price || 0);
        return (b.rating || 0) - (a.rating || 0);
      });
  }, [
    allBooks,
    savedOnly,
    ebookOnly,
    wishlistIds,
    keyword,
    searchScope,
    selectedCategory,
    availabilityFilter,
    yearFilter,
    ratingFilter,
    priceFilter,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pagedBooks = filteredBooks.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeCategoryObj =
    selectedCategory !== 'all'
      ? categories.find((c) => String(c.id) === String(selectedCategory))
      : null;

  const activeChips = [];
  if (savedOnly) {
    activeChips.push({ label: 'Tủ sách Yêu thích', clear: () => setSavedOnly(false) });
  }
  if (keyword.trim()) {
    activeChips.push({ label: `Từ khóa: "${keyword.trim()}"`, clear: () => setKeyword('') });
  }
  if (activeCategoryObj) {
    activeChips.push({ label: activeCategoryObj.name, clear: () => setSelectedCategory('all') });
  }
  if (availabilityFilter !== 'all') {
    activeChips.push({
      label: availabilityFilter === 'available' ? 'Còn sách trên kệ' : 'Tạm hết bản in',
      clear: () => setAvailabilityFilter('all'),
    });
  }
  if (priceFilter !== 'all') {
    const pLabels = {
      'under-120': 'Giá bìa < 120.000đ',
      '120-220': '120.000đ – 220.000đ',
      'over-220': 'Giá bìa > 220.000đ',
    };
    activeChips.push({ label: pLabels[priceFilter], clear: () => setPriceFilter('all') });
  }
  if (yearFilter !== 'all') {
    activeChips.push({ label: `Năm XB: ${yearFilter}`, clear: () => setYearFilter('all') });
  }
  if (ratingFilter !== 'all') {
    activeChips.push({ label: `Từ ${ratingFilter}★ trở lên`, clear: () => setRatingFilter('all') });
  }

  return (
    <div className="st-page">
      <div className="st-container">
        {/* Breadcrumb */}
        <nav className="st-breadcrumb" aria-label="Breadcrumb">
          <button type="button" onClick={handleResetFilters}>
            Kho sách
          </button>
          <ChevronRight size={14} />
          <span className="cur">
            {savedOnly
              ? 'Tủ sách Yêu thích'
              : activeCategoryObj
                ? activeCategoryObj.name
                : keyword.trim()
                  ? `Kết quả cho "${keyword.trim()}"`
                  : 'Tất cả sách'}
          </span>
        </nav>

        {/* Category / Collection Header Banner */}
        <div className="st-cat-banner">
          <div>
            <h1>
              {savedOnly
                ? 'Tủ Sách Yêu Thích Của Bạn'
                : activeCategoryObj
                  ? activeCategoryObj.name
                  : 'Kho Sách Tổng Hợp SmartLibrary'}
            </h1>
            <p>
              {savedOnly
                ? `Bạn đang lưu ${wishlistIds.length} đầu sách để đọc sau.`
                : activeCategoryObj?.description ||
                  'Hơn 100 đầu sách tuyển chọn đa lĩnh vực — phí mượn chỉ 2.000đ/ngày, thanh toán VietQR tự động.'}
            </p>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,0.18)',
              padding: '8px 16px',
              borderRadius: 10,
              textAlign: 'center',
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: '1.35rem', fontWeight: 900 }}>{filteredBooks.length}</div>
            <div style={{ fontSize: '0.72rem', opacity: 0.9 }}>Đầu sách</div>
          </div>
        </div>

        {/* Mobile Filter Backdrop */}
        {mobileFilterOpen && (
          <div className="st-filter-backdrop" onClick={() => setMobileFilterOpen(false)} />
        )}

        <div className="st-catalog">
          {/* LEFT FILTER SIDEBAR */}
          <aside className={`st-filter ${mobileFilterOpen ? 'open' : ''}`} aria-label="Bộ lọc sách">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 0 8px',
                borderBottom: '1px solid #ececec',
              }}
            >
              <strong style={{ fontSize: '0.92rem', color: '#c92127', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <SlidersHorizontal size={16} /> BỘ LỌC TÌM KIẾM
              </strong>
              <div style={{ display: 'flex', gap: 6 }}>
                {activeChips.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    title="Xóa bộ lọc"
                    style={{
                      border: 'none',
                      background: 'none',
                      color: '#777',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    <RotateCcw size={13} /> Đặt lại
                  </button>
                )}
                {mobileFilterOpen && (
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    style={{ border: 'none', background: 'none', cursor: 'pointer' }}
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            </div>

            {/* Wishlist Toggle */}
            <div className="st-filter-group">
              <label className={`st-check ${savedOnly ? 'active' : ''}`}>
                <input
                  type="checkbox"
                  checked={savedOnly}
                  onChange={(e) => {
                    setSavedOnly(e.target.checked);
                    setCurrentPage(1);
                  }}
                />
                <Heart size={14} fill={savedOnly ? '#e11d48' : 'none'} color="#e11d48" />
                <span>Chỉ sách đã yêu thích</span>
                <span className="count">{wishlistIds.length}</span>
              </label>
            </div>

            {/* Category */}
            <div className="st-filter-group">
              <h4>Nhóm sản phẩm</h4>
              <label className={`st-check ${selectedCategory === 'all' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="st-cat"
                  checked={selectedCategory === 'all'}
                  onChange={() => {
                    setSelectedCategory('all');
                    setCurrentPage(1);
                  }}
                />
                <span>Tất cả danh mục</span>
                <span className="count">{allBooks.length}</span>
              </label>
              {categories.map((cat) => (
                <label
                  key={cat.id}
                  className={`st-check ${String(selectedCategory) === String(cat.id) ? 'active' : ''}`}
                >
                  <input
                    type="radio"
                    name="st-cat"
                    checked={String(selectedCategory) === String(cat.id)}
                    onChange={() => {
                      setSelectedCategory(String(cat.id));
                      setCurrentPage(1);
                    }}
                  />
                  <span>{cat.name}</span>
                  <span className="count">{categoryCounts[String(cat.id)] || 0}</span>
                </label>
              ))}
            </div>

            {/* Availability */}
            <div className="st-filter-group">
              <h4>Tình trạng kệ sách</h4>
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'available', label: 'Sẵn sàng mượn ngay' },
                { id: 'out_of_stock', label: 'Tạm hết bản in' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`st-check ${availabilityFilter === opt.id ? 'active' : ''}`}
                >
                  <input
                    type="radio"
                    name="st-avail"
                    checked={availabilityFilter === opt.id}
                    onChange={() => {
                      setAvailabilityFilter(opt.id);
                      setCurrentPage(1);
                    }}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            {/* Price Range */}
            <div className="st-filter-group">
              <h4>Khoảng giá bìa</h4>
              {[
                { id: 'all', label: 'Mọi mức giá' },
                { id: 'under-120', label: 'Dưới 120.000đ' },
                { id: '120-220', label: '120.000đ – 220.000đ' },
                { id: 'over-220', label: 'Trên 220.000đ' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`st-check ${priceFilter === opt.id ? 'active' : ''}`}
                >
                  <input
                    type="radio"
                    name="st-price"
                    checked={priceFilter === opt.id}
                    onChange={() => {
                      setPriceFilter(opt.id);
                      setCurrentPage(1);
                    }}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            {/* Rating */}
            <div className="st-filter-group">
              <h4>Đánh giá độc giả</h4>
              {[
                { id: 'all', label: 'Tất cả đánh giá' },
                { id: '4.8', label: 'Từ 4.8 sao trở lên' },
                { id: '4.5', label: 'Từ 4.5 sao trở lên' },
                { id: '4.0', label: 'Từ 4.0 sao trở lên' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`st-check ${ratingFilter === opt.id ? 'active' : ''}`}
                >
                  <input
                    type="radio"
                    name="st-rate"
                    checked={ratingFilter === opt.id}
                    onChange={() => {
                      setRatingFilter(opt.id);
                      setCurrentPage(1);
                    }}
                  />
                  {opt.id !== 'all' && <Star size={13} fill="#f7b500" color="#f7b500" />}
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            {/* Publish Year */}
            <div className="st-filter-group">
              <h4>Năm xuất bản</h4>
              {[
                { id: 'all', label: 'Tất cả các năm' },
                { id: '2024-2026', label: 'Mới nhất (2024 – 2026)' },
                { id: '2020-2023', label: 'Giai đoạn 2020 – 2023' },
                { id: 'before-2020', label: 'Trước năm 2020' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`st-check ${yearFilter === opt.id ? 'active' : ''}`}
                >
                  <input
                    type="radio"
                    name="st-year"
                    checked={yearFilter === opt.id}
                    onChange={() => {
                      setYearFilter(opt.id);
                      setCurrentPage(1);
                    }}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </aside>

          {/* RIGHT CATALOG CONTENT */}
          <div>
            {/* Inline quick search inside catalog */}
            <div
              className="st-card"
              style={{ padding: 10, marginBottom: 10, display: 'flex', gap: 8, alignItems: 'center' }}
            >
              <div className="st-search" style={{ flex: 1 }}>
                <select
                  aria-label="Lọc theo trường"
                  value={searchScope}
                  onChange={(e) => {
                    setSearchScope(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="all">Tất cả</option>
                  <option value="title">Tên sách</option>
                  <option value="author">Tác giả</option>
                  <option value="isbn">ISBN</option>
                </select>
                <input
                  type="text"
                  placeholder="Lọc nhanh tên sách, tác giả, nhà xuất bản, ISBN..."
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setCurrentPage(1);
                  }}
                />
                {keyword && (
                  <button
                    type="button"
                    onClick={() => setKeyword('')}
                    aria-label="Xóa từ khóa"
                    style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '0 6px', color: '#888' }}
                  >
                    <X size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleVoiceSearch}
                  title="Tìm bằng giọng nói"
                  style={{
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    padding: '0 10px',
                    color: isListening ? '#c92127' : '#888',
                  }}
                >
                  {isListening ? <MicOff size={17} /> : <Mic size={17} />}
                </button>
              </div>

              <button
                type="button"
                className={ebookOnly ? 'st-btn st-btn-red' : 'st-btn st-btn-outline'}
                onClick={() => {
                  setEbookOnly((v) => !v);
                  setCurrentPage(1);
                }}
                style={{ whiteSpace: 'nowrap', padding: '8px 12px', fontSize: '0.82rem' }}
                title="Chỉ hiển thị sách có bản Ebook PDF đọc trực tuyến"
              >
                <BookOpen size={15} /> Tủ Ebook ({allBooks.filter((b) => b.hasEbook).length})
              </button>

              <button
                type="button"
                className="st-btn st-btn-outline st-mobile-filter-btn"
                onClick={() => setMobileFilterOpen(true)}
              >
                <SlidersHorizontal size={15} /> Bộ lọc
              </button>
            </div>

            {/* Sort Bar */}
            <div className="st-sortbar">
              <span className="st-sortbar-label">Sắp xếp theo:</span>
              <div className="st-tabs">
                {[
                  { id: 'rating_desc', label: 'Đánh giá cao' },
                  { id: 'newest', label: 'Mới nhất' },
                  { id: 'price_asc', label: 'Giá thấp → cao' },
                  { id: 'price_desc', label: 'Giá cao → thấp' },
                  { id: 'title_asc', label: 'Tên A–Z' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`st-tab ${sortBy === s.id ? 'active' : ''}`}
                    onClick={() => {
                      setSortBy(s.id);
                      setCurrentPage(1);
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <span className="spacer" />
              <span className="st-result-count">
                Hiển thị <b>{pagedBooks.length}</b> / {filteredBooks.length} sách
              </span>
            </div>

            {/* Active Filter Chips */}
            {activeChips.length > 0 && (
              <div className="st-chips">
                {activeChips.map((chip, i) => (
                  <button key={i} type="button" className="st-chip" onClick={chip.clear}>
                    {chip.label} <X size={13} />
                  </button>
                ))}
                <button
                  type="button"
                  className="st-chip"
                  style={{ background: '#fdecec', fontWeight: 800 }}
                  onClick={handleResetFilters}
                >
                  Xóa tất cả
                </button>
              </div>
            )}

            {/* Book Grid */}
            {loading ? (
              <div className="st-grid cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="st-skel" style={{ height: 340 }} />
                ))}
              </div>
            ) : pagedBooks.length === 0 ? (
              <div className="st-empty">
                <BookOpen size={44} color="#ccc" />
                <h3>Không tìm thấy cuốn sách phù hợp</h3>
                <p>Thử thay đổi từ khóa hoặc đặt lại bộ lọc để xem toàn bộ kho sách.</p>
                <button
                  type="button"
                  className="st-btn st-btn-red"
                  style={{ marginTop: 12 }}
                  onClick={handleResetFilters}
                >
                  <RotateCcw size={15} /> Xem toàn bộ kho sách
                </button>
              </div>
            ) : (
              <>
                <div className="st-grid cols-4">
                  {pagedBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onSelect={onSelectBook}
                      onBorrow={onBorrowClick}
                      isSaved={wishlistIds.includes(String(book.id))}
                      onToggleWishlist={onToggleWishlist}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="st-pagination" role="navigation" aria-label="Phân trang">
                    <button
                      type="button"
                      className="st-page-btn"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setCurrentPage((p) => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <ChevronLeft size={16} />
                    </button>

                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`st-page-btn ${p === safePage ? 'active' : ''}`}
                        onClick={() => {
                          setCurrentPage(p);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        {p}
                      </button>
                    ))}

                    <button
                      type="button"
                      className="st-page-btn"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setCurrentPage((p) => Math.min(totalPages, p + 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
