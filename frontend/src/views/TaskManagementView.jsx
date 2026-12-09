import React, { useState, useEffect, useMemo } from 'react';
import {
  ClipboardList,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  Trash2,
  RotateCcw,
  RefreshCw,
  Calendar,
  User,
  TrendingUp,
  X,
  Lock,
} from 'lucide-react';
import {
  getWorkTasks,
  createWorkTask,
  updateWorkTaskProgress,
  approveWorkTask,
  rejectWorkTask,
  deleteWorkTask,
} from '../services/api';
import { showToast, confirmAction } from '../components/Toast';

const STATUS_META = {
  TODO: { label: 'Chờ làm', badge: 'badge-secondary' },
  IN_PROGRESS: { label: 'Đang thực hiện', badge: 'badge-info' },
  REVIEW: { label: 'Chờ duyệt (100%)', badge: 'badge-warning' },
  DONE: { label: 'Hoàn thành', badge: 'badge-success' },
};

const PRIORITY_META = {
  LOW: { label: 'Thấp', color: '#64748b', bg: '#f1f5f9' },
  MEDIUM: { label: 'Trung bình', color: '#0b74e5', bg: '#eff6ff' },
  HIGH: { label: 'Cao', color: '#ea580c', bg: '#fff7ed' },
  URGENT: { label: 'Khẩn cấp', color: '#c92127', bg: '#fdecec' },
};

export default function TaskManagementView({ permissions = [] }) {
  const [tasks, setTasks] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [scope, setScope] = useState('OWN');
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [draftProgress, setDraftProgress] = useState({});

  // Create Task Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Kho sách');
  const [priority, setPriority] = useState('MEDIUM');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [submitting, setSubmitting] = useState(false);

  const hasPerm = (code) => permissions.includes(code);
  const canCreate = hasPerm('TASK_CREATE_ASSIGN');
  const canUpdate = hasPerm('TASK_UPDATE_PROGRESS');
  const canApprove = hasPerm('TASK_APPROVE_DONE');
  const canDelete = hasPerm('TASK_DELETE');

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const data = await getWorkTasks();
      const list = data.tasks || [];
      setTasks(list);
      setAssignees(data.assignees || []);
      setScope(data.scope || 'OWN');
      const map = {};
      list.forEach((t) => {
        map[t.id] = t.progress ?? 0;
      });
      setDraftProgress(map);
      if ((data.assignees || []).length > 0 && !assigneeId) {
        setAssigneeId(String(data.assignees[0].id));
      }
    } catch (err) {
      showToast(err.message || 'Không thể tải danh sách công việc', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await createWorkTask({
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        assigneeId: assigneeId || null,
        dueDate,
      });
      setModalOpen(false);
      setTitle('');
      setDescription('');
      showToast('Đã tạo và phân công công việc mới!', 'success');
      loadTasks();
    } catch (err) {
      showToast(err.message || 'Không thể tạo công việc', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProgress = async (task) => {
    const pct = Number(draftProgress[task.id] ?? task.progress ?? 0);
    try {
      await updateWorkTaskProgress(task.id, { progress: pct });
      showToast(
        pct === 100
          ? `Đã cập nhật 100% và gửi duyệt hoàn thành: "${task.title}"`
          : `Đã lưu tiến độ ${pct}% cho "${task.title}"`,
        'success'
      );
      loadTasks();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật tiến độ', 'error');
    }
  };

  const handleApprove = async (task) => {
    try {
      await approveWorkTask(task.id, 'Đã kiểm tra và duyệt hoàn thành.');
      showToast(`Đã duyệt hoàn thành "${task.title}"!`, 'success');
      loadTasks();
    } catch (err) {
      showToast(err.message || 'Lỗi duyệt hoàn thành', 'error');
    }
  };

  const handleReject = async (task) => {
    try {
      await rejectWorkTask(task.id, 'Vui lòng rà soát và bổ sung thêm trước khi gửi duyệt lại.');
      showToast(`Đã trả lại "${task.title}" để cập nhật thêm.`, 'info');
      loadTasks();
    } catch (err) {
      showToast(err.message || 'Lỗi trả lại công việc', 'error');
    }
  };

  const handleDelete = async (task) => {
    const ok = await confirmAction(`Xác nhận xóa công việc "${task.title}"?`);
    if (!ok) return;
    try {
      await deleteWorkTask(task.id);
      showToast('Đã xóa đầu việc.', 'info');
      loadTasks();
    } catch (err) {
      showToast(err.message || 'Không thể xóa công việc', 'error');
    }
  };

  const stats = useMemo(() => {
    const total = tasks.length;
    const inProgress = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const review = tasks.filter((t) => t.status === 'REVIEW').length;
    const avgPct = total
      ? Math.round(tasks.reduce((sum, t) => sum + Number(t.progress || 0), 0) / total)
      : 0;
    return { total, inProgress, review, avgPct };
  }, [tasks]);

  const filteredTasks = useMemo(
    () => tasks.filter((t) => statusFilter === 'ALL' || t.status === statusFilter),
    [tasks, statusFilter]
  );

  return (
    <div style={{ width: '100%', padding: '0 0 60px' }}>
      {/* Seller Center Header Banner */}
      <div className="adm-page-head">
        <div>
          <h1>Quản Lý Công Việc &amp; Tiến Độ ({tasks.length})</h1>
          <p>
            {scope === 'ALL'
              ? 'Phạm vi toàn nhóm: Phân công việc cho Thủ thư / Cộng tác viên, theo dõi % tiến độ và duyệt hoàn thành'
              : 'Phạm vi cá nhân: Theo dõi các đầu việc được phân công cho bạn và cập nhật % tiến độ thực hiện'}
          </p>
        </div>
        <div className="adm-head-actions">
          <button type="button" className="adm-head-btn-glass" onClick={loadTasks}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
          {canCreate ? (
            <button type="button" className="adm-head-btn-white" onClick={() => setModalOpen(true)}>
              <Plus size={16} /> Giao Việc Mới
            </button>
          ) : (
            <span
              className="adm-head-btn-glass"
              style={{ opacity: 0.85, cursor: 'default' }}
              title="Cần quyền TASK_CREATE_ASSIGN"
            >
              <Lock size={13} /> Chỉ xem / cập nhật việc được giao
            </span>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="adm-kpi-grid">
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fdecec', color: '#c92127' }}>
            <ClipboardList size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{stats.total}</div>
            <div className="adm-kpi-lbl">{scope === 'ALL' ? 'Tổng việc toàn nhóm' : 'Việc được giao cho bạn'}</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#eff6ff', color: '#0b74e5' }}>
            <Clock size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{stats.inProgress}</div>
            <div className="adm-kpi-lbl">Đang thực hiện</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#fff7ed', color: '#ea580c' }}>
            <AlertCircle size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{stats.review}</div>
            <div className="adm-kpi-lbl">Chờ duyệt hoàn thành</div>
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-ico" style={{ background: '#ecfdf5', color: '#0f9d58' }}>
            <TrendingUp size={20} />
          </div>
          <div>
            <div className="adm-kpi-val">{stats.avgPct}%</div>
            <div className="adm-kpi-lbl">Tiến độ trung bình</div>
          </div>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div
        className="glass-panel"
        style={{
          padding: '12px 16px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'ALL', label: `Tất cả (${tasks.length})` },
            { id: 'TODO', label: 'Chờ làm' },
            { id: 'IN_PROGRESS', label: 'Đang thực hiện' },
            { id: 'REVIEW', label: 'Chờ duyệt' },
            { id: 'DONE', label: 'Hoàn thành' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className={`btn ${statusFilter === f.id ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '6px 14px', fontSize: '0.8rem' }}
              onClick={() => setStatusFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tasks Grid */}
      {loading ? (
        <div className="glass-panel" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          Đang tải danh sách công việc...
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="glass-panel" style={{ padding: 44, textAlign: 'center', color: 'var(--text-muted)' }}>
          Chưa có đầu việc nào ở trạng thái này.
        </div>
      ) : (
        <div className="admin-grid-2" style={{ gap: 14 }}>
          {filteredTasks.map((task) => {
            const st = STATUS_META[task.status] || STATUS_META.TODO;
            const pr = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
            const currentPct = Number(draftProgress[task.id] ?? task.progress ?? 0);
            const hasChanged = currentPct !== Number(task.progress ?? 0);
            const canSlide = canUpdate && (task.status !== 'DONE' || canApprove);

            return (
              <div
                key={task.id}
                className="glass-panel"
                style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                {/* Top Tags */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: 'var(--primary-light)',
                        color: 'var(--primary-text)',
                      }}
                    >
                      {task.category}
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: pr.bg,
                        color: pr.color,
                      }}
                    >
                      Ưu tiên: {pr.label}
                    </span>
                  </div>
                  <span className={`badge ${st.badge}`}>{st.label}</span>
                </div>

                {/* Title & Description */}
                <div>
                  <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {task.title}
                  </h3>
                  {task.description && (
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      {task.description}
                    </p>
                  )}
                </div>

                {/* Meta Row */}
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <User size={13} /> Phụ trách: <strong style={{ color: 'var(--text-main)' }}>{task.assigneeName || 'Chưa gán'}</strong>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Calendar size={13} /> Hạn: <strong style={{ color: 'var(--text-main)' }}>{task.dueDate || '—'}</strong>
                  </span>
                </div>

                {task.reviewerNote && (
                  <div
                    style={{
                      fontSize: '0.76rem',
                      padding: '7px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Ghi chú duyệt: {task.reviewerNote}
                  </div>
                )}

                {/* Progress Bar + Interactive Slider */}
                <div style={{ paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Tiến độ thực hiện</span>
                    <strong style={{ color: currentPct === 100 ? '#0f9d58' : '#c92127', fontSize: '0.88rem' }}>
                      {currentPct}%
                    </strong>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${currentPct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: currentPct === 100 ? '#0f9d58' : 'linear-gradient(90deg, #c92127, #f7941d)',
                        transition: 'width 0.2s ease',
                      }}
                    />
                  </div>
                  {canSlide && (
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={currentPct}
                      onChange={(e) =>
                        setDraftProgress((prev) => ({ ...prev, [task.id]: Number(e.target.value) }))
                      }
                      style={{ width: '100%', marginTop: 8, accentColor: '#c92127', cursor: 'pointer' }}
                    />
                  )}
                </div>

                {/* Action Footer */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
                  {canSlide && hasChanged && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                      onClick={() => handleSaveProgress(task)}
                    >
                      Lưu tiến độ ({currentPct}%)
                    </button>
                  )}

                  {canApprove && task.status === 'REVIEW' && (
                    <>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                        onClick={() => handleReject(task)}
                      >
                        <RotateCcw size={13} /> Yêu cầu sửa
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{
                          padding: '6px 12px',
                          fontSize: '0.78rem',
                          background: '#0f9d58',
                          color: '#fff',
                          border: 'none',
                        }}
                        onClick={() => handleApprove(task)}
                      >
                        <CheckCircle2 size={14} /> Duyệt hoàn thành
                      </button>
                    </>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '6px 10px', fontSize: '0.78rem', color: '#dc2626' }}
                      onClick={() => handleDelete(task)}
                      title="Xóa công việc"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      {modalOpen && (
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
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            className="glass-panel"
            style={{ width: '100%', maxWidth: 500, padding: 22 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>Giao Công Việc Mới</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                  Tên công việc *
                </label>
                <input
                  className="input-field"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Nhập 15 sách mới và cập nhật giá bìa Flash Sale"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                  Mô tả chi tiết
                </label>
                <textarea
                  className="input-field"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Yêu cầu cụ thể, tiêu chí hoàn thành..."
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                    Người phụ trách
                  </label>
                  <select
                    className="input-field"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                  >
                    {assignees.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.fullName} ({a.role.replace('ROLE_', '')})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                    Hạn hoàn thành
                  </label>
                  <input
                    type="date"
                    className="input-field"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                    Phân nhóm
                  </label>
                  <select className="input-field" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="Kho sách">Kho sách</option>
                    <option value="Mượn trả">Mượn trả</option>
                    <option value="Nội dung / Banner">Nội dung / Banner</option>
                    <option value="Kỹ thuật / Hệ thống">Kỹ thuật / Hệ thống</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 4 }}>
                    Mức ưu tiên
                  </label>
                  <select className="input-field" value={priority} onChange={(e) => setPriority(e.target.value)}>
                    <option value="LOW">Thấp</option>
                    <option value="MEDIUM">Trung bình</option>
                    <option value="HIGH">Cao</option>
                    <option value="URGENT">Khẩn cấp</option>
                  </select>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>
                Hủy
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Plus size={15} /> {submitting ? 'Đang tạo...' : 'Giao việc ngay'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

