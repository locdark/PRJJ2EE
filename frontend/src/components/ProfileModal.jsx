import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  User,
  Phone,
  MapPin,
  Mail,
  Camera,
  Check,
  Lock,
  ShieldCheck,
  CreditCard,
  Loader2,
  KeyRound,
} from 'lucide-react';
import {
  getMyProfile,
  updateMyProfile,
  uploadMyAvatar,
  changeMyPassword,
} from '../services/api';
import { showToast } from './Toast';

const PRESET_AVATARS = [
  'https://api.dicebear.com/9.x/avataaars/svg?seed=SmartLibReader1',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=SmartLibReader2',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=SmartLibScholar',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=SmartLibStudent',
];

const ROLE_LABELS = {
  ROLE_ADMIN: 'Quản trị viên',
  ADMIN: 'Quản trị viên',
  ROLE_LIBRARIAN: 'Thủ thư',
  LIBRARIAN: 'Thủ thư',
  ROLE_COLLABORATOR: 'Cộng tác viên',
  COLLABORATOR: 'Cộng tác viên',
  ROLE_READER: 'Độc giả',
  READER: 'Độc giả',
};

export default function ProfileModal({ isOpen, onClose, user, onProfileUpdated }) {
  const [activeTab, setActiveTab] = useState('info'); // 'info' | 'password'
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [studentId, setStudentId] = useState('');
  const [avatar, setAvatar] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('ROLE_READER');
  const [provider, setProvider] = useState('LOCAL');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    setActiveTab('info');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setLoading(true);
    getMyProfile()
      .then((p) => {
        setFullName(p.fullName || '');
        setPhone(p.phone || '');
        setAddress(p.address || '');
        setStudentId(p.studentId || '');
        setAvatar(p.avatar || '');
        setEmail(p.email || user.email || '');
        setRole(p.role || user.role || 'ROLE_READER');
        setProvider(p.provider || 'LOCAL');
      })
      .catch(() => {
        setFullName(user.fullName || '');
        setPhone(user.phone || '');
        setAddress(user.address || '');
        setStudentId(user.studentId || '');
        setAvatar(user.avatar || '');
        setEmail(user.email || '');
        setRole(user.role || 'ROLE_READER');
      })
      .finally(() => setLoading(false));
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ảnh đại diện tối đa 5MB.', 'warning');
      return;
    }
    setUploadingAvatar(true);
    try {
      const res = await uploadMyAvatar(file);
      const newUrl = res.avatar || res.user?.avatar || '';
      setAvatar(newUrl);
      if (onProfileUpdated && res.user) {
        onProfileUpdated(res.user);
      }
      showToast('Đã cập nhật ảnh đại diện thành công!', 'success');
    } catch (err) {
      showToast(err.message || 'Không thể tải lên ảnh đại diện', 'error');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      showToast('Vui lòng nhập họ và tên hợp lệ.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateMyProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        studentId: studentId.trim(),
        avatar: avatar.trim(),
      });
      if (onProfileUpdated) {
        onProfileUpdated(updated);
      }
      showToast('Đã lưu thông tin hồ sơ cá nhân!', 'success');
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật hồ sơ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('Mật khẩu mới cần ít nhất 6 ký tự.', 'warning');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Mật khẩu xác nhận không khớp!', 'error');
      return;
    }
    setChangingPass(true);
    try {
      await changeMyPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Đổi mật khẩu thành công!', 'success');
    } catch (err) {
      showToast(err.message || 'Không thể đổi mật khẩu', 'error');
    } finally {
      setChangingPass(false);
    }
  };

  const initials = (fullName || email || 'U')
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 155,
        background: 'rgba(15, 23, 42, 0.7)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
      }}
      onClick={onClose}
    >
      <div
        className="modal-responsive-card animate-fade-in"
        style={{
          width: '100%',
          maxWidth: 580,
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: 18,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          color: 'var(--text-main)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner with Avatar */}
        <div
          style={{
            background: 'linear-gradient(120deg, #b91c1c, #c92127 58%, #ea580c)',
            color: '#fff',
            padding: '20px 22px',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hồ sơ cá nhân"
            style={{
              position: 'absolute',
              top: 14,
              right: 14,
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.2)',
              color: '#fff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={17} />
          </button>

          {/* Avatar with Camera Upload trigger */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <div
              style={{
                width: 78,
                height: 78,
                borderRadius: '50%',
                border: '3px solid rgba(255,255,255,0.9)',
                overflow: 'hidden',
                background: 'rgba(15,23,42,0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.5rem',
                fontWeight: 900,
                color: '#fff',
                boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
              }}
            >
              {avatar ? (
                <img
                  src={avatar}
                  alt={fullName}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                initials
              )}
            </div>

            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              title="Tải ảnh đại diện từ máy"
              style={{
                position: 'absolute',
                bottom: 0,
                right: -2,
                width: 28,
                height: 28,
                borderRadius: '50%',
                border: '2px solid #fff',
                background: '#0f172a',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {uploadingAvatar ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              style={{ display: 'none' }}
              onChange={handleAvatarFileChange}
            />
          </div>

          <div style={{ minWidth: 0, flex: 1, paddingRight: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 900 }}>
                {fullName || 'Độc giả SmartLibrary'}
              </h3>
              <span
                style={{
                  background: 'rgba(255,255,255,0.22)',
                  padding: '2px 9px',
                  borderRadius: 999,
                  fontSize: '0.7rem',
                  fontWeight: 800,
                }}
              >
                {ROLE_LABELS[role] || 'Độc giả'}
              </span>
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.92, marginTop: 3 }}>
              {email}
            </div>
            <div style={{ fontSize: '0.72rem', opacity: 0.85, marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={13} />
              <span>Tài khoản {provider === 'GOOGLE' ? 'Google OAuth 2.0' : 'SmartLibrary'} • Bấm biểu tượng máy ảnh để đổi ảnh</span>
            </div>
          </div>
        </div>

        {/* Tab Bar */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            padding: '12px 20px 0',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            style={{
              border: 'none',
              background: 'none',
              padding: '8px 14px 11px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontWeight: 800,
              fontSize: '0.86rem',
              color: activeTab === 'info' ? 'var(--primary-text)' : 'var(--text-muted)',
              borderBottom: activeTab === 'info' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <User size={15} /> Thông tin cá nhân
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('password')}
            style={{
              border: 'none',
              background: 'none',
              padding: '8px 14px 11px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontWeight: 800,
              fontSize: '0.86rem',
              color: activeTab === 'password' ? 'var(--primary-text)' : 'var(--text-muted)',
              borderBottom: activeTab === 'password' ? '2.5px solid var(--primary)' : '2.5px solid transparent',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <KeyRound size={15} /> Đổi mật khẩu
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '18px 22px 22px' }}>
          {loading ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
              <Loader2 size={24} className="animate-spin" style={{ marginBottom: 8 }} />
              <div>Đang tải hồ sơ cá nhân...</div>
            </div>
          ) : activeTab === 'info' ? (
            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-grid-2">
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <User size={13} /> Họ và tên *
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Phone size={13} /> Số điện thoại
                  </label>
                  <input
                    type="tel"
                    className="input-field"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901 234 567"
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Mail size={13} /> Email tài khoản
                  </label>
                  <input
                    type="email"
                    className="input-field"
                    value={email}
                    disabled
                    style={{ opacity: 0.7, cursor: 'not-allowed' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <CreditCard size={13} /> Mã sinh viên / Thẻ bạn đọc
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="VD: 22DH110123"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                  <MapPin size={13} /> Địa chỉ liên hệ
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Số nhà, đường, phường/xã, quận/huyện, TP..."
                />
              </div>

              {/* Avatar URL + Quick Presets */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    Ảnh đại diện (Tải ảnh từ máy hoặc chọn mẫu)
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                  >
                    <Camera size={13} /> {uploadingAvatar ? 'Đang tải...' : 'Chọn ảnh từ máy'}
                  </button>
                </div>

                <input
                  type="text"
                  className="input-field"
                  value={avatar}
                  onChange={(e) => setAvatar(e.target.value)}
                  placeholder="Hoặc dán link ảnh https://..."
                  style={{ marginBottom: 8, fontSize: '0.8rem' }}
                />

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Chọn nhanh:</span>
                  {PRESET_AVATARS.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setAvatar(url)}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        padding: 0,
                        overflow: 'hidden',
                        border: avatar === url ? '2.5px solid var(--primary)' : '1.5px solid var(--border)',
                        cursor: 'pointer',
                        background: 'var(--bg-card)',
                      }}
                    >
                      <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
                style={{ width: '100%', minHeight: 44, fontSize: '0.92rem', fontWeight: 800, marginTop: 4 }}
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={17} />}
                {saving ? 'Đang lưu hồ sơ...' : 'Lưu Thông Tin Cá Nhân'}
              </button>
            </form>
          ) : provider === 'GOOGLE' || provider === 'FACEBOOK' ? (
            <div
              style={{
                padding: '22px 18px',
                borderRadius: 12,
                border: '1px solid var(--border)',
                background: 'var(--bg-elevated)',
                textAlign: 'center',
              }}
            >
              <ShieldCheck size={34} color="var(--primary-text)" style={{ marginBottom: 10 }} />
              <h4 style={{ margin: '0 0 8px', fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Tài khoản liên kết {provider === 'GOOGLE' ? 'Google OAuth 2.0' : 'Facebook OAuth'}
              </h4>
              <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                SmartLibrary không lưu mật khẩu {provider === 'GOOGLE' ? 'Gmail' : 'Facebook'} của bạn. Mọi thay đổi mật khẩu và bảo mật 2 lớp được quản lý trực tiếp tại nhà cung cấp đăng nhập.
              </p>
              {provider === 'GOOGLE' && (
                <a
                  href="https://myaccount.google.com/security"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', padding: '9px 16px', fontSize: '0.84rem' }}
                >
                  <ShieldCheck size={15} /> Quản lý bảo mật trên Google Account
                </a>
              )}
            </div>
          ) : (
            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                  <Lock size={13} /> Mật khẩu hiện tại
                </label>
                <input
                  type="password"
                  className="input-field"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Nhập mật khẩu đang dùng"
                  required={provider !== 'GOOGLE'}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                  <KeyRound size={13} /> Mật khẩu mới (tối thiểu 6 ký tự)
                </label>
                <input
                  type="password"
                  className="input-field"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nhập mật khẩu mới"
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                  <KeyRound size={13} /> Nhập lại mật khẩu mới
                </label>
                <input
                  type="password"
                  className="input-field"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Xác nhận mật khẩu mới"
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={changingPass}
                style={{ width: '100%', minHeight: 44, fontSize: '0.92rem', fontWeight: 800, marginTop: 4 }}
              >
                {changingPass ? <Loader2 size={16} className="animate-spin" /> : <Check size={17} />}
                {changingPass ? 'Đang cập nhật mật khẩu...' : 'Cập Nhật Mật Khẩu'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
