import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield,
  Users,
  UserPlus,
  RotateCcw,
  Save,
  CheckCircle2,
  Lock,
  Layers,
  Sliders,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  getRbacMatrix,
  updateRolePermissions,
  updateUserPermissions,
  resetUserOverrides,
  createStaffAccount,
} from '../services/api';
import { showToast } from '../components/Toast';

const ROLE_CONFIG = [
  { key: 'ROLE_ADMIN', label: 'Quản trị viên', short: 'Admin', badge: 'badge-danger', locked: true },
  { key: 'ROLE_LIBRARIAN', label: 'Thủ thư / Quản lý', short: 'Thủ thư', badge: 'badge-info', locked: false },
  { key: 'ROLE_COLLABORATOR', label: 'Cộng tác viên', short: 'CTV', badge: 'badge-warning', locked: false },
  { key: 'ROLE_READER', label: 'Độc giả', short: 'Độc giả', badge: 'badge-secondary', locked: false },
];

const ROLE_LABEL_MAP = Object.fromEntries(ROLE_CONFIG.map((r) => [r.key, r.label]));

export default function PermissionMatrixView({ initialFocusUserId = null, onPermissionsUpdated }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Mode: 'roles' (Role Matrix) | 'staff' (Per-Staff Internal Accounts)
  const [mode, setMode] = useState(initialFocusUserId ? 'staff' : 'roles');

  const [catalog, setCatalog] = useState([]);
  const [rolePerms, setRolePerms] = useState({});
  const [staffList, setStaffList] = useState([]);

  // Selected staff in 'staff' mode
  const [selectedStaffId, setSelectedStaffId] = useState(initialFocusUserId);
  const [draftRole, setDraftRole] = useState('ROLE_COLLABORATOR');
  const [draftGrants, setDraftGrants] = useState([]);
  const [draftRevokes, setDraftRevokes] = useState([]);

  // Create Staff Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('ctv123456');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState('ROLE_COLLABORATOR');

  useEffect(() => {
    loadMatrix();
  }, []);

  useEffect(() => {
    if (initialFocusUserId) {
      setMode('staff');
      setSelectedStaffId(Number(initialFocusUserId));
    }
  }, [initialFocusUserId]);

  const loadMatrix = async () => {
    setLoading(true);
    try {
      const data = await getRbacMatrix();
      setCatalog(data.catalog || []);
      setRolePerms(data.rolePermissions || {});
      const staff = data.staff || [];
      setStaffList(staff);

      if (initialFocusUserId) {
        const match = staff.find((s) => Number(s.id) === Number(initialFocusUserId));
        if (match) {
          syncStaffDraft(match);
        } else if (staff.length > 0) {
          syncStaffDraft(staff[0]);
        }
      } else if (selectedStaffId) {
        const match = staff.find((s) => Number(s.id) === Number(selectedStaffId));
        if (match) syncStaffDraft(match);
      } else if (staff.length > 0) {
        const firstNonAdmin = staff.find((s) => s.role !== 'ROLE_ADMIN') || staff[0];
        syncStaffDraft(firstNonAdmin);
      }
    } catch (err) {
      showToast(err.message || 'Không thể tải dữ liệu phân quyền', 'error');
    } finally {
      setLoading(false);
    }
  };

  const syncStaffDraft = (staffObj) => {
    if (!staffObj) return;
    setSelectedStaffId(staffObj.id);
    setDraftRole(staffObj.role);
    setDraftGrants(Array.isArray(staffObj.grants) ? [...staffObj.grants] : []);
    setDraftRevokes(Array.isArray(staffObj.revokes) ? [...staffObj.revokes] : []);
  };

  const selectedStaff = useMemo(
    () => staffList.find((s) => Number(s.id) === Number(selectedStaffId)) || null,
    [staffList, selectedStaffId]
  );

  const totalPermissionsCount = useMemo(
    () => catalog.reduce((sum, g) => sum + (g.items?.length || 0), 0),
    [catalog]
  );

  const customOverrideStaffCount = useMemo(
    () => staffList.filter((s) => (s.grants?.length || 0) > 0 || (s.revokes?.length || 0) > 0).length,
    [staffList]
  );

  // ---------- MODE 1: ROLE MATRIX ACTIONS ----------
  const handleToggleRolePermission = async (roleKey, code) => {
    if (roleKey === 'ROLE_ADMIN') {
      showToast('Quyền Quản trị viên (Admin) được khóa cố định để chống tự khóa hệ thống.', 'info', 2200);
      return;
    }
    const currentList = rolePerms[roleKey] || [];
    const exists = currentList.includes(code);
    const nextList = exists ? currentList.filter((c) => c !== code) : [...currentList, code];

    // Optimistic UI update
    setRolePerms((prev) => ({ ...prev, [roleKey]: nextList }));
    try {
      await updateRolePermissions(roleKey, nextList);
      showToast(
        `${exists ? 'Đã tắt' : 'Đã bật'} quyền ${code} cho chức vụ ${ROLE_LABEL_MAP[roleKey]}`,
        'success',
        2000
      );
      if (onPermissionsUpdated) onPermissionsUpdated();
    } catch (err) {
      setRolePerms((prev) => ({ ...prev, [roleKey]: currentList }));
      showToast(err.message || 'Lỗi lưu quyền chức vụ', 'error');
    }
  };

  // ---------- MODE 2: PER-STAFF OVERRIDE ACTIONS ----------
  const handleDraftRoleSwitch = (roleValue) => {
    setDraftRole(roleValue);
    // Switching role applies that role's clean default preset
    setDraftGrants([]);
    setDraftRevokes([]);
    showToast(`Đã điền sẵn bộ quyền mẫu của chức vụ ${ROLE_LABEL_MAP[roleValue] || roleValue}`, 'info', 2000);
  };

  const handleToggleStaffPerm = (code) => {
    if (draftRole === 'ROLE_ADMIN') {
      showToast('Tài khoản Admin luôn có toàn quyền quản trị.', 'info', 2000);
      return;
    }
    const roleBase = rolePerms[draftRole] || [];
    const inBase = roleBase.includes(code);
    const currentlyOn = inBase ? !draftRevokes.includes(code) : draftGrants.includes(code);

    if (currentlyOn) {
      if (inBase) {
        setDraftRevokes((prev) => [...new Set([...prev, code])]);
      } else {
        setDraftGrants((prev) => prev.filter((c) => c !== code));
      }
    } else {
      if (inBase) {
        setDraftRevokes((prev) => prev.filter((c) => c !== code));
      } else {
        setDraftGrants((prev) => [...new Set([...prev, code])]);
      }
    }
  };

  const handleSaveStaffPermissions = async () => {
    if (!selectedStaff) return;
    setSaving(true);
    try {
      const updated = await updateUserPermissions(selectedStaff.id, {
        role: draftRole,
        grants: draftGrants,
        revokes: draftRevokes,
      });
      setStaffList((prev) => prev.map((s) => (Number(s.id) === Number(updated.id) ? updated : s)));
      syncStaffDraft(updated);
      showToast(`Đã lưu phân quyền cho ${updated.fullName} (hiệu lực ngay lập tức)!`, 'success');
      if (onPermissionsUpdated) onPermissionsUpdated();
    } catch (err) {
      showToast(err.message || 'Không thể lưu phân quyền', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetStaffOverrides = async () => {
    if (!selectedStaff) return;
    setSaving(true);
    try {
      const updated = await resetUserOverrides(selectedStaff.id);
      setStaffList((prev) => prev.map((s) => (Number(s.id) === Number(updated.id) ? updated : s)));
      syncStaffDraft(updated);
      showToast(`Đã khôi phục quyền mặc định theo chức vụ cho ${updated.fullName}`, 'info');
      if (onPermissionsUpdated) onPermissionsUpdated();
    } catch (err) {
      showToast(err.message || 'Lỗi khôi phục quyền', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    if (!newFullName.trim() || !newEmail.trim()) {
      showToast('Vui lòng nhập đầy đủ họ tên và email!', 'warning');
      return;
    }
    setSaving(true);
    try {
      const created = await createStaffAccount({
        fullName: newFullName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        phone: newPhone.trim(),
        role: newRole,
      });
      setCreateOpen(false);
      setNewFullName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('ctv123456');
      await loadMatrix();
      setMode('staff');
      syncStaffDraft(created);
      showToast(`Đã tạo tài khoản ${created.fullName} (${ROLE_LABEL_MAP[created.role]})!`, 'success', 3500);
    } catch (err) {
      showToast(err.message || 'Lỗi tạo tài khoản nhân sự', 'error');
    } finally {
      setSaving(false);
    }
  };

  const renderToggle = (isOn, onClick, locked = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={locked}
      aria-pressed={isOn}
      style={{
        width: 42,
        height: 24,
        borderRadius: 999,
        border: 'none',
        position: 'relative',
        background: isOn ? '#c92127' : '#cbd5e1',
        opacity: locked ? 0.55 : 1,
        cursor: locked ? 'not-allowed' : 'pointer',
        transition: 'background 0.18s ease',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: isOn ? 21 : 3,
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: '#ffffff',
          boxShadow: '0 1px 3px rgba(0,0,0,0.28)',
          transition: 'left 0.18s ease',
        }}
      />
    </button>
  );

  return (
    <div style={{ width: '100%', padding: '0 0 60px' }}>
      {/* Seller Center Header Banner */}
      <div className="adm-page-head">
        <div>
          <h1>Ma Trận Phân Quyền &amp; Nhân Sự (RBAC)</h1>
          <p>
            Quản lý tập trung tại 1 màn hình: phân quyền mặc định theo Chức vụ và tùy chỉnh riêng cho từng Nhân sự / Cộng tác viên
          </p>
        </div>
        <div className="adm-head-actions">
          <button type="button" className="adm-head-btn-glass" onClick={loadMatrix}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
          <button type="button" className="adm-head-btn-white" onClick={() => setCreateOpen(true)}>
            <UserPlus size={15} /> Thêm Cộng tác viên
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="adm-kpi-grid">
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fdecec', color: '#c92127' }}>
            <Shield size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{ROLE_CONFIG.length}</div>
            <div className="adm-kpi-lbl">Chức vụ hệ thống</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#eff6ff', color: '#0b74e5' }}>
            <Users size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{staffList.length}</div>
            <div className="adm-kpi-lbl">Nhân sự &amp; CTV nội bộ</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fff7ed', color: '#ea580c' }}>
            <Sliders size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{customOverrideStaffCount}</div>
            <div className="adm-kpi-lbl">TK có quyền tùy chỉnh riêng</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#ecfdf5', color: '#0f9d58' }}>
            <Layers size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{totalPermissionsCount}</div>
            <div className="adm-kpi-lbl">Quyền chi tiết ({catalog.length} nhóm)</div>
          </div>
        </div>
      </div>

      {/* 2-Mode Switcher Bar (Kiểu 1 chuẩn nhất) */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 16px',
          marginBottom: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${mode === 'roles' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '8px 16px', fontSize: '0.84rem' }}
            onClick={() => setMode('roles')}
          >
            <Layers size={15} /> Chế độ 1: Ma Trận Theo Chức Vụ
          </button>
          <button
            type="button"
            className={`btn ${mode === 'staff' ? 'btn-primary' : 'btn-outline'}`}
            style={{ padding: '8px 16px', fontSize: '0.84rem' }}
            onClick={() => setMode('staff')}
          >
            <Users size={15} /> Chế độ 2: Tùy Chỉnh Riêng Từng Nhân Sự / CTV ({staffList.length})
          </button>
        </div>

        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          <Lock size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
          Chỉ hiển thị nhân sự nội bộ (đã lọc bỏ Độc giả) • Hiệu lực API tức thì
        </span>
      </div>

      {loading ? (
        <div className="glass-panel" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          Đang tải ma trận phân quyền từ máy chủ...
        </div>
      ) : mode === 'roles' ? (
        /* ==================== MODE 1: ROLE PERMISSION MATRIX ==================== */
        <div className="glass-panel" style={{ overflowX: 'auto' }}>
          <table className="enterprise-table">
            <thead>
              <tr>
                <th style={{ minWidth: 280 }}>Module &amp; Quyền chức năng</th>
                {ROLE_CONFIG.map((r) => (
                  <th key={r.key} style={{ textAlign: 'center', minWidth: 120 }}>
                    <div>{r.short}</div>
                    <div style={{ fontSize: '0.66rem', fontWeight: 500, textTransform: 'none', opacity: 0.75 }}>
                      {r.locked ? '(Cố định)' : `${(rolePerms[r.key] || []).length} quyền`}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {catalog.map((group) => (
                <React.Fragment key={group.tag}>
                  <tr>
                    <td
                      colSpan={1 + ROLE_CONFIG.length}
                      style={{
                        background: 'var(--primary-light)',
                        color: 'var(--primary-text)',
                        fontWeight: 800,
                        fontSize: '0.78rem',
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        padding: '10px 16px',
                      }}
                    >
                      {group.module} ({group.tag})
                    </td>
                  </tr>
                  {(group.items || []).map((item) => (
                    <tr key={item.code}>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-main)' }}>
                          {item.label}
                        </div>
                        <div style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                          {item.code}
                        </div>
                      </td>
                      {ROLE_CONFIG.map((r) => {
                        const isOn = r.locked || (rolePerms[r.key] || []).includes(item.code);
                        return (
                          <td key={r.key} style={{ textAlign: 'center' }}>
                            <div style={{ display: 'inline-flex', justifyContent: 'center' }}>
                              {renderToggle(
                                isOn,
                                () => handleToggleRolePermission(r.key, item.code),
                                r.locked
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* ==================== MODE 2: PER-STAFF OVERRIDE MATRIX ==================== */
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(250px, 310px) minmax(0, 1fr)',
            gap: 16,
            alignItems: 'start',
          }}
          className="admin-grid-2-asym"
        >
          {/* Left: Internal Staff Selector List */}
          <div className="glass-panel" style={{ padding: 12 }}>
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                padding: '4px 8px 10px',
                borderBottom: '1px solid var(--border)',
                marginBottom: 8,
              }}
            >
              Nhân sự &amp; Cộng tác viên ({staffList.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {staffList.map((st) => {
                const isSelected = selectedStaff && Number(selectedStaff.id) === Number(st.id);
                const hasOv = (st.grants?.length || 0) > 0 || (st.revokes?.length || 0) > 0;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => syncStaffDraft(st)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: isSelected ? '1.5px solid #c92127' : '1px solid var(--border)',
                      background: isSelected ? 'var(--primary-light)' : 'var(--bg-card)',
                      cursor: 'pointer',
                      width: '100%',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: '0.86rem', color: 'var(--text-main)' }}>{st.fullName}</strong>
                      <span
                        className={`badge ${
                          st.role === 'ROLE_ADMIN'
                            ? 'badge-danger'
                            : st.role === 'ROLE_LIBRARIAN'
                              ? 'badge-info'
                              : 'badge-warning'
                        }`}
                        style={{ fontSize: '0.66rem' }}
                      >
                        {ROLE_LABEL_MAP[st.role] || st.role}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 2 }}>{st.email}</div>
                    <div style={{ fontSize: '0.72rem', marginTop: 5, display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, color: 'var(--primary-text)' }}>
                        {st.effectivePermissions?.length || 0}/{totalPermissionsCount} quyền
                      </span>
                      {hasOv && (
                        <span style={{ color: '#d97706', fontWeight: 700 }}>
                          • Tùy chỉnh (+{st.grants?.length || 0}/-{st.revokes?.length || 0})
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Staff Detail Permission Matrix */}
          {selectedStaff ? (
            <div className="glass-panel" style={{ padding: 18 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: 12,
                  paddingBottom: 14,
                  marginBottom: 16,
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <div>
                  <h3 style={{ margin: '0 0 4px', fontSize: '1.1rem', fontWeight: 900, color: 'var(--text-main)' }}>
                    {selectedStaff.fullName}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{selectedStaff.email}</div>
                  <div style={{ marginTop: 6, fontSize: '0.78rem', fontWeight: 700, color: draftGrants.length || draftRevokes.length ? '#d97706' : '#059669' }}>
                    {draftRole === 'ROLE_ADMIN'
                      ? 'Quản trị viên toàn quyền cố định'
                      : draftGrants.length || draftRevokes.length
                        ? `Đang tùy chỉnh riêng: +${draftGrants.length} cấp thêm, -${draftRevokes.length} thu hồi so với chức vụ`
                        : 'Đang dùng đúng 100% bộ quyền mặc định theo chức vụ'}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    className="input-field"
                    value={draftRole}
                    disabled={selectedStaff.role === 'ROLE_ADMIN'}
                    onChange={(e) => handleDraftRoleSwitch(e.target.value)}
                    style={{ width: 175, padding: '7px 10px', fontSize: '0.82rem', fontWeight: 700 }}
                  >
                    {ROLE_CONFIG.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>

                  {draftRole !== 'ROLE_ADMIN' && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={saving}
                      onClick={handleResetStaffOverrides}
                      style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                    >
                      <RotateCcw size={14} /> Khôi phục mẫu
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={saving || draftRole === 'ROLE_ADMIN'}
                    onClick={handleSaveStaffPermissions}
                    style={{ padding: '7px 16px', fontSize: '0.82rem' }}
                  >
                    <Save size={14} /> {saving ? 'Đang lưu...' : 'Lưu phân quyền'}
                  </button>
                </div>
              </div>

              {/* Permission Groups for Selected Staff */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {catalog.map((group) => (
                  <div
                    key={group.tag}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        padding: '9px 14px',
                        background: 'var(--bg-elevated)',
                        fontWeight: 800,
                        fontSize: '0.76rem',
                        textTransform: 'uppercase',
                        color: 'var(--primary-text)',
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      {group.module}
                    </div>
                    {(group.items || []).map((item) => {
                      const roleBase = rolePerms[draftRole] || [];
                      const inBase = draftRole === 'ROLE_ADMIN' || roleBase.includes(item.code);
                      const isOn =
                        draftRole === 'ROLE_ADMIN'
                          ? true
                          : inBase
                            ? !draftRevokes.includes(item.code)
                            : draftGrants.includes(item.code);

                      let tagText = 'Theo chức vụ';
                      let tagBg = 'transparent';
                      let tagColor = 'var(--text-muted)';
                      if (draftRole !== 'ROLE_ADMIN') {
                        if (!inBase && draftGrants.includes(item.code)) {
                          tagText = '+ Cấp thêm riêng';
                          tagBg = '#ecfdf5';
                          tagColor = '#065f46';
                        } else if (inBase && draftRevokes.includes(item.code)) {
                          tagText = '− Thu hồi riêng';
                          tagBg = '#fef2f2';
                          tagColor = '#b91c1c';
                        }
                      }

                      return (
                        <div
                          key={item.code}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '10px 14px',
                            borderBottom: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                              {item.label}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
                              <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                                {item.code}
                              </span>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: tagBg === 'transparent' ? 0 : '1px 7px',
                                  borderRadius: 999,
                                  background: tagBg,
                                  color: tagColor,
                                }}
                              >
                                {tagText}
                              </span>
                            </div>
                          </div>
                          {renderToggle(
                            isOn,
                            () => handleToggleStaffPerm(item.code),
                            draftRole === 'ROLE_ADMIN'
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="glass-panel" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
              Chọn một nhân sự ở danh sách bên trái để tùy chỉnh phân quyền chi tiết.
            </div>
          )}
        </div>
      )}

      {/* Modal: Create Collaborator / Staff Account */}
      {createOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 140,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateStaff}
            className="glass-panel"
            style={{ width: '100%', maxWidth: 460, padding: 22 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>Thêm Tài Khoản Cộng Tác Viên / Nhân Sự</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                  Họ và tên *
                </label>
                <input
                  className="input-field"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="VD: Nguyễn Minh Anh"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                  Email đăng nhập *
                </label>
                <input
                  type="email"
                  className="input-field"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="ctv.minhanh@sanhoantien.click"
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                    Mật khẩu khởi tạo
                  </label>
                  <input
                    className="input-field"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                    Chức vụ ban đầu
                  </label>
                  <select
                    className="input-field"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                  >
                    <option value="ROLE_COLLABORATOR">Cộng tác viên (CTV)</option>
                    <option value="ROLE_LIBRARIAN">Thủ thư / Quản lý</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                  Số điện thoại (tùy chọn)
                </label>
                <input
                  className="input-field"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="09xxxxxxxx"
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)}>
                Hủy
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <CheckCircle2 size={15} /> {saving ? 'Đang tạo...' : 'Tạo & Mở phân quyền'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

