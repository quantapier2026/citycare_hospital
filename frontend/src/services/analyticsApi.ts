// Analytics & Reports Centre API client for /api/admin/analytics/* endpoints.
// Fetches overview KPIs, appointment/patient/department/financial analytics, insights, and exports.
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export interface AnalyticsFilterParams {
  range?: string;
  date_from?: string;
  date_to?: string;
  compare_from?: string;
  compare_to?: string;
  department_id?: string;
  doctor_id?: string;
  status?: string;
  payment_status?: string;
  page?: number;
  limit?: number;
}

export interface AnalyticsKpi {
  key: string;
  label: string;
  value: number;
  previous_value: number | null;
  change_pct: number | null;
  trend: 'up' | 'down' | 'flat' | 'none';
  unit: string;
}

// Parses JSON responses from analytics endpoints and surfaces backend error details.
async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

function buildQuery(params: AnalyticsFilterParams = {}): string {
  const qs = new URLSearchParams();
  if (params.range) qs.set('range', params.range);
  if (params.date_from) qs.set('date_from', params.date_from);
  if (params.date_to) qs.set('date_to', params.date_to);
  if (params.compare_from) qs.set('compare_from', params.compare_from);
  if (params.compare_to) qs.set('compare_to', params.compare_to);
  if (params.department_id && params.department_id !== 'all') qs.set('department_id', params.department_id);
  if (params.doctor_id && params.doctor_id !== 'all') qs.set('doctor_id', params.doctor_id);
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.payment_status && params.payment_status !== 'all') qs.set('payment_status', params.payment_status);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const analyticsApi = {
  getOverview: (token: string, params: AnalyticsFilterParams) =>
    fetch(`${API_BASE}/api/admin/analytics/overview${buildQuery(params)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getAppointments: (token: string, params: AnalyticsFilterParams) =>
    fetch(`${API_BASE}/api/admin/analytics/appointments${buildQuery(params)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getPatients: (token: string, params: AnalyticsFilterParams) =>
    fetch(`${API_BASE}/api/admin/analytics/patients${buildQuery(params)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getDepartments: (token: string, params: AnalyticsFilterParams) =>
    fetch(`${API_BASE}/api/admin/analytics/departments${buildQuery(params)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getDoctors: (token: string, params: AnalyticsFilterParams) =>
    fetch(`${API_BASE}/api/admin/analytics/doctors${buildQuery(params)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getFinance: (token: string, params: AnalyticsFilterParams) =>
    fetch(`${API_BASE}/api/admin/analytics/finance${buildQuery(params)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getInsights: (token: string, params: AnalyticsFilterParams) =>
    fetch(`${API_BASE}/api/admin/analytics/insights${buildQuery(params)}`, {
      headers: authHeaders(token),
    }).then(handleJson<any>),

  getReport: (token: string, reportType: string, params: AnalyticsFilterParams) =>
    fetch(
      `${API_BASE}/api/admin/analytics/reports/${encodeURIComponent(reportType)}${buildQuery({
        ...params,
      })}&format=json`.replace('?&', '?'),
      { headers: authHeaders(token) }
    ).then(handleJson<any>),

  downloadReport: async (
    token: string,
    reportType: string,
    format: 'csv' | 'xlsx' | 'pdf',
    params: AnalyticsFilterParams
  ) => {
    const q = buildQuery(params);
    const sep = q ? '&' : '?';
    const res = await fetch(
      `${API_BASE}/api/admin/analytics/reports/${encodeURIComponent(reportType)}${q}${sep}format=${format}`,
      { headers: authHeaders(token) }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: `Export failed (${res.status})` }));
      throw new Error(err.detail || 'Export failed');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const today = new Date().toISOString().slice(0, 10);
    a.download = `citycare_${reportType}_${today}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
