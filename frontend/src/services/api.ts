// Base URL for the FastAPI backend (defaults to local dev server when VITE_API_URL is unset).
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export interface ApiDepartment {
  id: string;
  name: string;
  tagline: string;
  description: string;
  image: string;
  head_doctor: string;
  treatments: string[];
}

export interface ApiDoctor {
  id: string;
  name: string;
  department_id: string;
  department_name: string;
  specialty: string;
  qualification: string;
  experience_years: number;
  consultation_fee: number;
  profile_image: string;
  bio: string;
  is_available: boolean;
  languages: string[];
  consultation_room: string;
  available_days: string[];
  available_slots: string[];
}

export interface AvailableSlotsResponse {
  doctor_id: string;
  doctor_name: string;
  appointment_date: string;
  available_slots: string[];
  booked_slots: string[];
}

export interface AppointmentCreatePayload {
  patient_name: string;
  phone: string;
  email: string;
  doctor_id: string;
  department_id: string;
  appointment_date: string;
  appointment_time: string;
  consent_given: boolean;
}

export interface ApiAppointment {
  id: string;
  patient_name: string;
  phone: string;
  email: string;
  doctor_id: string;
  doctor_name: string;
  department_id: string;
  department_name: string;
  appointment_date: string;
  appointment_time: string;
  booking_source?: string;
  status: string;
  created_at: string;
}

export interface ChatResponse {
  session_id: string;
  mode: 'gemini' | 'claude' | 'demo';
  reply: string;
  ui_type?:
    | 'doctors'
    | 'slots'
    | 'summary'
    | 'confirmation'
    | 'appointment'
    | 'my_appointments'
    | 'reschedule_slots'
    | 'reschedule_summary'
    | 'rescheduled'
    | 'cancel_summary'
    | 'cancelled'
    | 'auth_required'
    | null;
  ui_data?: any;
}

// Shared HTTP response parser: throws a descriptive Error with backend `detail` on non-2xx responses.
async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export interface DoctorQueryParams {
  department_id?: string;
  specialty?: string;
  search?: string;
  min_experience?: number;
  max_fee?: number;
  available_only?: boolean;
  day?: string;
  sort_by?: 'name_asc' | 'experience_asc' | 'experience_desc' | 'fee_asc' | 'fee_desc';
}

export interface DoctorUpsertPayload {
  name: string;
  department_id: string;
  specialty: string;
  qualification: string;
  experience_years: number;
  consultation_fee: number;
  profile_image: string;
  bio: string;
  languages: string[];
  consultation_room: string;
  is_available: boolean;
  available_days: string[];
  available_slots: string[];
}

export const api = {
  getDepartments: (): Promise<ApiDepartment[]> =>
    fetch(`${API_BASE}/api/departments`).then((r) => handleResponse<ApiDepartment[]>(r)),

  getDoctors: (params?: string | DoctorQueryParams): Promise<ApiDoctor[]> => {
    const qs = new URLSearchParams();
    if (typeof params === 'string') {
      if (params && params !== 'all') qs.set('department_id', params);
    } else if (params) {
      if (params.department_id && params.department_id !== 'all') {
        qs.set('department_id', params.department_id);
      }
      if (params.specialty && params.specialty !== 'all') {
        qs.set('specialty', params.specialty);
      }
      if (params.search && params.search.trim()) {
        qs.set('search', params.search.trim());
      }
      if (params.min_experience !== undefined && params.min_experience > 0) {
        qs.set('min_experience', String(params.min_experience));
      }
      if (params.max_fee !== undefined && params.max_fee > 0) {
        qs.set('max_fee', String(params.max_fee));
      }
      if (params.available_only) {
        qs.set('available_only', 'true');
      }
      if (params.day && params.day !== 'all') {
        qs.set('day', params.day);
      }
      if (params.sort_by) {
        qs.set('sort_by', params.sort_by);
      }
    }
    const queryStr = qs.toString();
    const url = `${API_BASE}/api/doctors${queryStr ? `?${queryStr}` : ''}`;
    return fetch(url).then((r) => handleResponse<ApiDoctor[]>(r));
  },

  getDoctor: (doctorId: string): Promise<ApiDoctor> =>
    fetch(`${API_BASE}/api/doctors/${encodeURIComponent(doctorId)}`).then((r) =>
      handleResponse<ApiDoctor>(r)
    ),

  getDoctorAvailability: (doctorId: string, date: string): Promise<any> =>
    fetch(
      `${API_BASE}/api/doctors/${encodeURIComponent(doctorId)}/availability?date=${encodeURIComponent(date)}`
    ).then((r) => handleResponse<any>(r)),

  getAvailableSlots: (doctorId: string, appointmentDate: string): Promise<AvailableSlotsResponse> =>
    fetch(
      `${API_BASE}/api/appointments/available-slots?doctor_id=${encodeURIComponent(
        doctorId
      )}&appointment_date=${encodeURIComponent(appointmentDate)}`
    ).then((r) => handleResponse<AvailableSlotsResponse>(r)),

  createAppointment: (payload: AppointmentCreatePayload): Promise<ApiAppointment> =>
    fetch(`${API_BASE}/api/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then((r) => handleResponse<ApiAppointment>(r)),

  getAppointment: (id: string): Promise<ApiAppointment> =>
    fetch(`${API_BASE}/api/appointments/${encodeURIComponent(id.trim())}`).then((r) =>
      handleResponse<ApiAppointment>(r)
    ),

  cancelAppointment: (id: string, verification: string): Promise<ApiAppointment> =>
    fetch(`${API_BASE}/api/appointments/${encodeURIComponent(id.trim())}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verification }),
    }).then((r) => handleResponse<ApiAppointment>(r)),

  sendChatMessage: (
    sessionId: string,
    message: string,
    patientToken?: string | null
  ): Promise<ChatResponse> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (patientToken) {
      headers['Authorization'] = `Bearer ${patientToken}`;
    }
    return fetch(`${API_BASE}/api/chat`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ session_id: sessionId, message }),
    }).then((r) => handleResponse<ChatResponse>(r));
  },

  adminLogin: (username: string, password: string): Promise<{ access_token: string; username: string }> =>
    fetch(`${API_BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }).then((r) => handleResponse(r)),

  adminLogout: (token: string): Promise<any> =>
    fetch(`${API_BASE}/api/admin/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),

  getAdminStats: (token: string): Promise<any> =>
    fetch(`${API_BASE}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),

  getAdminAppointments: (token: string, params: Record<string, string> = {}): Promise<ApiAppointment[]> => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== 'all')
    ).toString();
    return fetch(`${API_BASE}/api/admin/appointments${qs ? `?${qs}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse<ApiAppointment[]>(r));
  },

  updateAppointmentStatus: (token: string, id: string, status: string): Promise<any> =>
    fetch(`${API_BASE}/api/admin/appointments/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    }).then((r) => handleResponse(r)),

  exportAppointmentsCsv: async (token: string) => {
    const res = await fetch(`${API_BASE}/api/admin/appointments/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'citycare_appointments.csv';
    a.click();
    URL.revokeObjectURL(url);
  },

  toggleDoctor: (token: string, id: string): Promise<any> =>
    fetch(`${API_BASE}/api/admin/doctors/${id}/toggle`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),

  createDoctor: (token: string, payload: DoctorUpsertPayload): Promise<{ id: string; name: string }> =>
    fetch(`${API_BASE}/api/admin/doctors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }).then((r) => handleResponse(r)),

  updateDoctor: (
    token: string,
    id: string,
    payload: DoctorUpsertPayload
  ): Promise<{ id: string; name: string }> =>
    fetch(`${API_BASE}/api/admin/doctors/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }).then((r) => handleResponse(r)),

  deleteDoctor: (token: string, id: string): Promise<{ id: string; action: string }> =>
    fetch(`${API_BASE}/api/admin/doctors/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),

  toggleDepartment: (token: string, id: string): Promise<any> =>
    fetch(`${API_BASE}/api/admin/departments/${id}/toggle`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),

  getDoctorBlocks: (token: string, doctorId: string): Promise<any[]> =>
    fetch(`${API_BASE}/api/admin/doctors/${doctorId}/blocks`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),

  blockDoctorSlot: (
    token: string,
    doctorId: string,
    payload: { blocked_date: string; blocked_time?: string | null; reason: string }
  ): Promise<any> =>
    fetch(`${API_BASE}/api/admin/doctors/${doctorId}/block`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }).then((r) => handleResponse(r)),

  unblockSlot: (token: string, blockId: number): Promise<any> =>
    fetch(`${API_BASE}/api/admin/blocks/${blockId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),

  getAuditLogs: (token: string): Promise<any[]> =>
    fetch(`${API_BASE}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => handleResponse(r)),
};

// ================= PATIENT PORTAL TYPES & API =================

export interface PatientProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  gender: string;
  email_verified: boolean;
  email_reminders_enabled: boolean;
  in_app_notifications_enabled: boolean;
  marketing_updates_enabled: boolean;
  created_at: string;
}

export interface PatientAuthResponse {
  access_token: string;
  patient: PatientProfile;
  dev_verification_token?: string | null;
}

export interface PatientRegisterResponse {
  patient_id: string;
  full_name: string;
  email: string;
  email_verified: boolean;
  email_sent: boolean;
  resend_cooldown_seconds: number;
  message: string;
  error?: string | null;
}

export interface VerificationStatusResponse {
  exists: boolean;
  email_verified: boolean;
  cooldown_seconds: number;
  email_configured: boolean;
}

export interface PatientRegisterPayload {
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  gender?: string;
  password: string;
  confirm_password: string;
}

export interface PatientProfileUpdatePayload {
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  gender: string;
  current_password?: string;
}

export interface PatientAppointment {
  id: string;
  patient_id: string | null;
  patient_name: string;
  phone: string;
  email: string;
  doctor_id: string;
  doctor_name: string;
  doctor_image: string;
  doctor_specialty: string;
  consultation_room: string;
  consultation_fee: number;
  department_id: string;
  department_name: string;
  appointment_date: string;
  appointment_time: string;
  booking_source: string;
  status: string;
  can_cancel: boolean;
  can_reschedule: boolean;
  created_at: string;
}

export interface PatientNotification {
  id: number;
  appointment_id: string | null;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface PatientDashboardData {
  patient: PatientProfile;
  stats: {
    upcoming: number;
    total: number;
    completed: number;
    cancelled: number;
  };
  upcoming_appointments: PatientAppointment[];
  recent_activity: PatientAppointment[];
  unread_notifications_count: number;
  recent_notifications: PatientNotification[];
}

function patientHeaders(token: string | null, hasJson = false): HeadersInit {
  const headers: Record<string, string> = {};
  if (hasJson) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export const patientApi = {
  register: (payload: PatientRegisterPayload): Promise<PatientRegisterResponse> =>
    fetch(`${API_BASE}/api/patient/register`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then((r) => handleResponse<PatientRegisterResponse>(r)),

  sendEmailOtp: (
    email: string
  ): Promise<{
    email_sent: boolean;
    already_verified: boolean;
    resend_cooldown_seconds: number;
    expires_in_minutes?: number;
    message: string;
  }> =>
    fetch(`${API_BASE}/api/patient/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }).then((r) => handleResponse(r)),

  verifyEmailOtp: (email: string, otp: string): Promise<PatientAuthResponse> =>
    fetch(`${API_BASE}/api/patient/verify-email-otp`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp }),
    }).then((r) => handleResponse<PatientAuthResponse>(r)),

  getVerificationStatus: (email: string): Promise<VerificationStatusResponse> =>
    fetch(`${API_BASE}/api/patient/verification-status?email=${encodeURIComponent(email)}`).then(
      (r) => handleResponse<VerificationStatusResponse>(r)
    ),

  changeVerificationEmail: (
    currentEmail: string,
    newEmail: string,
    password: string
  ): Promise<PatientRegisterResponse> =>
    fetch(`${API_BASE}/api/patient/change-verification-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        current_email: currentEmail,
        new_email: newEmail,
        password,
      }),
    }).then((r) => handleResponse<PatientRegisterResponse>(r)),

  login: (identifier: string, password: string): Promise<PatientAuthResponse> =>
    fetch(`${API_BASE}/api/patient/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    }).then((r) => handleResponse<PatientAuthResponse>(r)),

  logout: (token: string | null): Promise<{ logged_out: boolean }> =>
    fetch(`${API_BASE}/api/patient/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse<{ logged_out: boolean }>(r)),

  forgotPassword: (
    email: string
  ): Promise<{ message: string; dev_reset_token?: string }> =>
    fetch(`${API_BASE}/api/patient/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    }).then((r) => handleResponse(r)),

  resetPassword: (
    token: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<{ reset: boolean; message: string }> =>
    fetch(`${API_BASE}/api/patient/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        new_password: newPassword,
        confirm_password: confirmPassword,
      }),
    }).then((r) => handleResponse(r)),

  verifyEmail: (token: string): Promise<{ verified: boolean }> =>
    fetch(`${API_BASE}/api/patient/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }).then((r) => handleResponse(r)),

  getMe: (token: string | null): Promise<PatientProfile> =>
    fetch(`${API_BASE}/api/patient/me`, {
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse<PatientProfile>(r)),

  updateMe: (
    token: string | null,
    payload: PatientProfileUpdatePayload
  ): Promise<PatientProfile> =>
    fetch(`${API_BASE}/api/patient/me`, {
      method: 'PUT',
      credentials: 'include',
      headers: patientHeaders(token, true),
      body: JSON.stringify(payload),
    }).then((r) => handleResponse<PatientProfile>(r)),

  changePassword: (
    token: string | null,
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<{ changed: boolean }> =>
    fetch(`${API_BASE}/api/patient/me/change-password`, {
      method: 'POST',
      credentials: 'include',
      headers: patientHeaders(token, true),
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      }),
    }).then((r) => handleResponse(r)),

  updateNotificationPrefs: (
    token: string | null,
    prefs: {
      email_reminders_enabled: boolean;
      in_app_notifications_enabled: boolean;
      marketing_updates_enabled: boolean;
    }
  ): Promise<PatientProfile> =>
    fetch(`${API_BASE}/api/patient/me/notifications`, {
      method: 'PUT',
      credentials: 'include',
      headers: patientHeaders(token, true),
      body: JSON.stringify(prefs),
    }).then((r) => handleResponse<PatientProfile>(r)),

  getDashboard: (token: string | null): Promise<PatientDashboardData> =>
    fetch(`${API_BASE}/api/patient/dashboard`, {
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse<PatientDashboardData>(r)),

  getAppointments: (
    token: string | null,
    params?: {
      bucket?: 'all' | 'upcoming' | 'past' | 'cancelled';
      search?: string;
      status?: string;
      department_id?: string;
    }
  ): Promise<PatientAppointment[]> => {
    const qs = new URLSearchParams();
    if (params?.bucket) qs.set('bucket', params.bucket);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.department_id && params.department_id !== 'all') {
      qs.set('department_id', params.department_id);
    }
    const queryStr = qs.toString();
    return fetch(`${API_BASE}/api/patient/appointments${queryStr ? `?${queryStr}` : ''}`, {
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse<PatientAppointment[]>(r));
  },

  bookAppointment: (
    token: string | null,
    payload: {
      doctor_id: string;
      department_id: string;
      appointment_date: string;
      appointment_time: string;
      consent_given: boolean;
    }
  ): Promise<PatientAppointment> =>
    fetch(`${API_BASE}/api/patient/appointments`, {
      method: 'POST',
      credentials: 'include',
      headers: patientHeaders(token, true),
      body: JSON.stringify(payload),
    }).then((r) => handleResponse<PatientAppointment>(r)),

  cancelAppointment: (token: string | null, appointmentId: string): Promise<PatientAppointment> =>
    fetch(`${API_BASE}/api/patient/appointments/${encodeURIComponent(appointmentId)}/cancel`, {
      method: 'POST',
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse<PatientAppointment>(r)),

  rescheduleAppointment: (
    token: string | null,
    appointmentId: string,
    appointmentDate: string,
    appointmentTime: string
  ): Promise<PatientAppointment> =>
    fetch(`${API_BASE}/api/patient/appointments/${encodeURIComponent(appointmentId)}/reschedule`, {
      method: 'POST',
      credentials: 'include',
      headers: patientHeaders(token, true),
      body: JSON.stringify({
        appointment_date: appointmentDate,
        appointment_time: appointmentTime,
      }),
    }).then((r) => handleResponse<PatientAppointment>(r)),

  getNotifications: (
    token: string | null,
    unreadOnly = false
  ): Promise<{ unread_count: number; items: PatientNotification[] }> =>
    fetch(`${API_BASE}/api/patient/notifications${unreadOnly ? '?unread_only=true' : ''}`, {
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse(r)),

  markNotificationRead: (
    token: string | null,
    notificationId: number
  ): Promise<PatientNotification> =>
    fetch(`${API_BASE}/api/patient/notifications/${notificationId}/read`, {
      method: 'POST',
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse<PatientNotification>(r)),

  markAllNotificationsRead: (token: string | null): Promise<{ marked_read: number }> =>
    fetch(`${API_BASE}/api/patient/notifications/read-all`, {
      method: 'POST',
      credentials: 'include',
      headers: patientHeaders(token),
    }).then((r) => handleResponse(r)),
};
