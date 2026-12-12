import React, { useState, useEffect, useMemo } from 'react';
import {
  Flame,
  Save,
  Search,
  Check,
  X,
  Clock,
  Sparkles,
  BookOpen,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { graphqlQuery, getSystemSettings, updateSystemSettings } from '../services/api';
import { GET_BOOKS } from '../services/graphqlQueries';
import { showToast } from '../components/Toast';

export default function FlashSaleManagementView({ onSaved }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [books, setBooks] = useState([]);
  const [search, setSearch] = useState('');

  const [enabled, setEnabled] = useState(true);
  const [title, setTitle] = useState('FLASH SALE • SÁCH HOT HÔM NAY');
  const [discountPercent, setDiscountPercent] = useState(30);
  const [endTime, setEndTime] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      getSystemSettings(),
      graphqlQuery(GET_BOOKS, { page: 0, size: 120 }),
    ])
      .then(([s, bRes]) => {
        if (!mounted) return;
        const list = bRes?.books?.content || [];
        setBooks(list);
        if (s) {
          setEnabled(s.flashSaleEnabled !== false);
          setTitle(s.flashSaleTitle || 'FLASH SALE • SÁCH HOT HÔM NAY');
          setDiscountPercent(Number(s.flashSaleDiscountPercent || 30));
          setEndTime(s.flashSaleEndTime || '');
          const parsedIds = (s.flashSaleBookIds || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          setSelectedIds(parsedIds);
        }
      })
      .catch((err) => {
        console.error(err);
        showToast('Không thể tải cấu hình Flash Sale', 'error');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const toggleBook = (id) => {
    const sid = String(id);
    setSelectedIds((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]
    );
  };

  const setQuickEndTime = (hoursFromNow) => {
    const d = new Date(Date.now() + hoursFromNow * 3600 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const localIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    setEndTime(localIso);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const pct = Math.max(5, Math.min(80, Number(discountPercent) || 30));
      const token = localStorage.getItem('library_token');
      const res = await fetch('/api/settings/flash-sale', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          flashSaleEnabled: enabled,
          flashSaleTitle: title.trim() || 'FLASH SALE • SÁCH HOT HÔM NAY',
          flashSaleDiscountPercent: pct,
          flashSaleEndTime: endTime.trim(),
          flashSaleBookIds: selectedIds.join(','),
        }),
      });
      if (!res.ok) throw new Error('Không thể lưu cấu hình Flash Sale');
      showToast(
        `Đã lưu Flash Sale (${selectedIds.length > 0 ? `${selectedIds.length} sách đã chọn` : 'tự động lấy sách nổi bật'}, giảm -${pct}%)!`,
        'success',
        3500
      );
      if (onSaved) onSaved();
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu cấu hình Flash Sale', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) =>
        (b.title || '').toLowerCase().includes(q) ||
        (b.author?.name || '').toLowerCase().includes(q) ||
        (b.category?.name || '').toLowerCase().includes(q)
    );
  }, [books, search]);

  const selectedBookObjs = useMemo(() => {
    const map = new Map(books.map((b) => [String(b.id), b]));
    return selectedIds.map((id) => map.get(id)).filter(Boolean);
  }, [books, selectedIds]);

  const pctNum = Math.max(5, Math.min(80, Number(discountPercent) || 30));

  if (loading) {
    return (
      <div className="admin-card" style={{ padding: 32, textAlign: 'center', color: 'var(--admin-text-muted)' }}>
        Đang tải dữ liệu Flash Sale & danh sách sách...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header Banner */}
      <div
        className="admin-card"
        style={{
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          borderLeft: '4px solid #c92127',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #c92127, #f97316)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Flame size={22} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
              Quản Lý Flash Sale &amp; Sản Phẩm Khuyến Mãi
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--admin-text-muted)' }}>
              Bật/tắt chương trình Flash Sale trang chủ, cài đặt mức giảm giá, giờ kết thúc và chọn danh sách đầu sách tham gia.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            borderRadius: 10,
            border: 'none',
            background: '#c92127',
            color: '#fff',
            fontWeight: 800,
            fontSize: '0.88rem',
            cursor: saving ? 'wait' : 'pointer',
          }}
        >
          <Save size={16} />
          {saving ? 'Đang lưu...' : 'Lưu Cấu Hình Flash Sale'}
        </button>
      </div>

      {/* Config Form */}
      <div
        className="admin-card"
        style={{
          padding: 20,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 16,
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
            Trạng thái hiển thị
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid var(--admin-border)',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.86rem',
            }}
          >
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              style={{ width: 17, height: 17, accentColor: '#c92127' }}
            />
            {enabled ? 'Đang BẬT trên Trang chủ' : 'Đang TẮT (ẩn khỏi Trang chủ)'}
          </label>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
            Tiêu đề khối Flash Sale
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="FLASH SALE • SÁCH HOT HÔM NAY"
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid var(--admin-border)',
              background: 'var(--admin-bg)',
              color: 'var(--admin-text)',
              fontSize: '0.86rem',
            }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
            Mức giảm giá hiển thị (5% – 80%)
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="number"
              min={5}
              max={80}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
              style={{
                width: 90,
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid var(--admin-border)',
                background: 'var(--admin-bg)',
                color: 'var(--admin-text)',
                fontWeight: 800,
                fontSize: '0.9rem',
              }}
            />
            <span style={{ fontWeight: 800, color: '#c92127' }}>-{pctNum}%</span>
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
            Thời gian kết thúc (để trống = tự đếm 3 giờ)
          </label>
          <input
            type="datetime-local"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 10,
              border: '1px solid var(--admin-border)',
              background: 'var(--admin-bg)',
              color: 'var(--admin-text)',
              fontSize: '0.84rem',
            }}
          />
          <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setQuickEndTime(3)}
              style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: 6, border: '1px solid var(--admin-border)', background: 'transparent', color: 'var(--admin-text)', cursor: 'pointer' }}
            >
              <Clock size={11} /> +3 giờ
            </button>
            <button
              type="button"
              onClick={() => setQuickEndTime(24)}
              style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: 6, border: '1px solid var(--admin-border)', background: 'transparent', color: 'var(--admin-text)', cursor: 'pointer' }}
            >
              +24 giờ
            </button>
            {endTime && (
              <button
                type="button"
                onClick={() => setEndTime('')}
                style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: 6, border: '1px solid var(--admin-border)', background: 'transparent', color: '#c92127', cursor: 'pointer' }}
              >
                Tự động 3h
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Selected Products Summary Chips */}
      <div className="admin-card" style={{ padding: 20 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800 }}>
              Danh Sách Sách Tham Gia Flash Sale ({selectedIds.length} cuốn đã chọn)
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
              {selectedIds.length === 0
                ? 'Chưa chọn cuốn nào → Trang chủ sẽ tự động lấy Top 10 sách đánh giá cao nhất.'
                : 'Trang chủ sẽ hiển thị đúng các cuốn sách bạn đã chọn bên dưới theo thứ tự.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSelectedIds(books.filter((b) => b.hasEbook).map((b) => String(b.id)))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid #0b74e5',
                background: 'rgba(11, 116, 229, 0.08)',
                color: '#0b74e5',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              <BookOpen size={14} /> Chọn tất cả Ebook
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  [...books]
                    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
                    .slice(0, 8)
                    .map((b) => String(b.id))
                )
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid #ea580c',
                background: 'rgba(234, 88, 12, 0.08)',
                color: '#ea580c',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              <Sparkles size={14} /> Chọn Top 8 sách hot
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--admin-border)',
                  background: 'transparent',
                  color: 'var(--admin-text-muted)',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={14} /> Bỏ chọn hết
              </button>
            )}
          </div>
        </div>

        {selectedBookObjs.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            {selectedBookObjs.map((b) => (
              <span
                key={b.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 10px',
                  borderRadius: 999,
                  background: 'rgba(201, 33, 39, 0.1)',
                  border: '1px solid rgba(201, 33, 39, 0.3)',
                  color: '#c92127',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                <CheckCircle2 size={13} />
                {b.title}
                <button
                  type="button"
                  onClick={() => toggleBook(b.id)}
                  aria-label={`Bỏ ${b.title}`}
                  style={{ border: 'none', background: 'none', color: '#c92127', cursor: 'pointer', padding: 0, display: 'flex' }}
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Search & Book Grid Picker */}
        <div style={{ position: 'relative', marginBottom: 14 }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--admin-text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên sách, tác giả hoặc danh mục để thêm vào Flash Sale..."
            style={{
              width: '100%',
              padding: '10px 12px 10px 38px',
              borderRadius: 10,
              border: '1px solid var(--admin-border)',
              background: 'var(--admin-bg)',
              color: 'var(--admin-text)',
              fontSize: '0.86rem',
            }}
          />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 10,
            maxHeight: 420,
            overflowY: 'auto',
            paddingRight: 4,
          }}
        >
          {filteredBooks.map((b) => {
            const isSelected = selectedIds.includes(String(b.id));
            const basePrice = Number(b.price || 100000);
            const salePrice = Math.round((basePrice * (100 - pctNum)) / 100 / 1000) * 1000;
            return (
              <div
                key={b.id}
                onClick={() => toggleBook(b.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 10,
                  border: isSelected ? '2px solid #c92127' : '1px solid var(--admin-border)',
                  background: isSelected ? 'rgba(201, 33, 39, 0.06)' : 'var(--admin-bg)',
                  cursor: 'pointer',
                  transition: 'all 120ms ease',
                }}
              >
                <div
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    border: isSelected ? 'none' : '1.5px solid var(--admin-border)',
                    background: isSelected ? '#c92127' : 'transparent',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {isSelected && <Check size={14} />}
                </div>
                <img
                  src={b.coverImage || 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=120'}
                  alt={b.title}
                  style={{ width: 40, height: 54, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={b.title}
                  >
                    {b.title}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--admin-text-muted)' }}>
                    {b.author?.name || 'Đang cập nhật'}
                    {b.hasEbook && (
                      <span
                        style={{
                          marginLeft: 6,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: '#0b74e5',
                          color: '#fff',
                          fontSize: '0.65rem',
                          fontWeight: 800,
                        }}
                      >
                        EBOOK
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.76rem', marginTop: 2, display: 'flex', gap: 6, alignItems: 'center' }}>
                    <strong style={{ color: '#c92127' }}>{salePrice.toLocaleString('vi-VN')}đ</strong>
                    <span style={{ textDecoration: 'line-through', color: 'var(--admin-text-muted)', fontSize: '0.71rem' }}>
                      {basePrice.toLocaleString('vi-VN')}đ
                    </span>
                    <span style={{ color: '#c92127', fontWeight: 800, fontSize: '0.7rem' }}>-{pctNum}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
