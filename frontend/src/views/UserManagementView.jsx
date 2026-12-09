import React, { useState, useEffect } from 'react';
import { Lock, Unlock, CheckCircle2, Download, Users, Shield, UserCheck, UserX } from 'lucide-react';
import { graphqlQuery } from '../services/api';
import {
  GET_USERS,
  UPDATE_USER_ROLE,
  TOGGLE_USER_STATUS,
} from '../services/graphqlQueries';
import { showToast } from '../components/Toast';

export default function UserManagementView() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');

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
      setSuccessMsg('Đã cập nhật quyền thành công!');
      showToast(`Đã cập nhật vai trò người dùng thành ${newRole}`, 'success');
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
      'Mã Độc Giả',
      'Họ Và Tên',
      'Email',
      'Vai Trò',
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

  const staffCount = users.filter((u) => u.role === 'ROLE_ADMIN' || u.role === 'ROLE_LIBRARIAN').length;
  const activeUsers = users.filter((u) => u.enabled !== false).length;
  const lockedUsers = users.length - activeUsers;

  return (
    <div style={{ width: '100%', padding: '0 0 60px' }}>
      {/* Seller Center Header Banner */}
      <div className="adm-page-head">
        <div>
          <h1>Quản Lý Độc Giả &amp; Phân Quyền ({users.length})</h1>
          <p>
            Cấp quyền Quản trị viên, Thủ thư, Độc giả và quản lý trạng thái bảo mật tài khoản
          </p>
        </div>

        <div className="adm-head-actions">
          <button type="button" className="adm-head-btn-white" onClick={handleExportCSV}>
            <Download size={15} /> Xuất Excel / CSV
          </button>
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
            <div className="adm-kpi-lbl">Admin &amp; Thủ thư</div>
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
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fff7ed', color: '#ea580c' }}>
            <UserX size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{lockedUsers}</div>
            <div className="adm-kpi-lbl">Tài khoản bị khóa</div>
          </div>
        </div>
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
              <th>Vai trò hiện tại</th>
              <th>Thay đổi quyền</th>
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
              users.map((u) => (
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
                    <span
                      className={`badge ${
                        u.role === 'ROLE_ADMIN'
                          ? 'badge-danger'
                          : u.role === 'ROLE_LIBRARIAN'
                          ? 'badge-warning'
                          : 'badge-info'
                      }`}
                    >
                      {u.role === 'ROLE_ADMIN'
                        ? 'Admin'
                        : u.role === 'ROLE_LIBRARIAN'
                        ? 'Thủ thư'
                        : 'Độc giả'}
                    </span>
                  </td>
                  <td>
                    <select
                      className="input-field"
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      style={{ width: '150px', padding: '6px 10px', fontSize: '0.8rem' }}
                    >
                      <option value="ROLE_ADMIN">ROLE_ADMIN</option>
                      <option value="ROLE_LIBRARIAN">ROLE_LIBRARIAN</option>
                      <option value="ROLE_READER">ROLE_READER</option>
                    </select>
                  </td>
                  <td>
                    <span className={`badge ${u.enabled ? 'badge-success' : 'badge-danger'}`}>
                      {u.enabled ? 'Đang hoạt động' : 'Bị khóa'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      className="btn btn-outline"
                      onClick={() => handleToggleStatus(u.id)}
                      style={{ padding: '6px 12px', fontSize: '0.75rem' }}
                    >
                      {u.enabled ? (
                        <Lock size={14} color="var(--danger-text)" />
                      ) : (
                        <Unlock size={14} color="var(--success-text)" />
                      )}
                      {u.enabled ? ' Khóa' : ' Mở khóa'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
