const BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

function authHeaders(extra = {}) {
  const headers = { ...extra };
  const token = localStorage.getItem('library_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function parseErrorMessage(res, fallback) {
  try {
    const text = await res.text();
    if (!text) return fallback;
    try {
      const json = JSON.parse(text);
      return json.message || json.error || fallback;
    } catch {
      return text;
    }
  } catch {
    return fallback;
  }
}

export async function graphqlQuery(query, variables = {}, token = null) {
  const headers = authHeaders({ 'Content-Type': 'application/json' });
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}/graphql`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });

  if (response.status === 401) {
    localStorage.removeItem('library_token');
  }

  const json = await response.json();
  if (json.errors && json.errors.length > 0) {
    const errMsg = json.errors[0].message || 'GraphQL Error';
    if (errMsg.includes('Expired') || errMsg.includes('JWT') || errMsg.includes('token')) {
      localStorage.removeItem('library_token');
    }
    throw new Error(errMsg);
  }
  return json.data;
}

export async function restLogin(email, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Đăng nhập không thành công'));
  }
  return await res.json();
}

export async function restRegister(userData) {
  const res = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(userData),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Đăng ký không thành công'));
  }
  return await res.json();
}

export async function restGoogleLogin(googleData) {
  const res = await fetch(`${BASE_URL}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(googleData),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Đăng nhập Google thất bại'));
  }
  return await res.json();
}

export async function restFacebookLogin(facebookData) {
  const res = await fetch(`${BASE_URL}/api/auth/facebook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(facebookData),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Đăng nhập Facebook thất bại'));
  }
  return await res.json();
}

export async function createVNPayUrl(recordId, amount) {
  const res = await fetch(`${BASE_URL}/api/vnpay/create-payment?recordId=${recordId || ''}&amount=${amount}`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tạo liên kết VNPay'));
  return await res.json();
}

export async function createSepayQR(recordId, amount) {
  const res = await fetch(`${BASE_URL}/api/sepay/create-payment?recordId=${recordId || ''}&amount=${amount}`, {
    method: 'POST',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tạo mã VietQR SePay'));
  return await res.json();
}

export async function checkSepayStatus(transactionId) {
  const res = await fetch(`${BASE_URL}/api/sepay/status/${encodeURIComponent(transactionId)}`, {
    headers: authHeaders(),
  });
  if (!res.ok) return null;
  return await res.json();
}

export async function processVNPayReturn(queryString) {
  const res = await fetch(`${BASE_URL}/api/vnpay/payment-return${queryString}`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Xử lý phản hồi VNPay thất bại'));
  return await res.json();
}

export async function getSystemSettings() {
  const res = await fetch(`${BASE_URL}/api/settings`);
  if (!res.ok) return null;
  return await res.json();
}

export async function getAdminSystemSettings() {
  const res = await fetch(`${BASE_URL}/api/settings/admin`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể tải cấu hình quản trị'));
  }
  return await res.json();
}

export async function getSystemStats() {
  try {
    const res = await fetch(`${BASE_URL}/api/settings/stats`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function incrementSearchHits() {
  try {
    await fetch(`${BASE_URL}/api/settings/increment-search`, { method: 'POST' });
  } catch {
    // silent
  }
}

export async function updateSystemSettings(settings) {
  const res = await fetch(`${BASE_URL}/api/settings`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(settings),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể cập nhật cấu hình hệ thống'));
  return await res.json();
}

export async function testDatabase(dbParams = null) {
  if (dbParams) {
    const res = await fetch(`${BASE_URL}/api/settings/test-db`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(dbParams),
    });
    return await res.json();
  }
  const res = await fetch(`${BASE_URL}/api/settings/test-db`, {
    headers: authHeaders(),
  });
  return await res.json();
}

export async function getServerMetrics() {
  const res = await fetch(`${BASE_URL}/api/settings/server-metrics`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải thông số máy chủ'));
  return await res.json();
}

export async function testCloudflare(apiKey, zoneId) {
  const res = await fetch(`${BASE_URL}/api/settings/test-cloudflare`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ apiKey, zoneId }),
  });
  return await res.json();
}

export async function testGeminiApi(apiKey, model, prompt = null) {
  const res = await fetch(`${BASE_URL}/api/settings/test-gemini`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ apiKey, model, prompt }),
  });
  return await res.json();
}

export async function listGeminiModels(apiKey) {
  const res = await fetch(`${BASE_URL}/api/settings/gemini-models`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ apiKey }),
  });
  return await res.json();
}

export async function testOAuth(provider, clientId, clientSecret) {
  const res = await fetch(`${BASE_URL}/api/settings/test-oauth`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ provider, clientId, clientSecret }),
  });
  return await res.json();
}

// ==================== RBAC & PERMISSION MATRIX APIs ====================

export async function getMyPermissions() {
  const res = await fetch(`${BASE_URL}/api/rbac/me`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải quyền người dùng'));
  return await res.json();
}

export async function getRbacMatrix() {
  const res = await fetch(`${BASE_URL}/api/rbac/matrix`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải ma trận phân quyền'));
  return await res.json();
}

export async function updateRolePermissions(roleName, permissions) {
  const res = await fetch(`${BASE_URL}/api/rbac/roles/${encodeURIComponent(roleName)}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ permissions }),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể cập nhật quyền chức vụ'));
  return await res.json();
}

export async function updateUserPermissions(userId, payload) {
  const res = await fetch(`${BASE_URL}/api/rbac/users/${userId}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể lưu phân quyền tài khoản'));
  return await res.json();
}

export async function resetUserOverrides(userId) {
  const res = await fetch(`${BASE_URL}/api/rbac/users/${userId}/overrides`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể khôi phục quyền mặc định'));
  return await res.json();
}

export async function createStaffAccount(payload) {
  const res = await fetch(`${BASE_URL}/api/rbac/staff`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tạo tài khoản nhân sự / CTV'));
  return await res.json();
}

// ==================== WORK TASK & PROGRESS APIs ====================

export async function getWorkTasks() {
  const res = await fetch(`${BASE_URL}/api/tasks`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải danh sách công việc'));
  return await res.json();
}

export async function createWorkTask(payload) {
  const res = await fetch(`${BASE_URL}/api/tasks`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tạo công việc mới'));
  return await res.json();
}

export async function updateWorkTaskProgress(taskId, payload) {
  const res = await fetch(`${BASE_URL}/api/tasks/${taskId}/progress`, {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể cập nhật tiến độ công việc'));
  return await res.json();
}

export async function approveWorkTask(taskId, note = '') {
  const res = await fetch(`${BASE_URL}/api/tasks/${taskId}/approve`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ note }),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể duyệt hoàn thành công việc'));
  return await res.json();
}

export async function rejectWorkTask(taskId, note = '') {
  const res = await fetch(`${BASE_URL}/api/tasks/${taskId}/reject`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ note }),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể gửi yêu cầu chỉnh sửa'));
  return await res.json();
}

export async function deleteWorkTask(taskId) {
  const res = await fetch(`${BASE_URL}/api/tasks/${taskId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể xóa công việc'));
  return await res.json();
}

// ==================== EBOOK READER & RENTAL APIs ====================

export async function getEbookAccess(bookId) {
  const res = await fetch(`${BASE_URL}/api/ebooks/${bookId}/access`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể kiểm tra quyền đọc Ebook'));
  return await res.json();
}

export async function fetchProtectedEbookPdf(bookId, mode = 'preview') {
  const res = await fetch(`${BASE_URL}/api/ebooks/${bookId}/pdf?mode=${encodeURIComponent(mode)}`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải nội dung Ebook'));
  return await res.arrayBuffer();
}

export async function rentEbook(bookId, days = 7) {
  const res = await fetch(`${BASE_URL}/api/ebooks/${bookId}/rent`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ days }),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tạo đơn thuê Ebook'));
  return await res.json();
}

export async function saveEbookBookmark(bookId, page) {
  const res = await fetch(`${BASE_URL}/api/ebooks/${bookId}/bookmark`, {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ page }),
  });
  if (!res.ok) return null;
  return await res.json();
}

export async function uploadEbookPdf(bookId, file, ebookPrice, previewPages) {
  const formData = new FormData();
  formData.append('file', file);
  if (ebookPrice) formData.append('ebookPrice', String(ebookPrice));
  if (previewPages) formData.append('previewPages', String(previewPages));

  const res = await fetch(`${BASE_URL}/api/ebooks/${bookId}/upload`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải lên tệp PDF Ebook'));
  return await res.json();
}

export async function deleteEbookPdf(bookId) {
  const res = await fetch(`${BASE_URL}/api/ebooks/${bookId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể gỡ tệp Ebook'));
  return await res.json();
}

// ==================== CUSTOMER PROFILE & AVATAR APIs ====================

export async function getMyProfile() {
  const res = await fetch(`${BASE_URL}/api/profile/me`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải hồ sơ cá nhân'));
  return await res.json();
}

export async function updateMyProfile(payload) {
  const res = await fetch(`${BASE_URL}/api/profile/me`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể cập nhật hồ sơ cá nhân'));
  return await res.json();
}

export async function uploadMyAvatar(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${BASE_URL}/api/profile/avatar`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể tải ảnh đại diện'));
  return await res.json();
}

export async function changeMyPassword(currentPassword, newPassword) {
  const res = await fetch(`${BASE_URL}/api/profile/password`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Không thể đổi mật khẩu'));
  return await res.json();
}
