import React, { useState, useEffect } from 'react';
import {
  Lock,
  Unlock,
  CheckCircle2,
  Download,
  Users,
  Shield,
  UserCheck,
  UserX,
  ArrowRight,
  UserPlus,
} from 'lucide-react';
import { graphqlQuery } from '../services/api';
import {
  GET_USERS,
  UPDATE_USER_ROLE,
  TOGGLE_USER_STATUS,
} from '../services/graphqlQueries';
import { showToast } from '../components/Toast';

const ROLE_LABELS = {
  ROLE_ADMIN: { label: 'Admin', badge: 'badge-danger' },
  ROLE_LIBRARIAN: { label: 'Thủ thư', badge: 'badge-info' },
  ROLE_COLLABORATOR: { label: 'Cộng tác viên', badge: 'badge-warning' },
  ROLE_READER: { label: 'Độc giả', badge: 'badge-secondary' },
};

export default function UserManagementView({ onOpenPermissions }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await graphqlQuery(GET_USERS);
      setUsers(data.users || []);
    } catch (err) {
      console.error(err);
      showToast('Không thể tải danh sách người dùng', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await graphqlQuery(UPDATE_USER_ROLE, { userId, role: newRole });
      setSuccessMsg('Đã cập nhật chức vụ thành công!');
      showToast(`Đã đổi chức vụ thành ${ROLE_LABELS[newRole]?.label || newRole}`, 'success');
      setTimeout(() => setSuccessMsg(''), 2500);
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật quyền', 'error');
    }
  };

  const handleToggleStatus = async (userId) => {
    try {
      await graphqlQuery(TOGGLE_USER_STATUS, { userId });
      showToast('Đã cập nhật trạng thái hoạt động của tài khoản', 'info');
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Lỗi thay đổi trạng thái', 'error');
    }
  };

  const handleExportCSV = () => {
    if (!users.length) {
      showToast('Không có dữ liệu người dùng để xuất', 'warning');
      return;
    }
    const headers = [
      'Mã Tài Khoản',
      'Họ Và Tên',
      'Email',
      'Chức Vụ',
      'Trạng Thái',
      'Hình Thức Đăng Nhập',
    ];
    const rows = users.map((u) => [
      u.id,
      `"${(u.fullName || '').replace(/"/g, '""')}"`,
      `"${u.email || ''}"`,
      `"${u.role || ''}"`,
      u.enabled !== false ? 'Hoạt động' : 'Đã khóa',
      u.provider || 'LOCAL',
    ]);
    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `danh_sach_nguoi_dung_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Đã xuất ${users.length} tài khoản người dùng ra tệp CSV`, 'success');
  };

  const staffCount = users.filter((u) => u.role !== 'ROLE_READER').length;
  const ctvCount = users.filter((u) => u.role === 'ROLE_COLLABORATOR').length;
  const activeUsers = users.filter((u) => u.enabled !== false).length;

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!(u.fullName || '').toLowerCase().includes(q) && !(u.email || '').toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  return (
    <div style={{ width: '100%', padding: '0 0 60px' }}>
      {/* Seller Center Header Banner */}
      <div className="adm-page-head">
        <div>
          <h1>Quản Lý Tài Khoản &amp; Nhân Sự ({users.length})</h1>
          <p>
            Quản lý Độc giả, Thủ thư và Cộng tác viên • Bấm “Phân quyền →” để nhảy thẳng sang Ma Trận Quyền chi tiết
          </p>
        </div>

        <div className="adm-head-actions">
          <button type="button" className="adm-head-btn-glass" onClick={handleExportCSV}>
            <Download size={15} /> Xuất CSV
          </button>
          {onOpenPermissions && (
            <button type="button" className="adm-head-btn-white" onClick={() => onOpenPermissions(null)}>
              <UserPlus size={15} /> Ma Trận Quyền / Thêm CTV
            </button>
          )}
        </div>
      </div>

      {/* User KPI Strip */}
      <div className="adm-kpi-grid">
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fdecec', color: '#c92127' }}>
            <Users size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{users.length}</div>
            <div className="adm-kpi-lbl">Tổng tài khoản</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#eff6ff', color: '#0b74e5' }}>
            <Shield size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{staffCount}</div>
            <div className="adm-kpi-lbl">Nhân sự nội bộ</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fff7ed', color: '#ea580c' }}>
            <UserPlus size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{ctvCount}</div>
            <div className="adm-kpi-lbl">Cộng tác viên (CTV)</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#ecfdf5', color: '#0f9d58' }}>
            <UserCheck size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{activeUsers}</div>
            <div className="adm-kpi-lbl">Đang hoạt động</div>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div
        className="glass-panel"
        style={{
          padding: 14,
          marginBottom: 16,
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <input
          type="text"
          className="input-field"
          placeholder="Tìm theo họ tên hoặc email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: 220 }}
        />
        <select
          className="input-field"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          style={{ width: 190 }}
        >
          <option value="ALL">Tất cả chức vụ</option>
          <option value="ROLE_ADMIN">Quản trị viên (Admin)</option>
          <option value="ROLE_LIBRARIAN">Thủ thư</option>
          <option value="ROLE_COLLABORATOR">Cộng tác viên (CTV)</option>
          <option value="ROLE_READER">Độc giả</option>
        </select>
      </div>

      {successMsg && (
        <div
          style={{
            marginBottom: '14px',
            background: 'var(--success-bg)',
            border: '1px solid var(--success-border)',
            color: 'var(--success-text)',
            padding: '10px 14px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: '700',
          }}
        >
          <CheckCircle2 size={16} /> {successMsg}
        </div>
      )}

      {/* Users Table */}
      <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: '16px' }}>
        <table className="enterprise-table">
          <thead>
            <tr>
              <th>Người dùng</th>
              <th>Phương thức</th>
              <th>Chức vụ hiện tại</th>
              <th>Đổi chức vụ nhanh</th>
              <th>Trạng thái</th>
              <th style={{ textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={6}>
                    <div className="skeleton" style={{ height: '46px', width: '100%' }} />
                  </td>
                </tr>
              ))
            ) : (
              filteredUsers.map((u) => {
                const rm = ROLE_LABELS[u.role] || ROLE_LABELS.ROLE_READER;
                const isInternal = u.role !== 'ROLE_READER';
                return (
                  <tr key={u.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <img
                          src={
                            u.avatar ||
                            'https://api.dicebear.com/7.x/bottts/svg?seed=' + u.email
                          }
                          alt=""
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                          }}
                        />
                        <div>
                          <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>
                            {u.fullName}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          u.provider === 'GOOGLE' ? 'badge-primary' : 'badge-info'
                        }`}
                      >
                        {u.provider === 'GOOGLE' ? 'Gmail OAuth2' : 'Email thường'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${rm.badge}`}>{rm.label}</span>
                    </td>
                    <td>
                      <select
                        className="input-field"
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        style={{ width: '165px', padding: '6px 10px', fontSize: '0.8rem' }}
                      >
                        <option value="ROLE_ADMIN">Quản trị viên (Admin)</option>
                        <option value="ROLE_LIBRARIAN">Thủ thư</option>
                        <option value="ROLE_COLLABORATOR">Cộng tác viên (CTV)</option>
                        <option value="ROLE_READER">Độc giả</option>
                      </select>
                    </td>
                    <td>
                      <span className={`badge ${u.enabled ? 'badge-success' : 'badge-danger'}`}>
                        {u.enabled ? 'Đang hoạt động' : 'Bị khóa'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {isInternal && onOpenPermissions && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => onOpenPermissions(u.id)}
                            style={{ padding: '6px 11px', fontSize: '0.75rem' }}
                            title="Mở Ma trận Phân quyền cho riêng tài khoản này"
                          >
                            Phân quyền <ArrowRight size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => handleToggleStatus(u.id)}
                          style={{ padding: '6px 11px', fontSize: '0.75rem' }}
                        >
                          {u.enabled ? (
                            <Lock size={14} color="var(--danger-text)" />
                          ) : (
                            <Unlock size={14} color="var(--success-text)" />
                          )}
                          {u.enabled ? ' Khóa' : ' Mở'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
