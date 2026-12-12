import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Zap,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Flame,
  TrendingUp,
  Award,
  BookOpen,
  Truck,
  ShieldCheck,
  QrCode,
  RefreshCw,
  Code,
  Cpu,
  Atom,
  Feather,
  Compass,
  Layers,
  Star,
  ShoppingBag,
  Tag,
  Building2,
} from 'lucide-react';
import { graphqlQuery } from '../services/api';
import { GET_BOOKS, GET_CATEGORIES } from '../services/graphqlQueries';
import BookCard from '../components/BookCard';

const CATEGORY_STYLES = [
  { icon: Code, bg: 'linear-gradient(135deg, #2563eb, #0ea5e9)' },
  { icon: Cpu, bg: 'linear-gradient(135deg, #7c3aed, #ec4899)' },
  { icon: TrendingUp, bg: 'linear-gradient(135deg, #059669, #10b981)' },
  { icon: BookOpen, bg: 'linear-gradient(135deg, #f59e0b, #ef4444)' },
  { icon: Atom, bg: 'linear-gradient(135deg, #0891b2, #3b82f6)' },
  { icon: Feather, bg: 'linear-gradient(135deg, #e11d48, #fb7185)' },
  { icon: Compass, bg: 'linear-gradient(135deg, #d97706, #b45309)' },
  { icon: Layers, bg: 'linear-gradient(135deg, #c92127, #f7941d)' },
];

const FALLBACK_COVERS = [
  'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1491841550275-ad7854e35ca6?w=500&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=500&auto=format&fit=crop&q=80',
];

function useFlashCountdown(endTimeStr) {
  const [left, setLeft] = useState({ h: '02', m: '45', s: '00' });
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      let target = null;
      if (endTimeStr && String(endTimeStr).trim()) {
        const parsed = new Date(endTimeStr);
        if (!Number.isNaN(parsed.getTime()) && parsed > now) {
          target = parsed;
        }
      }
      if (!target) {
        // Countdown to the next 3-hour slot boundary
        const nextHour = Math.ceil((now.getHours() + 1) / 3) * 3;
        target = new Date(now);
        target.setHours(nextHour, 0, 0, 0);
      }
      const diff = Math.max(0, Math.floor((target - now) / 1000));
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      setLeft({ h, m, s });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endTimeStr]);
  return left;
}

export default function HomeView({
  onSelectBook,
  onBorrowClick,
  onOpenAi,
  onGoCatalog,
  settings,
  stats,
  wishlistIds = [],
  onToggleWishlist,
}) {
  const [allBooks, setAllBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [publishers, setPublishers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [slideIdx, setSlideIdx] = useState(0);
  const [trendTab, setTrendTab] = useState('featured');
  const [rankIdx, setRankIdx] = useState(0);

  const flashScrollRef = useRef(null);
  const countdown = useFlashCountdown(settings?.flashSaleEndTime);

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
        setPublishers(catRes?.publishers || []);
      })
      .catch((err) => console.error('Lỗi tải dữ liệu trang chủ:', err))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-advance hero slider every 5.5s
  useEffect(() => {
    const id = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % 3);
    }, 5500);
    return () => clearInterval(id);
  }, []);

  const flashSaleEnabled = settings?.flashSaleEnabled !== false;
  const flashSaleTitle = settings?.flashSaleTitle || 'FLASH SALE • SÁCH HOT HÔM NAY';
  const flashSaleDiscount = Number(settings?.flashSaleDiscountPercent || 0) || null;

  const flashBooks = useMemo(() => {
    const rawIds = (settings?.flashSaleBookIds || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (rawIds.length > 0 && allBooks.length > 0) {
      const byId = new Map(allBooks.map((b) => [String(b.id), b]));
      const picked = rawIds.map((id) => byId.get(id)).filter(Boolean);
      if (picked.length > 0) return picked;
    }
    return [...allBooks]
      .filter((b) => (b.availableCopies ?? 0) > 0)
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 10);
  }, [allBooks, settings?.flashSaleBookIds]);

  const topRankedBooks = useMemo(() => {
    return [...allBooks]
      .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.publishYear || 0) - (a.publishYear || 0))
      .slice(0, 5);
  }, [allBooks]);

  const trendBooks = useMemo(() => {
    if (trendTab === 'featured') {
      return [...allBooks].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 10);
    }
    if (trendTab === 'newest') {
      return [...allBooks]
        .sort((a, b) => (b.publishYear || 0) - (a.publishYear || 0) || Number(b.id) - Number(a.id))
        .slice(0, 10);
    }
    if (trendTab === 'ebook') {
      return allBooks.filter((b) => Boolean(b.hasEbook)).slice(0, 10);
    }
    if (trendTab === 'top5star') {
      return allBooks.filter((b) => (b.rating || 0) >= 4.8).slice(0, 10);
    }
    return allBooks.filter((b) => String(b.category?.id) === String(trendTab)).slice(0, 10);
  }, [allBooks, trendTab]);

  const heroCovers = (offset) => {
    const cleanBooks = allBooks
      .map((b) => b.coverImage)
      .filter((u) => u && !u.includes('1516321318423'));
    const picks = cleanBooks.slice(offset, offset + 3);
    return picks.length === 3 ? picks : FALLBACK_COVERS;
  };

  const slides = [
    {
      bg: 'linear-gradient(120deg, #b91c1c 0%, #dc2626 52%, #f97316 100%)',
      kicker: 'SIÊU HỘI SÁCH SỐ 2026',
      titlePrefix: 'Kho Sách Tinh Hoa — ',
      titleAccent: 'Mượn Chỉ 2.000đ/Ngày',
      desc: `Hơn ${stats?.totalBooks || allBooks.length || 100} đầu sách công nghệ, kinh tế, văn học & kỹ năng tuyển chọn. Quét mã VietQR duyệt tự động trong 5 giây.`,
      cta1: 'Khám phá kho sách',
      cta1Action: () => onGoCatalog && onGoCatalog('', null, false),
      cta2: 'Săn sách HOT',
      cta2Action: () =>
        document.getElementById('st-flash-sale')?.scrollIntoView({ behavior: 'smooth' }),
      covers: heroCovers(0),
    },
    {
      bg: 'linear-gradient(120deg, #0f172a 0%, #1d4ed8 55%, #0284c7 100%)',
      kicker: 'BỘ SƯU TẬP CNTT & AI',
      titlePrefix: 'Tủ Sách Lập Trình & ',
      titleAccent: 'Trí Tuệ Nhân Tạo',
      desc: 'Clean Code, Spring Boot, Machine Learning, Kiến trúc hệ thống — giáo trình cập nhật mới nhất cho sinh viên & kỹ sư.',
      cta1: 'Xem sách CNTT',
      cta1Action: () => onGoCatalog && onGoCatalog('', categories[0]?.id || '1', false),
      cta2: 'Hỏi Trợ lý AI',
      cta2Action: () => onOpenAi && onOpenAi(),
      covers: heroCovers(3),
    },
    {
      bg: 'linear-gradient(120deg, #9d174d 0%, #e11d48 55%, #f59e0b 100%)',
      kicker: 'VĂN HỌC • KỸ NĂNG • KINH TẾ',
      titlePrefix: 'Top Sách Bán Chạy ',
      titleAccent: 'Đánh Giá 4.9★',
      desc: 'Đắc Nhân Tâm, Atomic Habits, Nhà Giả Kim, Sapiens cùng hàng chục kiệt tác kinh điển luôn sẵn trên kệ.',
      cta1: 'Xem Bảng Xếp Hạng',
      cta1Action: () =>
        document.getElementById('st-ranking')?.scrollIntoView({ behavior: 'smooth' }),
      cta2: 'Tất cả danh mục',
      cta2Action: () => onGoCatalog && onGoCatalog('', null, false),
      covers: heroCovers(6),
    },
  ];

  const scrollFlash = (dir) => {
    if (!flashScrollRef.current) return;
    flashScrollRef.current.scrollBy({ left: dir * 480, behavior: 'smooth' });
  };

  const activeRankedBook = topRankedBooks[rankIdx] || topRankedBooks[0];

  return (
    <div className="st-page">
      <div className="st-container">
        {/* 1. HERO SLIDER + 2 SIDE PROMO BANNERS (Fahasa / Tiki Style) */}
        <section className="st-hero" aria-label="Khuyến mãi nổi bật">
          <div className="st-hero-slider">
            {slides.map((s, idx) => (
              <div
                key={idx}
                className={`st-hero-slide ${idx === slideIdx ? 'active' : ''}`}
                style={{ background: s.bg }}
              >
                <div>
                  <span className="st-hero-kicker">
                    <Flame size={13} /> {s.kicker}
                  </span>
                  <h1 className="st-hero-title">
                    {s.titlePrefix}
                    <em>{s.titleAccent}</em>
                  </h1>
                  <p className="st-hero-desc">{s.desc}</p>
                  <div className="st-hero-cta">
                    <button type="button" className="st-btn st-btn-white" onClick={s.cta1Action}>
                      {s.cta1} <ChevronRight size={16} />
                    </button>
                    <button type="button" className="st-btn st-btn-line" onClick={s.cta2Action}>
                      {s.cta2}
                    </button>
                  </div>
                </div>

                <div className="st-hero-books" aria-hidden="true">
                  {s.covers.map((src, cIdx) => (
                    <img key={cIdx} src={src} alt="" />
                  ))}
                </div>
              </div>
            ))}

            <button
              type="button"
              className="st-hero-nav prev"
              onClick={() => setSlideIdx((p) => (p + 2) % 3)}
              aria-label="Slide trước"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className="st-hero-nav next"
              onClick={() => setSlideIdx((p) => (p + 1) % 3)}
              aria-label="Slide tiếp theo"
            >
              <ChevronRight size={20} />
            </button>

            <div className="st-hero-dots">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={idx === slideIdx ? 'active' : ''}
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Chuyển slide ${idx + 1}`}
                />
              ))}
            </div>
          </div>

          {/* Right stacked colorful promo banners */}
          <div className="st-hero-side">
            <button
              type="button"
              className="st-side-banner"
              style={{ background: 'linear-gradient(135deg, #f97316, #ea580c 60%, #c2410c)' }}
              onClick={() => onGoCatalog && onGoCatalog('', null, false)}
            >
              <h3>VietQR SePay Tự Động</h3>
              <p>Quét mã thanh toán phí thuê 2.000đ/ngày, tự động duyệt phiếu tức thì 24/7.</p>
              <span className="pill" style={{ color: '#c2410c' }}>
                Mượn sách ngay →
              </span>
              <QrCode size={96} className="deco" />
            </button>

            <button
              type="button"
              className="st-side-banner"
              style={{ background: 'linear-gradient(135deg, #6d28d9, #4f46e5 55%, #0284c7)' }}
              onClick={() => onOpenAi && onOpenAi()}
            >
              <h3>Trợ Lý Sách AI 24/7</h3>
              <p>Chưa biết đọc cuốn nào? Nhắn ngay để AI gợi ý lộ trình học &amp; vị trí kệ sách.</p>
              <span className="pill" style={{ color: '#4f46e5' }}>
                Chat miễn phí →
              </span>
              <Sparkles size={96} className="deco" />
            </button>
          </div>
        </section>

        {/* 2. SERVICE PILLARS STRIP */}
        <section className="st-section st-services" aria-label="Cam kết dịch vụ">
          <div className="st-service">
            <div className="ico" style={{ background: '#fdecec', color: '#c92127' }}>
              <Tag size={20} />
            </div>
            <div>
              <b>Phí thuê siêu rẻ</b>
              <span>Chỉ 2.000đ/ngày • Mượn tới {settings?.maxBorrowLimit || 5} cuốn</span>
            </div>
          </div>
          <div className="st-service">
            <div className="ico" style={{ background: '#eff6ff', color: '#0b74e5' }}>
              <QrCode size={20} />
            </div>
            <div>
              <b>Thanh toán VietQR 24/7</b>
              <span>SePay khớp lệnh tự động trong 5 giây</span>
            </div>
          </div>
          <div className="st-service">
            <div className="ico" style={{ background: '#ecfdf5', color: '#0f9d58' }}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <b>100% Sách bản quyền</b>
              <span>{stats?.totalCopies || 520}+ bản in tuyển chọn, bảo quản mới</span>
            </div>
          </div>
          <div className="st-service">
            <div className="ico" style={{ background: '#fff7ed', color: '#ea580c' }}>
              <RefreshCw size={20} />
            </div>
            <div>
              <b>Gia hạn online 1 chạm</b>
              <span>Tự động cộng thêm ngày khi thanh toán</span>
            </div>
          </div>
        </section>

        {/* 3. CATEGORY SHORTCUT ICONS */}
        <section className="st-section st-block">
          <div className="st-block-head">
            <h2 className="st-block-title">
              <span className="ico" style={{ background: 'linear-gradient(135deg,#c92127,#f7941d)' }}>
                <Layers size={18} />
              </span>
              Danh Mục Sách Nổi Bật
            </h2>
            <button
              type="button"
              className="st-link-more"
              onClick={() => onGoCatalog && onGoCatalog('', null, false)}
            >
              Xem tất cả danh mục <ChevronRight size={16} />
            </button>
          </div>
          <div className="st-block-body">
            <div className="st-cat-grid">
              {categories.slice(0, 7).map((cat, idx) => {
                const st = CATEGORY_STYLES[idx % CATEGORY_STYLES.length];
                const IconComp = st.icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className="st-cat-item"
                    onClick={() => onGoCatalog && onGoCatalog('', cat.id, false)}
                  >
                    <div className="st-cat-icon" style={{ background: st.bg }}>
                      <IconComp size={28} />
                    </div>
                    <span className="st-cat-name">{cat.name}</span>
                    <span className="st-cat-count">{cat.bookCount || 12} đầu sách</span>
                  </button>
                );
              })}
              <button
                type="button"
                className="st-cat-item"
                onClick={() => onGoCatalog && onGoCatalog('', null, false)}
              >
                <div className="st-cat-icon" style={{ background: CATEGORY_STYLES[7].bg }}>
                  <Layers size={28} />
                </div>
                <span className="st-cat-name">Tất cả kho sách</span>
                <span className="st-cat-count">{stats?.totalBooks || allBooks.length || 100}+ cuốn</span>
              </button>
            </div>
          </div>
        </section>

        {/* 4. FLASH SALE / SÁCH HOT HÔM NAY */}
        {flashSaleEnabled && (
        <section id="st-flash-sale" className="st-section st-flash">
          <div className="st-flash-head">
            <div className="st-flash-title">
              <h2>
                <Zap size={24} />
                {flashSaleTitle}
              </h2>
              <div className="st-countdown" aria-label="Thời gian còn lại">
                <span>Kết thúc trong</span>
                <b>{countdown.h}</b>:<b>{countdown.m}</b>:<b>{countdown.s}</b>
              </div>
            </div>
            <button
              type="button"
              className="st-link-more"
              onClick={() => onGoCatalog && onGoCatalog('', null, false)}
            >
              Xem tất cả <ChevronRight size={16} />
            </button>
          </div>

          <div className="st-flash-body">
            {loading ? (
              <div className="st-grid">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="st-skel" style={{ height: 320 }} />
                ))}
              </div>
            ) : (
              <div className="st-scroll-wrap">
                <button
                  type="button"
                  className="st-scroll-arrow left"
                  onClick={() => scrollFlash(-1)}
                  aria-label="Cuộn trái"
                >
                  <ChevronLeft size={20} />
                </button>
                <div className="st-row-scroll" ref={flashScrollRef}>
                  {flashBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onSelect={onSelectBook}
                      onBorrow={onBorrowClick}
                      isSaved={wishlistIds.includes(String(book.id))}
                      onToggleWishlist={onToggleWishlist}
                      showStockBar
                      badgeType="hot"
                      discountPercent={flashSaleDiscount}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="st-scroll-arrow right"
                  onClick={() => scrollFlash(1)}
                  aria-label="Cuộn phải"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </div>
        </section>
        )}

        {/* 5. 3 COLORFUL PROMO / COLLECTION BANNERS */}
        <section className="st-section st-promo-row" aria-label="Bộ sưu tập nổi bật">
          <button
            type="button"
            className="st-promo"
            style={{ background: 'linear-gradient(125deg, #0284c7, #2563eb)' }}
            onClick={() => onGoCatalog && onGoCatalog('', categories[0]?.id || '1', false)}
          >
            <div>
              <h4>TỦ SÁCH LẬP TRÌNH &amp; AI</h4>
              <p>Giáo trình Java, Spring Boot, Machine Learning chuẩn đại học</p>
            </div>
            <span className="code">KHÁM PHÁ NGAY →</span>
            <Code size={82} className="deco" />
          </button>

          <button
            type="button"
            className="st-promo"
            style={{ background: 'linear-gradient(125deg, #059669, #0d9488)' }}
            onClick={() => onGoCatalog && onGoCatalog('', categories[2]?.id || '3', false)}
          >
            <div>
              <h4>KINH TẾ &amp; KỸ NĂNG SỐNG</h4>
              <p>Tư duy quản trị, tài chính cá nhân &amp; phát triển bản thân</p>
            </div>
            <span className="code">XEM BỘ SƯU TẬP →</span>
            <TrendingUp size={82} className="deco" />
          </button>

          <button
            type="button"
            className="st-promo"
            style={{ background: 'linear-gradient(125deg, #be123c, #e11d48)' }}
            onClick={() => onGoCatalog && onGoCatalog('', categories[5]?.id || '6', false)}
          >
            <div>
              <h4>VĂN HỌC &amp; TRIẾT HỌC</h4>
              <p>Những tác phẩm kinh điển vượt thời gian Việt Nam &amp; Thế giới</p>
            </div>
            <span className="code">ĐỌC NGAY HÔM NAY →</span>
            <Feather size={82} className="deco" />
          </button>
        </section>

        {/* 6. XU HƯỚNG ĐỌC SÁCH (TABBED 5-COLUMN GRID) */}
        <section className="st-section st-block">
          <div className="st-block-head" style={{ flexWrap: 'wrap' }}>
            <h2 className="st-block-title">
              <span className="ico" style={{ background: '#fcdde2', color: '#c92127' }}>
                <TrendingUp size={18} />
              </span>
              Xu Hướng Đọc Sách
            </h2>
            <div className="st-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={trendTab === 'featured'}
                className={`st-tab ${trendTab === 'featured' ? 'active' : ''}`}
                onClick={() => setTrendTab('featured')}
              >
                Nổi bật nhất
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={trendTab === 'newest'}
                className={`st-tab ${trendTab === 'newest' ? 'active' : ''}`}
                onClick={() => setTrendTab('newest')}
              >
                Sách mới về
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={trendTab === 'ebook'}
                className={`st-tab ${trendTab === 'ebook' ? 'active' : ''}`}
                onClick={() => setTrendTab('ebook')}
              >
                Ebook Đọc Ngay
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={trendTab === 'top5star'}
                className={`st-tab ${trendTab === 'top5star' ? 'active' : ''}`}
                onClick={() => setTrendTab('top5star')}
              >
                Đánh giá 4.8★+
              </button>
              {categories.slice(0, 3).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={trendTab === String(cat.id)}
                  className={`st-tab ${trendTab === String(cat.id) ? 'active' : ''}`}
                  onClick={() => setTrendTab(String(cat.id))}
                >
                  {cat.name.split('&')[0].trim()}
                </button>
              ))}
            </div>
          </div>

          <div className="st-block-body">
            {loading ? (
              <div className="st-grid">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
                  <div key={i} className="st-skel" style={{ height: 320 }} />
                ))}
              </div>
            ) : (
              <div className="st-grid">
                {trendBooks.map((book) => (
                  <BookCard
                    key={book.id}
                    book={book}
                    onSelect={onSelectBook}
                    onBorrow={onBorrowClick}
                    isSaved={wishlistIds.includes(String(book.id))}
                    onToggleWishlist={onToggleWishlist}
                    badgeType={trendTab === 'newest' ? 'new' : null}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="st-block-foot">
            <button
              type="button"
              className="st-btn st-btn-outline"
              style={{ minWidth: 220 }}
              onClick={() =>
                onGoCatalog &&
                onGoCatalog(
                  '',
                  ['featured', 'newest', 'ebook', 'top5star'].includes(trendTab) ? null : trendTab,
                  false
                )
              }
            >
              Xem thêm toàn bộ kho sách <ChevronRight size={16} />
            </button>
          </div>
        </section>

        {/* 7. BẢNG XẾP HẠNG SÁCH ĐƯỢC YÊU THÍCH (Fahasa Split Showcase) */}
        {topRankedBooks.length > 0 && (
          <section id="st-ranking" className="st-section st-block">
            <div
              className="st-block-head"
              style={{
                background: 'linear-gradient(90deg, #1f1f1f 0%, #3b1c1e 65%, #7f1d1d 100%)',
                color: '#fff',
              }}
            >
              <h2 className="st-block-title" style={{ color: '#fff' }}>
                <span className="ico" style={{ background: '#ffd400', color: '#7a1a00' }}>
                  <Award size={19} />
                </span>
                Bảng Xếp Hạng Sách Được Yêu Thích Tuần Này
              </h2>
              <button
                type="button"
                className="st-link-more"
                style={{ color: '#ffd400' }}
                onClick={() => onGoCatalog && onGoCatalog('', null, false)}
              >
                Xem bảng đầy đủ <ChevronRight size={16} />
              </button>
            </div>

            <div className="st-block-body">
              <div className="st-rank">
                <div className="st-rank-list">
                  {topRankedBooks.map((b, i) => (
                    <button
                      key={b.id}
                      type="button"
                      className={`st-rank-item ${i === rankIdx ? 'active' : ''}`}
                      onMouseEnter={() => setRankIdx(i)}
                      onClick={() => onSelectBook && onSelectBook(b)}
                    >
                      <span className="st-rank-no">{String(i + 1).padStart(2, '0')}</span>
                      <img src={b.coverImage || FALLBACK_COVERS[0]} alt={b.title} loading="lazy" />
                      <div className="st-rank-info">
                        <b>{b.title}</b>
                        <span>
                          {b.author?.name || 'Nhiều tác giả'} • ★ {Number(b.rating || 4.9).toFixed(1)}
                        </span>
                      </div>
                      <span style={{ color: '#c92127', fontWeight: 800, fontSize: '0.85rem', flexShrink: 0 }}>
                        {Number(b.price || 150000).toLocaleString('vi-VN')}đ
                      </span>
                    </button>
                  ))}
                </div>

                {activeRankedBook && (
                  <div className="st-rank-preview">
                    <img
                      src={activeRankedBook.coverImage || FALLBACK_COVERS[0]}
                      alt={activeRankedBook.title}
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                        <span
                          style={{
                            background: '#c92127',
                            color: '#fff',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 999,
                          }}
                        >
                          TOP #{rankIdx + 1}
                        </span>
                        <span className="st-stars" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#b45309' }}>
                          <Star size={13} fill="#f7b500" color="#f7b500" />
                          {Number(activeRankedBook.rating || 4.9).toFixed(1)} / 5.0
                        </span>
                      </div>

                      <h3>{activeRankedBook.title}</h3>
                      <div className="st-kv">
                        Tác giả: <b>{activeRankedBook.author?.name || 'Nhiều tác giả'}</b>
                      </div>
                      <div className="st-kv">
                        Nhà xuất bản: <b>{activeRankedBook.publisher?.name || 'NXB Tổng Hợp'}</b>
                      </div>
                      <div className="st-kv">
                        Vị trí kệ: <b>{activeRankedBook.shelfLocation || 'Khu trung tâm'}</b> • Còn{' '}
                        <b style={{ color: '#0f9d58' }}>{activeRankedBook.availableCopies} bản</b>
                      </div>

                      <div className="st-price-row" style={{ marginTop: 10 }}>
                        <span className="st-price" style={{ fontSize: '1.25rem' }}>
                          2.000<small>đ/ngày</small>
                        </span>
                        <span style={{ fontSize: '0.8rem', color: '#777' }}>
                          (Giá bìa {Number(activeRankedBook.price || 150000).toLocaleString('vi-VN')}đ)
                        </span>
                      </div>

                      <p className="desc">
                        {activeRankedBook.description ||
                          'Ấn phẩm được đông đảo độc giả đánh giá cao, phù hợp cho học tập, nghiên cứu và phát triển kỹ năng thực chiến.'}
                      </p>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="st-btn st-btn-red"
                          disabled={(activeRankedBook.availableCopies ?? 0) <= 0}
                          onClick={() => onBorrowClick && onBorrowClick(activeRankedBook)}
                        >
                          <ShoppingBag size={15} /> Mượn ngay
                        </button>
                        <button
                          type="button"
                          className="st-btn st-btn-outline"
                          onClick={() => onSelectBook && onSelectBook(activeRankedBook)}
                        >
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 8. NHÀ XUẤT BẢN ĐỐI TÁC */}
        {publishers.length > 0 && (
          <section className="st-section st-block">
            <div className="st-block-head">
              <h2 className="st-block-title">
                <span className="ico" style={{ background: '#0b74e5' }}>
                  <Building2 size={18} />
                </span>
                Nhà Xuất Bản &amp; Đối Tác Nổi Bật
              </h2>
            </div>
            <div className="st-block-body">
              <div className="st-brands">
                {publishers.slice(0, 6).map((pub) => (
                  <button
                    key={pub.id}
                    type="button"
                    className="st-brand"
                    onClick={() => onGoCatalog && onGoCatalog(pub.name, null, false)}
                  >
                    {pub.name}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 9. AI SMART LIBRARIAN CTA BANNER */}
        <section className="st-section st-ai-banner">
          <div>
            <h3>Chưa biết chọn cuốn sách nào phù hợp mục tiêu học tập?</h3>
            <p>
              Trò chuyện trực tiếp với Trợ Lý Thủ Thư AI để nhận lộ trình đọc cá nhân hóa, tra nhanh
              vị trí kệ sách và ước tính chi phí thuê ngay lập tức.
            </p>
            <div className="st-ai-chips">
              <span>“Gợi ý sách học Java &amp; Spring Boot”</span>
              <span>“Sách phát triển bản thân hay nhất”</span>
              <span>“Phí thuê 14 ngày bao nhiêu?”</span>
            </div>
          </div>
          <button
            type="button"
            className="st-btn"
            style={{ background: '#ffd400', color: '#6b1600', padding: '12px 22px', fontSize: '0.95rem' }}
            onClick={() => onOpenAi && onOpenAi()}
          >
            <Sparkles size={18} /> Hỏi Trợ Lý AI Ngay
          </button>
        </section>
      </div>
    </div>
  );
}
