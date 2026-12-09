import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  X,
  Check,
  MapPin,
  AlertCircle,
  Download,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Tablet,
} from 'lucide-react';
import { graphqlQuery, uploadEbookPdf, deleteEbookPdf } from '../services/api';
import {
  GET_BOOKS,
  GET_CATEGORIES,
  CREATE_BOOK,
  UPDATE_BOOK,
  DELETE_BOOK,
} from '../services/graphqlQueries';
import { showToast, confirmAction } from '../components/Toast';

export default function BookManagementView() {
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [publishers, setPublishers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [keyword, setKeyword] = useState('');

  // Pagination state
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const pageSize = 15;

  // Form states
  const [title, setTitle] = useState('');
  const [isbn, setIsbn] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [price, setPrice] = useState(150000);
  const [totalCopies, setTotalCopies] = useState(5);
  const [publishYear, setPublishYear] = useState(2024);
  const [categoryId, setCategoryId] = useState('');
  const [authorId, setAuthorId] = useState('');
  const [publisherId, setPublisherId] = useState('');
  const [shelfLocation, setShelfLocation] = useState('Kệ A-01');
  const [formError, setFormError] = useState('');

  // Ebook PDF upload states (Admin)
  const [ebookFile, setEbookFile] = useState(null);
  const [ebookPrice, setEbookPrice] = useState(15000);
  const [ebookPreviewPages, setEbookPreviewPages] = useState(5);
  const [ebookUploading, setEbookUploading] = useState(false);

  useEffect(() => {
    loadData(page);
  }, [page]);

  const loadData = async (targetPage = page) => {
    setLoading(true);
    try {
      const [bData, cData] = await Promise.all([
        graphqlQuery(GET_BOOKS, {
          page: targetPage,
          size: pageSize,
          keyword: keyword || null,
        }),
        graphqlQuery(GET_CATEGORIES),
      ]);
      const pageObj = bData?.books || {};
      setBooks(pageObj.content || []);
      setTotalPages(Math.max(1, pageObj.totalPages || 1));
      setTotalElements(pageObj.totalElements || (pageObj.content || []).length);
      setCategories(cData?.categories || []);
      setAuthors(cData?.authors || []);
      setPublishers(cData?.publishers || []);

      if (cData?.categories?.length > 0 && !categoryId) setCategoryId(cData.categories[0].id);
      if (cData?.authors?.length > 0 && !authorId) setAuthorId(cData.authors[0].id);
      if (cData?.publishers?.length > 0 && !publisherId) setPublisherId(cData.publishers[0].id);
    } catch (err) {
      console.error(err);
      showToast('Không thể tải dữ liệu kho sách', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPage(0);
    loadData(0);
  };

  const handleExportCSV = async () => {
    try {
      const allData = await graphqlQuery(GET_BOOKS, {
        page: 0,
        size: 200,
        keyword: keyword || null,
      });
      const exportList = allData?.books?.content || books;
      if (!exportList.length) {
        showToast('Không có dữ liệu sách để xuất', 'warning');
        return;
      }
      const headers = [
        'Mã Sách',
        'Nhan Đề',
        'Tác Giả',
        'ISBN',
        'Chuyên Ngành',
        'Năm XB',
        'Vị Trí Kệ',
        'Đánh Giá',
        'Tổng Bản',
        'Khả Dụng',
        'Tiền Cọc (VND)',
      ];
      const rows = exportList.map((b) => [
        b.id,
        `"${(b.title || '').replace(/"/g, '""')}"`,
        `"${(b.author?.name || '').replace(/"/g, '""')}"`,
        `"${b.isbn || ''}"`,
        `"${b.category?.name || ''}"`,
        b.publishYear || '',
        `"${b.shelfLocation || ''}"`,
        b.rating || 5.0,
        b.totalCopies || 0,
        b.availableCopies || 0,
        b.price || 0,
      ]);
      const csvContent =
        '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `quan_ly_kho_sach_${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`Đã xuất ${exportList.length} đầu sách ra tệp CSV`, 'success');
    } catch (e) {
      showToast('Không thể xuất dữ liệu sách', 'error');
    }
  };

  const handleOpenAdd = () => {
    setEditingBook(null);
    setTitle('');
    setIsbn('978-' + Math.floor(100000000 + Math.random() * 900000000));
    setDescription('');
    setCoverImage('https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500');
    setPrice(150000);
    setTotalCopies(5);
    setPublishYear(2024);
    setShelfLocation('Kệ A-01');
    setFormError('');
    setModalOpen(true);
  };

  const handleOpenEdit = (b) => {
    setEditingBook(b);
    setTitle(b.title);
    setIsbn(b.isbn);
    setDescription(b.description || '');
    setCoverImage(b.coverImage || '');
    setPrice(b.price || 150000);
    setTotalCopies(b.totalCopies);
    setPublishYear(b.publishYear || 2024);
    setCategoryId(b.category?.id || categories[0]?.id);
    setAuthorId(b.author?.id || authors[0]?.id);
    setPublisherId(b.publisher?.id || publishers[0]?.id);
    setShelfLocation(b.shelfLocation || 'Kệ A-01');
    setEbookFile(null);
    setEbookPrice(b.ebookPrice || 15000);
    setEbookPreviewPages(b.ebookPreviewPages || 5);
    setFormError('');
    setModalOpen(true);
  };

  const handleUploadEbook = async () => {
    if (!editingBook) return;
    if (!ebookFile) {
      showToast('Vui lòng chọn tệp PDF Ebook trước khi tải lên', 'warning');
      return;
    }
    setEbookUploading(true);
    try {
      const res = await uploadEbookPdf(
        editingBook.id,
        ebookFile,
        Number(ebookPrice) || 15000,
        Number(ebookPreviewPages) || 5
      );
      showToast(
        `Đã tải lên Ebook PDF (${res.totalPages || '?'} trang) thành công!`,
        'success',
        3500
      );
      setEditingBook((prev) =>
        prev
          ? {
              ...prev,
              hasEbook: true,
              ebookPrice: res.ebookPrice ?? Number(ebookPrice),
              ebookPreviewPages: res.previewPages ?? Number(ebookPreviewPages),
              ebookTotalPages: res.totalPages ?? prev.ebookTotalPages,
            }
          : prev
      );
      setEbookFile(null);
      loadData(page);
    } catch (err) {
      showToast(err.message || 'Lỗi tải lên tệp PDF Ebook', 'error');
    } finally {
      setEbookUploading(false);
    }
  };

  const handleDeleteEbook = async () => {
    if (!editingBook) return;
    const confirmed = await confirmAction(
      'Gỡ file Ebook PDF',
      `Bạn có chắc chắn muốn gỡ bản Ebook khỏi cuốn "${editingBook.title}"?`
    );
    if (!confirmed) return;
    setEbookUploading(true);
    try {
      await deleteEbookPdf(editingBook.id);
      showToast('Đã gỡ Ebook PDF khỏi cuốn sách này', 'info');
      setEditingBook((prev) =>
        prev ? { ...prev, hasEbook: false, ebookTotalPages: 0 } : prev
      );
      loadData(page);
    } catch (err) {
      showToast(err.message || 'Không thể gỡ Ebook PDF', 'error');
    } finally {
      setEbookUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');

    const input = {
      title,
      isbn,
      description,
      coverImage,
      price: parseFloat(price),
      totalCopies: parseInt(totalCopies, 10),
      publishYear: parseInt(publishYear, 10),
      categoryId,
      authorId,
      publisherId,
      shelfLocation,
    };

    try {
      if (editingBook) {
        await graphqlQuery(UPDATE_BOOK, { id: editingBook.id, input });
        showToast('Đã cập nhật thông tin sách thành công!', 'success');
      } else {
        await graphqlQuery(CREATE_BOOK, { input });
        showToast('Đã thêm sách mới vào kho thành công!', 'success');
      }
      setModalOpen(false);
      loadData(page);
    } catch (err) {
      setFormError(err.message || 'Lỗi lưu sách');
    }
  };

  const handleDelete = async (id, bookTitle) => {
    const confirmed = await confirmAction(
      'Xác nhận xóa sách',
      `Bạn có chắc chắn muốn xóa cuốn sách "${bookTitle || id}" khỏi kho thư viện?`
    );
    if (!confirmed) return;
    try {
      await graphqlQuery(DELETE_BOOK, { id });
      showToast('Đã xóa sách khỏi kho thư viện', 'success');
      loadData(page);
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa sách', 'error');
    }
  };

  const availableInPage = books.filter((b) => (b.availableCopies ?? 0) > 0).length;
  const outInPage = books.filter((b) => (b.availableCopies ?? 0) <= 0).length;

  return (
    <div style={{ width: '100%', padding: '0 0 60px' }}>
      {/* Seller Center Header Banner */}
      <div className="adm-page-head">
        <div>
          <h1>Quản Lý Kho Sách ({totalElements} đầu sách)</h1>
          <p>
            Thêm mới, cập nhật giá bìa, vị trí kệ sách và kiểm soát số lượng tồn kho theo thời gian thực
          </p>
        </div>

        <div className="adm-head-actions">
          <button type="button" className="adm-head-btn-glass" onClick={handleExportCSV}>
            <Download size={15} /> Xuất Excel / CSV
          </button>
          <button type="button" className="adm-head-btn-white" onClick={handleOpenAdd}>
            <Plus size={16} /> Thêm Sách Mới
          </button>
        </div>
      </div>

      {/* Live Inventory KPI Strip */}
      <div className="adm-kpi-grid">
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fdecec', color: '#c92127' }}>
            <BookOpen size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{totalElements}</div>
            <div className="adm-kpi-lbl">Tổng đầu sách trong kho</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#eff6ff', color: '#0b74e5' }}>
            <Layers size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{categories.length}</div>
            <div className="adm-kpi-lbl">Danh mục thể loại</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#ecfdf5', color: '#0f9d58' }}>
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{availableInPage} / {books.length}</div>
            <div className="adm-kpi-lbl">Sẵn sàng trên trang này</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fff7ed', color: '#ea580c' }}>
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{outInPage}</div>
            <div className="adm-kpi-lbl">Tạm hết bản in</div>
          </div>
        </div>
      </div>

      {/* Search Input */}
      <div
        className="glass-panel"
        style={{
          padding: '16px',
          marginBottom: '24px',
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
        }}
      >
        <input
          type="text"
          className="input-field"
          placeholder="Lọc sách theo tên, tác giả, ISBN..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSearch();
          }}
        />
        <button className="btn btn-primary" onClick={handleSearch}>
          <Search size={16} /> Tìm
        </button>
      </div>

      {/* Books Table */}
      <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: '16px' }}>
        <table className="enterprise-table">
          <thead>
            <tr>
              <th>Sách &amp; Bìa</th>
              <th>Thể loại &amp; Tác giả</th>
              <th>Vị trí kệ</th>
              <th>Số lượng</th>
              <th>Giá bìa</th>
              <th style={{ textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={6}>
                    <div className="skeleton" style={{ height: '48px', width: '100%' }} />
                  </td>
                </tr>
              ))
            ) : books.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                  Không tìm thấy cuốn sách nào phù hợp.
                </td>
              </tr>
            ) : (
              books.map((b) => (
                <tr key={b.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <img
                        src={
                          b.coverImage ||
                          'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=80'
                        }
                        alt=""
                        style={{
                          width: '42px',
                          height: '56px',
                          objectFit: 'cover',
                          borderRadius: '4px',
                          border: '1px solid var(--border)',
                        }}
                      />
                      <div>
                        <div style={{ fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span>{b.title}</span>
                          {b.hasEbook && (
                            <span
                              style={{
                                background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                                color: '#fff',
                                fontSize: '0.66rem',
                                fontWeight: 800,
                                padding: '2px 7px',
                                borderRadius: '999px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                              }}
                              title={`Ebook PDF • ${b.ebookTotalPages || '?'} trang • Giá 7 ngày: ${Number(b.ebookPrice || 15000).toLocaleString('vi-VN')}đ`}
                            >
                              <Tablet size={10} /> EBOOK ({b.ebookTotalPages || '?'} tr)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          ISBN: {b.isbn} • NXB {b.publishYear || 2024}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ color: 'var(--primary)', fontWeight: '700' }}>
                      {b.category?.name}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      {b.author?.name}
                    </div>
                  </td>
                  <td>
                    <span
                      className="badge badge-info"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <MapPin size={12} /> {b.shelfLocation || 'Kệ A-01'}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        b.availableCopies > 0 ? 'badge-success' : 'badge-danger'
                      }`}
                    >
                      {b.availableCopies} / {b.totalCopies} sẵn có
                    </span>
                  </td>
                  <td style={{ fontWeight: '700', color: '#059669' }}>
                    {(b.price || 150000).toLocaleString('vi-VN')} đ
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      className="btn btn-outline"
                      onClick={() => handleOpenEdit(b)}
                      style={{ padding: '6px 10px', marginRight: '6px' }}
                      title="Chỉnh sửa sách"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      className="btn btn-outline"
                      onClick={() => handleDelete(b.id, b.title)}
                      style={{
                        padding: '6px 10px',
                        color: '#ef4444',
                        borderColor: 'rgba(239, 68, 68, 0.35)',
                      }}
                      title="Xóa sách"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '20px',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
            Trang <strong style={{ color: 'var(--text-main)' }}>{page + 1}</strong> /{' '}
            <strong style={{ color: 'var(--text-main)' }}>{totalPages}</strong> (Tổng cộng{' '}
            {totalElements} đầu sách)
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              className="btn btn-outline"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            >
              <ArrowLeft size={14} /> Trước
            </button>

            {Array.from({ length: totalPages }, (_, i) => i).map((pIdx) => (
              <button
                key={pIdx}
                onClick={() => setPage(pIdx)}
                style={{
                  background: page === pIdx ? 'var(--primary)' : 'var(--bg-card)',
                  color: page === pIdx ? '#ffffff' : 'var(--text-main)',
                  border:
                    page === pIdx
                      ? '1px solid var(--primary)'
                      : '1px solid var(--border)',
                  borderRadius: '6px',
                  width: '34px',
                  height: '34px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: page === pIdx ? '700' : '500',
                  cursor: 'pointer',
                }}
              >
                {pIdx + 1}
              </button>
            ))}

            <button
              className="btn btn-outline"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
            >
              Sau <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            className="animate-fade-in"
            style={{
              width: '100%',
              maxWidth: '640px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '30px',
              position: 'relative',
              background: 'var(--bg-card)',
              borderRadius: '20px',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-xl)',
              color: 'var(--text-main)',
            }}
          >
            <button
              onClick={() => setModalOpen(false)}
              style={{
                position: 'absolute',
                top: '20px',
                right: '20px',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} />
            </button>

            <h3
              style={{
                fontSize: '1.35rem',
                fontWeight: '900',
                color: 'var(--text-main)',
                marginBottom: '20px',
                letterSpacing: '-0.02em',
              }}
            >
              {editingBook ? 'Chỉnh Sửa Sách' : 'Thêm Sách Mới Vào Kho'}
            </h3>

            {formError && (
              <div
                style={{
                  background: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--danger-text)',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <AlertCircle size={16} />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={handleSave}
              style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <div>
                <label
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-main)',
                    fontWeight: '700',
                    display: 'block',
                    marginBottom: '4px',
                  }}
                >
                  Tên cuốn sách
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-grid-2">
                <div>
                  <label
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-main)',
                      fontWeight: '700',
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    Mã ISBN
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-main)',
                      fontWeight: '700',
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    Vị trí kệ sách
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={shelfLocation}
                    onChange={(e) => setShelfLocation(e.target.value)}
                    placeholder="Ví dụ: Kệ A-01-IT"
                    required
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div>
                  <label
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-main)',
                      fontWeight: '700',
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    Thể loại
                  </label>
                  <select
                    className="input-field"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-main)',
                      fontWeight: '700',
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    Tác giả
                  </label>
                  <select
                    className="input-field"
                    value={authorId}
                    onChange={(e) => setAuthorId(e.target.value)}
                    required
                  >
                    {authors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div>
                  <label
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-main)',
                      fontWeight: '700',
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    Nhà xuất bản
                  </label>
                  <select
                    className="input-field"
                    value={publisherId}
                    onChange={(e) => setPublisherId(e.target.value)}
                    required
                  >
                    {publishers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-main)',
                      fontWeight: '700',
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    Tổng số bản
                  </label>
                  <input
                    type="number"
                    min="1"
                    className="input-field"
                    value={totalCopies}
                    onChange={(e) => setTotalCopies(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-main)',
                      fontWeight: '700',
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    Giá bìa (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="input-field"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-main)',
                    fontWeight: '700',
                    display: 'block',
                    marginBottom: '4px',
                  }}
                >
                  Link ảnh bìa sách (URL)
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  placeholder="https://..."
                />
              </div>

              <div>
                <label
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-main)',
                    fontWeight: '700',
                    display: 'block',
                    marginBottom: '4px',
                  }}
                >
                  Tóm tắt / Mô tả nội dung
                </label>
                <textarea
                  className="input-field"
                  rows="3"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ marginTop: '8px' }}>
                <Check size={18} /> Lưu Thông Tin Sách
              </button>
            </form>

            {/* Admin Ebook PDF Upload & Management Panel */}
            {editingBook && (
              <div
                style={{
                  marginTop: '22px',
                  padding: '16px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, rgba(79,70,229,0.06), rgba(124,58,237,0.06))',
                  border: '1.5px solid rgba(99,102,241,0.28)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                    marginBottom: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Tablet size={18} color="#4f46e5" />
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                        Ebook PDF (Cho Thuê Trực Tuyến)
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {editingBook.hasEbook
                          ? `Đã đính kèm PDF (${editingBook.ebookTotalPages || '?'} trang) • Đọc thử ${editingBook.ebookPreviewPages || 5} trang`
                          : 'Chưa tải lên tệp PDF cho cuốn sách này'}
                      </div>
                    </div>
                  </div>
                  {editingBook.hasEbook && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={ebookUploading}
                      onClick={handleDeleteEbook}
                      style={{
                        padding: '5px 10px',
                        fontSize: '0.76rem',
                        color: '#dc2626',
                        borderColor: 'rgba(220,38,38,0.35)',
                      }}
                    >
                      <Trash2 size={13} /> Gỡ Ebook
                    </button>
                  )}
                </div>

                <div className="form-grid-2" style={{ marginBottom: '10px' }}>
                  <div>
                    <label
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-main)',
                        fontWeight: 700,
                        display: 'block',
                        marginBottom: '4px',
                      }}
                    >
                      Giá thuê 7 ngày (VNĐ)
                    </label>
                    <input
                      type="number"
                      min="1000"
                      step="1000"
                      className="input-field"
                      value={ebookPrice}
                      onChange={(e) => setEbookPrice(e.target.value)}
                    />
                  </div>
                  <div>
                    <label
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-main)',
                        fontWeight: 700,
                        display: 'block',
                        marginBottom: '4px',
                      }}
                    >
                      Số trang đọc thử miễn phí
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      className="input-field"
                      value={ebookPreviewPages}
                      onChange={(e) => setEbookPreviewPages(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => setEbookFile(e.target.files?.[0] || null)}
                    style={{ flex: 1, fontSize: '0.8rem' }}
                  />
                  <button
                    type="button"
                    disabled={ebookUploading || !ebookFile}
                    onClick={handleUploadEbook}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      background:
                        ebookUploading || !ebookFile
                          ? '#94a3b8'
                          : 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '0.82rem',
                      cursor: ebookUploading || !ebookFile ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Upload size={14} />
                    {ebookUploading ? 'Đang tải PDF...' : 'Tải lên PDF Ebook'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
