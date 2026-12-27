import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  patientApi,
  type PatientAuthResponse,
  type PatientProfile,
  type PatientRegisterPayload,
  type PatientRegisterResponse,
} from '../services/api';

const TOKEN_STORAGE_KEY = 'citycare_patient_token';

interface PatientAuthContextValue {
  token: string | null;
  patient: PatientProfile | null;
  loading: boolean;
  unreadCount: number;
  setUnreadCount: (count: number) => void;
  login: (identifier: string, password: string) => Promise<PatientAuthResponse>;
  register: (payload: PatientRegisterPayload) => Promise<PatientRegisterResponse>;
  completeAuthSession: (res: PatientAuthResponse) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  setPatient: (p: PatientProfile | null) => void;
}

const PatientAuthContext = createContext<PatientAuthContextValue | null>(null);

// Global authentication context for the Patient Portal (/portal/*).
// Manages the patient's JWT in sessionStorage, profile hydration, unread notification badge,
// login/register/OTP session completion, and server-side logout revocation.
export function PatientAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  // Saves or clears the patient's JWT token in sessionStorage and React state.
  const persistToken = (next: string | null) => {
    setToken(next);
    try {
      if (next) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, next);
      } else {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  // Fetches the unread notification count for the Patient Portal sidebar badge.
  const refreshUnreadCount = useCallback(async () => {
    const activeToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!activeToken) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await patientApi.getNotifications(activeToken, true);
      setUnreadCount(res.unread_count);
    } catch {
      // keep existing count on transient failure
    }
  }, []);

  // Validates the stored token against /api/patient/me on mount and hydrates patient state.
  const refreshProfile = useCallback(async () => {
    const activeToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!activeToken) {
      setPatient(null);
      setUnreadCount(0);
      setLoading(false);
      return;
    }
    try {
      const me = await patientApi.getMe(activeToken);
      setPatient(me);
      const notifs = await patientApi.getNotifications(activeToken, true).catch(() => null);
      if (notifs) setUnreadCount(notifs.unread_count);
    } catch {
      persistToken(null);
      setPatient(null);
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const completeAuthSession = useCallback((res: PatientAuthResponse) => {
    persistToken(res.access_token);
    setPatient(res.patient);
    patientApi
      .getNotifications(res.access_token, true)
      .then((n) => setUnreadCount(n.unread_count))
      .catch(() => setUnreadCount(0));
  }, []);

  const login = async (identifier: string, password: string) => {
    const res = await patientApi.login(identifier, password);
    completeAuthSession(res);
    return res;
  };

  const register = async (payload: PatientRegisterPayload) => {
    return patientApi.register(payload);
  };

  const logout = async () => {
    const activeToken = token;
    try {
      await patientApi.logout(activeToken);
    } catch {
      // always clear local session even if server already expired it
    } finally {
      persistToken(null);
      setPatient(null);
      setUnreadCount(0);
    }
  };

  return (
    <PatientAuthContext.Provider
      value={{
        token,
        patient,
        loading,
        unreadCount,
        setUnreadCount,
        login,
        register,
        completeAuthSession,
        logout,
        refreshProfile,
        refreshUnreadCount,
        setPatient,
      }}
    >
      {children}
    </PatientAuthContext.Provider>
  );
}

export function usePatientAuth() {
  const ctx = useContext(PatientAuthContext);
  if (!ctx) throw new Error('usePatientAuth must be used inside PatientAuthProvider');
  return ctx;
}
