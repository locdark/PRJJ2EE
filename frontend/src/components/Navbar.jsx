import React, { useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  Search,
  Heart,
  ShoppingBag,
  Bell,
  User,
  LogOut,
  LogIn,
  Shield,
  LayoutGrid,
  ChevronDown,
  ChevronRight,
  Mic,
  MicOff,
  Flame,
  Sparkles,
  Tag,
  HelpCircle,
  Phone,
  Palette,
  Menu,
  X,
  Code,
  Cpu,
  TrendingUp,
  Atom,
  Feather,
  Compass,
  Layers,
} from 'lucide-react';
import { graphqlQuery } from '../services/api';
import { GET_CATEGORIES, GET_BOOKS } from '../services/graphqlQueries';
import { showToast } from './Toast';

const CATEGORY_ICON_MAP = {
  Code,
  Cpu,
  TrendingUp,
  BookOpen,
  Atom,
  Feather,
  Compass,
};

const THEME_OPTIONS = [
  { id: 'fahasa-red', label: 'Nhà Sách Đỏ (Fahasa)', swatch: '#c92127' },
  { id: 'emerald-scholar', label: 'Ngọc Bích Học Thuật', swatch: '#059669' },
  { id: 'oxford-navy', label: 'Oxford Hải Quân', swatch: '#1d4ed8' },
  { id: 'orange-white', label: 'Cam Trắng Ấm', swatch: '#ea580c' },
  { id: 'modern-dark', label: 'Tối Hiện Đại', swatch: '#0f172a' },
];

export default function Navbar({
  currentView,
  setCurrentView,
  user,
  onOpenAuth,
  onOpenProfile,
  onLogout,
  onOpenAi,
  onOpenAnnouncement,
  settings,
  currentTheme = 'fahasa-red',
  onSelectTheme,
  fontScale = '100%',
  onChangeFontScale,
  onQuickSearch,
  onGoCatalog,
  onSelectBook,
  onOpenPolicy,
  borrowCartCount = 0,
  wishlistCount = 0,
  onOpenWishlist,
}) {
  const [searchInput, setSearchInput] = useState('');
  const [searchScope, setSearchScope] = useState('all');
  const [isListening, setIsListening] = useState(false);

  const [megaOpen, setMegaOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [categories, setCategories] = useState([]);
  const [previewBooks, setPreviewBooks] = useState([]);
  const [activeMegaCat, setActiveMegaCat] = useState(null);

  const megaRef = useRef(null);
  const accountRef = useRef(null);

  const siteTitle = settings?.siteTitle || 'SmartLibrary';
  const siteSubtitle = settings?.siteSubtitle || 'Nhà Sách & Thư Viện Số';
  const phone = settings?.contactPhone || '1900 6868';
  const isStaff =
    !!user &&
    [
      'ADMIN',
      'ROLE_ADMIN',
      'LIBRARIAN',
      'ROLE_LIBRARIAN',
      'COLLABORATOR',
      'ROLE_COLLABORATOR',
    ].includes(String(user.role || '').toUpperCase());

  const getShortAccountLabel = (u) => {
    if (!u) return 'Tài khoản';
    const role = String(u.role || '').toUpperCase();
    if (role === 'ADMIN' || role === 'ROLE_ADMIN') return 'Admin';
    if (role === 'LIBRARIAN' || role === 'ROLE_LIBRARIAN') return 'Thủ thư';
    if (role === 'COLLABORATOR' || role === 'ROLE_COLLABORATOR') return 'CTV';
    const name = String(u.fullName || '').trim();
    if (!name) return (u.email || 'Tài khoản').split('@')[0];
    const parts = name.split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? parts[parts.length - 1] : parts[0];
  };

  // Load categories & preview books for the Fahasa-style Mega Menu
  useEffect(() => {
    let mounted = true;
    Promise.all([
      graphqlQuery(GET_CATEGORIES),
      graphqlQuery(GET_BOOKS, { page: 0, size: 40 }),
    ])
      .then(([catRes, bookRes]) => {
        if (!mounted) return;
        const cats = catRes?.categories || [];
        setCategories(cats);
        setPreviewBooks(bookRes?.books?.content || []);
        if (cats.length > 0) setActiveMegaCat(cats[0]);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e) => {
      if (megaRef.current && !megaRef.current.contains(e.target)) {
        setMegaOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setMegaOpen(false);
        setAccountOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (onQuickSearch) {
      onQuickSearch(searchInput.trim(), searchScope);
    } else if (onGoCatalog) {
      onGoCatalog(searchInput.trim(), null, false);
    }
    setMobileDrawerOpen(false);
  };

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
        showToast('Đang lắng nghe... Hãy nói tên sách hoặc tác giả!', 'info', 2200);
      };
      recognition.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript?.trim() || '';
        if (text) {
          setSearchInput(text);
          if (onQuickSearch) onQuickSearch(text, 'all');
          showToast(`Đã tìm theo giọng nói: "${text}"`, 'success', 2500);
        }
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleSelectCategory = (catId) => {
    setMegaOpen(false);
    setMobileDrawerOpen(false);
    if (onGoCatalog) {
      onGoCatalog('', catId, false);
    } else {
      setCurrentView('catalog');
    }
  };

  const megaBooksForActive = activeMegaCat
    ? previewBooks
        .filter((b) => String(b.category?.id) === String(activeMegaCat.id))
        .slice(0, 4)
    : previewBooks.slice(0, 4);

  return (
    <>
      {/* 1. Red E-Commerce Promo Topbar */}
      <div className="st-topbar">
        <div className="st-container st-topbar-inner">
          <div className="st-topbar-promo">
            <strong>HOT</strong>
            <span>
              Tuần lễ Sách Số • Thuê chỉ từ 2.000đ/ngày • Thanh toán VietQR SePay duyệt tự động 24/7
            </span>
          </div>
          <div className="st-topbar-links">
            <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('rules')}>
              <HelpCircle size={13} /> Quy định mượn
            </button>
            <button type="button" onClick={() => onOpenPolicy && onOpenPolicy('hours')}>
              <Phone size={13} /> Hotline: {phone}
            </button>
            {isStaff && (
              <button
                type="button"
                onClick={() => setCurrentView('dashboard')}
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  padding: '2px 10px',
                  borderRadius: 999,
                  fontWeight: 700,
                }}
              >
                <Shield size={13} /> Trang Quản Trị
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Sticky Main Header */}
      <header className="st-header">
        <div className="st-container st-header-main">
          {/* Mobile menu toggle */}
          <button
            type="button"
            className="st-icon-btn st-mobile-menu-btn"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Mở menu danh mục"
          >
            <Menu size={22} />
          </button>

          {/* Brand Logo */}
          <button
            type="button"
            className="st-logo"
            onClick={() => setCurrentView('home')}
            aria-label={`${siteTitle} - Trang chủ`}
          >
            <div className="st-logo-mark">
              <BookOpen size={22} strokeWidth={2.5} />
            </div>
            <div className="st-logo-text">
              <span className="st-logo-title">{siteTitle}</span>
              <span className="st-logo-sub">{siteSubtitle}</span>
            </div>
          </button>

          {/* Category Mega Menu Trigger */}
          <div ref={megaRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="st-cat-trigger"
              onClick={() => setMegaOpen((v) => !v)}
              aria-expanded={megaOpen}
              aria-haspopup="true"
            >
              <LayoutGrid size={22} color="#c92127" />
              <span>Danh mục</span>
              <ChevronDown
                size={15}
                style={{
                  transform: megaOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s',
                }}
              />
            </button>

            {megaOpen && (
              <div className="st-mega" role="menu">
                <div className="st-mega-side">
                  <button
                    type="button"
                    className={!activeMegaCat ? 'active' : ''}
                    onClick={() => handleSelectCategory(null)}
                  >
                    <Layers size={16} color="#c92127" />
                    <span>Tất cả sách ({previewBooks.length}+)</span>
                  </button>
                  {categories.map((cat) => {
                    const IconComp = CATEGORY_ICON_MAP[cat.icon] || BookOpen;
                    const isAct = activeMegaCat && String(activeMegaCat.id) === String(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={isAct ? 'active' : ''}
                        onMouseEnter={() => setActiveMegaCat(cat)}
                        onClick={() => handleSelectCategory(cat.id)}
                      >
                        <IconComp size={16} />
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {cat.name}
                        </span>
                        <ChevronRight size={14} style={{ opacity: 0.45 }} />
                      </button>
                    );
                  })}
                </div>

                <div className="st-mega-body">
                  {activeMegaCat && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h4 className="st-mega-title">{activeMegaCat.name}</h4>
                        <button
                          type="button"
                          className="st-link-more"
                          onClick={() => handleSelectCategory(activeMegaCat.id)}
                        >
                          Xem tất cả <ChevronRight size={15} />
                        </button>
                      </div>
                      <p className="st-mega-desc">
                        {activeMegaCat.description || 'Tuyển tập đầu sách bán chạy và được mượn nhiều nhất.'}
                      </p>
                      <div className="st-mega-books">
                        {megaBooksForActive.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            className="st-mega-book"
                            onClick={() => {
                              setMegaOpen(false);
                              if (onSelectBook) onSelectBook(b);
                            }}
                          >
                            <img src={b.coverImage} alt={b.title} loading="lazy" />
                            <span>{b.title}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Main E-Commerce Search Bar */}
          <form className="st-search" onSubmit={handleSearchSubmit} role="search">
            <select
              aria-label="Phạm vi tìm kiếm"
              value={searchScope}
              onChange={(e) => setSearchScope(e.target.value)}
            >
              <option value="all">Tất cả</option>
              <option value="title">Tên sách</option>
              <option value="author">Tác giả</option>
              <option value="isbn">Mã ISBN</option>
            </select>
            <input
              type="text"
              placeholder="Tìm sách, tác giả, ISBN..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button
              type="button"
              onClick={handleVoiceSearch}
              title="Tìm bằng giọng nói"
              aria-label="Tìm bằng giọng nói"
              style={{
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                padding: '0 8px',
                color: isListening ? '#c92127' : '#888',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              {isListening ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
            <button type="submit" className="st-search-btn" aria-label="Tìm kiếm">
              <Search size={17} />
            </button>
          </form>

          {/* Right Header Icon Actions */}
          <div className="st-header-actions">
            {settings?.popupNavButtonEnabled !== false && (
              <button
                type="button"
                className="st-icon-btn"
                onClick={() => onOpenAnnouncement && onOpenAnnouncement()}
                title="Thông báo & Ưu đãi"
              >
                <Bell size={21} />
                <span className="label">Thông báo</span>
              </button>
            )}

            <button
              type="button"
              className="st-icon-btn"
              onClick={() => (onOpenWishlist ? onOpenWishlist() : handleSelectCategory(null))}
              title="Tủ sách Yêu thích"
            >
              <Heart
                size={21}
                fill={wishlistCount > 0 ? '#e11d48' : 'none'}
                color={wishlistCount > 0 ? '#e11d48' : 'currentColor'}
              />
              {wishlistCount > 0 && <span className="st-badge-count">{wishlistCount}</span>}
              <span className="label">Yêu thích</span>
            </button>

            <button
              type="button"
              className={`st-icon-btn ${currentView === 'my-borrowings' ? 'active' : ''}`}
              onClick={() => {
                if (!user) onOpenAuth && onOpenAuth();
                else setCurrentView('my-borrowings');
              }}
              title="Giỏ mượn / Sách của tôi"
            >
              <ShoppingBag size={21} />
              {borrowCartCount > 0 && <span className="st-badge-count">{borrowCartCount}</span>}
              <span className="label">Giỏ mượn</span>
            </button>

            {/* Account & Theme Dropdown */}
            <div ref={accountRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="st-icon-btn"
                onClick={() => {
                  if (!user) onOpenAuth && onOpenAuth();
                  else setAccountOpen((v) => !v);
                }}
                aria-expanded={accountOpen}
              >
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.fullName || 'Avatar'}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '1.5px solid var(--border)',
                    }}
                  />
                ) : (
                  <User size={21} />
                )}
                <span className="label" style={{ maxWidth: 74, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {getShortAccountLabel(user)}
                </span>
              </button>

              {accountOpen && user && (
                <div className="st-dropdown">
                  <div style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
                    {user.avatar && (
                      <img
                        src={user.avatar}
                        alt=""
                        style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--border)' }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user.fullName || 'Độc giả'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user.email}
                      </div>
                    </div>
                  </div>
                  <div className="st-dropdown-sep" />
                  <button
                    type="button"
                    className="st-dropdown-item"
                    onClick={() => {
                      setAccountOpen(false);
                      onOpenProfile && onOpenProfile();
                    }}
                  >
                    <User size={16} /> Hồ sơ cá nhân &amp; Ảnh đại diện
                  </button>
                  <button
                    type="button"
                    className="st-dropdown-item"
                    onClick={() => {
                      setAccountOpen(false);
                      setCurrentView('my-borrowings');
                    }}
                  >
                    <ShoppingBag size={16} /> Sách đang mượn & Thanh toán
                  </button>
                  <button
                    type="button"
                    className="st-dropdown-item"
                    onClick={() => {
                      setAccountOpen(false);
                      onOpenWishlist && onOpenWishlist();
                    }}
                  >
                    <Heart size={16} /> Tủ sách Yêu thích ({wishlistCount})
                  </button>
                  {isStaff && (
                    <button
                      type="button"
                      className="st-dropdown-item"
                      onClick={() => {
                        setAccountOpen(false);
                        setCurrentView('dashboard');
                      }}
                    >
                      <Shield size={16} color="#c92127" /> Bảng Quản Trị Admin
                    </button>
                  )}

                  <div className="st-dropdown-sep" />
                  <div className="st-dropdown-label">
                    <Palette size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                    Giao diện & Cỡ chữ
                  </div>
                  <div style={{ display: 'flex', gap: 6, padding: '4px 10px 8px', flexWrap: 'wrap' }}>
                    {THEME_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        title={t.label}
                        onClick={() => onSelectTheme && onSelectTheme(t.id)}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: '999px',
                          background: t.swatch,
                          border: currentTheme === t.id ? '2.5px solid #111' : '2px solid #eee',
                          cursor: 'pointer',
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6, padding: '0 10px 8px' }}>
                    {['95%', '100%', '110%'].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => onChangeFontScale && onChangeFontScale(sc)}
                        style={{
                          flex: 1,
                          padding: '4px 0',
                          borderRadius: 6,
                          border: '1px solid #ddd',
                          background: fontScale === sc ? '#fdecec' : '#fff',
                          color: fontScale === sc ? '#c92127' : '#555',
                          fontWeight: 700,
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                        }}
                      >
                        {sc === '95%' ? 'A-' : sc === '100%' ? 'A' : 'A+'}
                      </button>
                    ))}
                  </div>

                  <div className="st-dropdown-sep" />
                  <button
                    type="button"
                    className="st-dropdown-item"
                    style={{ color: '#c92127', fontWeight: 700 }}
                    onClick={() => {
                      setAccountOpen(false);
                      onLogout && onLogout();
                    }}
                  >
                    <LogOut size={16} /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3. Quick Category & Promo Sub-Nav Bar */}
        <nav className="st-header-nav" aria-label="Điều hướng chính">
          <div className="st-container st-header-nav-inner">
            <button
              type="button"
              className={`st-nav-link ${currentView === 'home' ? 'active' : ''}`}
              onClick={() => setCurrentView('home')}
            >
              Trang chủ
            </button>
            <button
              type="button"
              className={`st-nav-link ${currentView === 'catalog' ? 'active' : ''}`}
              onClick={() => handleSelectCategory(null)}
            >
              <Tag size={14} /> Kho sách tổng hợp
            </button>
            <button
              type="button"
              className="st-nav-link"
              onClick={() => {
                if (onGoCatalog) onGoCatalog('', null, false, true);
                else setCurrentView('catalog');
              }}
              style={{ color: '#0b74e5', fontWeight: 800 }}
            >
              <BookOpen size={14} /> Tủ Ebook
            </button>
            <button
              type="button"
              className="st-nav-link hot"
              onClick={() => {
                setCurrentView('home');
                setTimeout(() => {
                  document.getElementById('st-flash-sale')?.scrollIntoView({ behavior: 'smooth' });
                }, 80);
              }}
            >
              <Flame size={14} /> Flash Sale Hôm Nay
            </button>
            {categories.slice(0, 5).map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="st-nav-link"
                onClick={() => handleSelectCategory(cat.id)}
              >
                {cat.name.split('&')[0].trim()}
              </button>
            ))}
            <button
              type="button"
              className="st-nav-link"
              style={{ marginLeft: 'auto', color: '#7c3aed' }}
              onClick={() => onOpenAi && onOpenAi()}
            >
              <Sparkles size={14} /> Tư vấn chọn sách AI
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            zIndex: 95,
            display: 'flex',
          }}
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            style={{
              width: 'min(300px, 84vw)',
              background: 'var(--bg-card)',
              color: 'var(--text-main)',
              height: '100%',
              padding: 16,
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <strong style={{ color: '#c92127', fontSize: '1.1rem' }}>{siteTitle}</strong>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                style={{ border: 'none', background: 'none', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>
            {!user && (
              <button
                type="button"
                className="st-btn st-btn-red"
                style={{ width: '100%', marginBottom: 14 }}
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onOpenAuth && onOpenAuth();
                }}
              >
                <LogIn size={16} /> Đăng nhập / Đăng ký
              </button>
            )}
            <div className="st-dropdown-label">Danh mục sách</div>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="st-dropdown-item"
                onClick={() => handleSelectCategory(cat.id)}
              >
                <BookOpen size={15} color="#c92127" /> {cat.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
