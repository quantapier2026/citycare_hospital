// HMS Admin API client for /api/admin/* endpoints (stats, global search, patients,
// departments, staff RBAC, financials, chatbot FAQs, broadcasts, reports, and settings).
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// Parses JSON responses from HMS admin endpoints and surfaces backend error messages.
async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

// Builds Authorization Bearer headers for protected HMS admin requests.
function authHeaders(token: string, json = false): HeadersInit {
  const h: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

export const hmsApi = {
  getMe: (token: string) =>
    fetch(`${API_BASE}/api/admin/me`, { headers: authHeaders(token) }).then(handleJson<any>),

  getStats: (
    token: string,
    params?: { range?: string; date_from?: string; date_to?: string }
  ) => {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.date_from) qs.set('date_from', params.date_from);
    if (params?.date_to) qs.set('date_to', params.date_to);
    return fetch(`${API_BASE}/api/admin/stats${qs.toString() ? `?${qs}` : ''}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>);
  },

  globalSearch: (token: string, q: string) =>
    fetch(`${API_BASE}/api/admin/search?q=${encodeURIComponent(q)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  // Patients
  getPatients: (
    token: string,
    params?: {
      search?: string;
      status?: string;
      verified?: string;
      page?: number;
      limit?: number;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.verified && params.verified !== 'all') qs.set('verified', params.verified);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return fetch(`${API_BASE}/api/admin/patients${qs.toString() ? `?${qs}` : ''}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>);
  },

  getPatientDetail: (token: string, patientId: string) =>
    fetch(`${API_BASE}/api/admin/patients/${encodeURIComponent(patientId)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  setPatientStatus: (token: string, patientId: string, is_active: boolean) =>
    fetch(`${API_BASE}/api/admin/patients/${encodeURIComponent(patientId)}/status`, {
      method: 'PATCH',
      headers: authHeaders(token, true),
      body: JSON.stringify({ is_active }),
    }).then(handleJson<any>),

  // Appointments reschedule
  rescheduleAppointment: (
    token: string,
    appointmentId: string,
    appointment_date: string,
    appointment_time: string
  ) =>
    fetch(`${API_BASE}/api/admin/appointments/${encodeURIComponent(appointmentId)}/reschedule`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({ appointment_date, appointment_time }),
    }).then(handleJson<any>),

  // Departments
  createDepartment: (token: string, payload: any) =>
    fetch(`${API_BASE}/api/admin/departments`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  updateDepartment: (token: string, id: string, payload: any) =>
    fetch(`${API_BASE}/api/admin/departments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  deleteDepartment: (token: string, id: string) =>
    fetch(`${API_BASE}/api/admin/departments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }).then(handleJson<any>),

  // Staff
  getStaff: (token: string) =>
    fetch(`${API_BASE}/api/admin/staff`, { headers: authHeaders(token) }).then(handleJson<any[]>),

  createStaff: (token: string, payload: any) =>
    fetch(`${API_BASE}/api/admin/staff`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  updateStaff: (token: string, id: number, payload: any) =>
    fetch(`${API_BASE}/api/admin/staff/${id}`, {
      method: 'PUT',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  resetStaffPassword: (token: string, id: number, new_password: string) =>
    fetch(`${API_BASE}/api/admin/staff/${id}/reset-password`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({ new_password }),
    }).then(handleJson<any>),

  // Financials
  getFinancialSummary: (token: string) =>
    fetch(`${API_BASE}/api/admin/financials/summary`, { headers: authHeaders(token) }).then(
      handleJson<any>
    ),

  getPayments: (token: string) =>
    fetch(`${API_BASE}/api/admin/financials/payments`, { headers: authHeaders(token) }).then(
      handleJson<any[]>
    ),

  // Chatbot
  getChatbotStats: (token: string) =>
    fetch(`${API_BASE}/api/admin/chatbot/stats`, { headers: authHeaders(token) }).then(
      handleJson<any>
    ),

  getChatbotConfig: (token: string) =>
    fetch(`${API_BASE}/api/admin/chatbot/config`, { headers: authHeaders(token) }).then(
      handleJson<any>
    ),

  updateChatbotConfig: (token: string, payload: any) =>
    fetch(`${API_BASE}/api/admin/chatbot/config`, {
      method: 'PUT',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  getFaqs: (token: string) =>
    fetch(`${API_BASE}/api/admin/chatbot/faqs`, { headers: authHeaders(token) }).then(
      handleJson<any[]>
    ),

  createFaq: (token: string, payload: any) =>
    fetch(`${API_BASE}/api/admin/chatbot/faqs`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  updateFaq: (token: string, id: number, payload: any) =>
    fetch(`${API_BASE}/api/admin/chatbot/faqs/${id}`, {
      method: 'PUT',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  deleteFaq: (token: string, id: number) =>
    fetch(`${API_BASE}/api/admin/chatbot/faqs/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }).then(handleJson<any>),

  // Notifications
  getNotifications: (token: string) =>
    fetch(`${API_BASE}/api/admin/notifications`, { headers: authHeaders(token) }).then(
      handleJson<any[]>
    ),

  retryNotification: (token: string, id: number) =>
    fetch(`${API_BASE}/api/admin/notifications/${id}/retry`, {
      method: 'POST',
      headers: authHeaders(token),
    }).then(handleJson<any>),

  runReminders: (token: string) =>
    fetch(`${API_BASE}/api/admin/notifications/run-reminders`, {
      method: 'POST',
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getNotificationSettings: (token: string) =>
    fetch(`${API_BASE}/api/admin/notifications/settings`, { headers: authHeaders(token) }).then(
      handleJson<any>
    ),

  updateNotificationSettings: (token: string, payload: any) =>
    fetch(`${API_BASE}/api/admin/notifications/settings`, {
      method: 'PUT',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),

  broadcastAnnouncement: (token: string, title: string, message: string) =>
    fetch(`${API_BASE}/api/admin/notifications/broadcast`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({ title, message }),
    }).then(handleJson<any>),

  // Reports
  getReport: (token: string, type: string, date_from = '', date_to = '') => {
    const qs = new URLSearchParams();
    if (date_from) qs.set('date_from', date_from);
    if (date_to) qs.set('date_to', date_to);
    return fetch(
      `${API_BASE}/api/admin/reports/${encodeURIComponent(type)}${qs.toString() ? `?${qs}` : ''}`,
      { headers: authHeaders(token) }
    ).then(handleJson<any>);
  },

  downloadReportCsv: async (token: string, type: string, date_from = '', date_to = '') => {
    const qs = new URLSearchParams({ export: 'true' });
    if (date_from) qs.set('date_from', date_from);
    if (date_to) qs.set('date_to', date_to);
    const res = await fetch(`${API_BASE}/api/admin/reports/${encodeURIComponent(type)}?${qs}`, {
      headers: authHeaders(token),
    });
    if (!res.ok) throw new Error('Report export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `citycare_${type}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  // Settings
  getSettings: (token: string) =>
    fetch(`${API_BASE}/api/admin/settings`, { headers: authHeaders(token) }).then(handleJson<any>),

  updateSettings: (token: string, payload: any) =>
    fetch(`${API_BASE}/api/admin/settings`, {
      method: 'PUT',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    }).then(handleJson<any>),
};
