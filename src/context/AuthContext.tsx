'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { UserProfile } from '@/types';
import { dataService, EMPTY_USER } from '@/lib/dataService';
import { INITIAL_USER } from '@/lib/dummyData';
import { SupabaseService } from '@/lib/supabaseService';

interface AuthContextType {
  user: UserProfile;
  isLoggedIn: boolean;
  isAuthLoading: boolean;
  isLocked: boolean;
  pinInput: string;
  pinError: string | null;
  biometricLoading: boolean;
  pinAttempts: number;
  pinLockoutRemaining: number;
  handleKeypadPress: (char: string) => void;
  handleKeypadBackspace: () => void;
  handleKeypadClear: () => void;
  loginWithEmail: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  register: (name: string, email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  loginWithPin: (pinToTest?: string) => Promise<boolean>;
  loginWithBiometrics: () => Promise<boolean>;
  unlockWithPin: (pinToTest?: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  setAccountPin: (newPin: string, oldPin?: string) => Promise<{ success: boolean; error?: string }>;
  lockApp: () => void;
  setPinLockEnabled: (enabled: boolean) => void;
  updateUser: (updated: Partial<UserProfile>) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    arr[i] = raw.charCodeAt(i);
  }
  return arr.buffer;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile>(EMPTY_USER);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [biometricLoading, setBiometricLoading] = useState<boolean>(false);
  const [pinAttempts, setPinAttempts] = useState<number>(0);
  const [pinLockoutUntil, setPinLockoutUntil] = useState<number | null>(null);
  const [pinLockoutRemaining, setPinLockoutRemaining] = useState<number>(0);
  const isVerifyingPinRef = useRef(false);

  // Keypad Lockout Countdown Timer
  useEffect(() => {
    if (!pinLockoutUntil) return;
    const interval = setInterval(() => {
      const diff = Math.ceil((pinLockoutUntil - Date.now()) / 1000);
      if (diff <= 0) {
        setPinLockoutUntil(null);
        setPinLockoutRemaining(0);
        setPinAttempts(0);
        setPinError(null);
        clearInterval(interval);
      } else {
        setPinLockoutRemaining(diff);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [pinLockoutUntil]);

  // Helper to determine if app should be locked on startup
  const checkAndLockUser = (targetUser: UserProfile) => {
    const isDemo = targetUser.email === 'smith@example.com';
    const hasPin = isDemo || Boolean(targetUser.pinCreated);
    const isPinActive = targetUser.pinEnabled === true && hasPin;
    if (isPinActive) {
      setIsLocked(true);
      dataService.setAppLocked(true);
    } else {
      setIsLocked(false);
      dataService.setAppLocked(false);
    }
  };

  useEffect(() => {
    let active = true;
    SupabaseService.getSession()
      .then((session) => {
        if (!active) return;
        if (session.authenticated && session.user) {
          setIsLoggedIn(true);
          dataService.setAuthState(true);
          setUser(session.user);
          dataService.saveUser(session.user);
          checkAndLockUser(session.user);
        } else if (dataService.getAuthState() && dataService.isDemoUser()) {
          const demoUser = { ...INITIAL_USER, mPinHash: '' };
          setUser(demoUser);
          setIsLoggedIn(true);
          checkAndLockUser(demoUser);
        } else {
          setIsLoggedIn(false);
          setIsLocked(false);
          dataService.setAuthState(false);
          setUser(EMPTY_USER);
        }
      })
      .finally(() => {
        if (active) setIsAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleKeypadPress = (char: string) => {
    if (pinLockoutUntil && Date.now() < pinLockoutUntil) return;
    if (isVerifyingPinRef.current) return;
    if (pinInput.length < 4) {
      const nextPin = pinInput + char;
      setPinInput(nextPin);
      setPinError(null);

      // Auto verify when 4 digits reached
      if (nextPin.length === 4) {
        setTimeout(() => {
          verifyPin(nextPin);
        }, 120);
      }
    }
  };

  const handleKeypadBackspace = () => {
    if (pinLockoutUntil && Date.now() < pinLockoutUntil) return;
    if (isVerifyingPinRef.current) return;
    setPinInput((prev) => prev.slice(0, -1));
    setPinError(null);
  };

  const handleKeypadClear = () => {
    if (pinLockoutUntil && Date.now() < pinLockoutUntil) return;
    if (isVerifyingPinRef.current) return;
    setPinInput('');
    setPinError(null);
  };

  const verifyPin = async (pinToTest: string): Promise<boolean> => {
    if (pinLockoutUntil && Date.now() < pinLockoutUntil) {
      const diff = Math.ceil((pinLockoutUntil - Date.now()) / 1000);
      setPinError(`Keypad terkunci. Coba lagi dalam ${diff} detik.`);
      return false;
    }

    if (isVerifyingPinRef.current) return false;
    isVerifyingPinRef.current = true;

    try {
      const isDemo = user.email === 'smith@example.com';
      const isValid = isDemo
        ? pinToTest === '1234'
        : await SupabaseService.verifyPin(pinToTest);

      if (isValid) {
        setIsLocked(false);
        setIsLoggedIn(true);
        dataService.setAuthState(true);
        setPinInput('');
        setPinError(null);
        setPinAttempts(0);
        setPinLockoutUntil(null);
        setPinLockoutRemaining(0);
        dataService.setAppLocked(false);
        return true;
      } else {
        const nextAttempts = pinAttempts + 1;
        setPinAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          const lockUntil = Date.now() + 30000;
          setPinLockoutUntil(lockUntil);
          setPinLockoutRemaining(30);
          setPinError('Terlalu banyak percobaan gagal. Keypad terkunci 30 detik.');
        } else {
          setPinError(`mPIN salah (${nextAttempts}/5).`);
        }
        setTimeout(() => {
          setPinInput('');
        }, 500);
        return false;
      }
    } finally {
      isVerifyingPinRef.current = false;
    }
  };

  const loginWithPin = async (pinToTest?: string): Promise<boolean> => {
    const target = pinToTest || pinInput;
    return verifyPin(target);
  };

  const unlockWithPin = async (pinToTest?: string): Promise<boolean> => {
    return loginWithPin(pinToTest);
  };

  const loginWithBiometrics = async (): Promise<boolean> => {
    setBiometricLoading(true);
    setPinError(null);
    try {
      if (
        typeof window === 'undefined' ||
        !window.PublicKeyCredential ||
        typeof navigator === 'undefined' ||
        !navigator.credentials
      ) {
        setPinError('Biometrik tidak didukung di browser ini. Silakan masukkan 4-digit mPIN.');
        return false;
      }

      const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      const storedCredId = user.email
        ? localStorage.getItem(`mypocket_webauthn_${user.email.replace(/[^a-zA-Z0-9_]/g, '_')}`)
        : null;

      if (!available || !storedCredId) {
        setPinError('Kredensial biometrik belum terdaftar di perangkat ini. Gunakan mPIN 4-digit.');
        return false;
      }

      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          timeout: 60000,
          userVerification: 'required',
          rpId: window.location.hostname || undefined,
          allowCredentials: [
            {
              id: base64UrlToBuffer(storedCredId),
              type: 'public-key',
            },
          ],
        },
      });

      if (!assertion) {
        setPinError('Verifikasi biometrik gagal. Silakan masukkan mPIN.');
        return false;
      }

      setIsLocked(false);
      setIsLoggedIn(true);
      dataService.setAuthState(true);
      dataService.setAppLocked(false);
      setPinInput('');
      return true;
    } catch (webAuthnErr: any) {
      if (webAuthnErr?.name === 'NotAllowedError') {
        setPinError('Verifikasi sidik jari dibatalkan.');
      } else {
        setPinError('Verifikasi biometrik gagal. Silakan masukkan 4-digit mPIN.');
      }
      return false;
    } finally {
      setBiometricLoading(false);
    }
  };

  const unlockWithBiometrics = async (): Promise<boolean> => {
    return loginWithBiometrics();
  };

  const loginWithEmail = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !pass) return { success: false, error: 'Email dan kata sandi wajib diisi.' };

    const res = await SupabaseService.login(cleanEmail, pass);
    if (res.success && res.user) {
      const nextUser = { ...res.user, mPinHash: '' };
      setUser(nextUser);
      dataService.saveUser(nextUser);
      setIsLoggedIn(true);
      setIsLocked(false);
      dataService.setAuthState(true);
      dataService.setAppLocked(false);
      return { success: true };
    }

    return { success: false, error: res.error || 'Email atau kata sandi salah. Silakan periksa kembali.' };
  };

  const register = async (name: string, email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName || !cleanEmail || !pass) {
      return { success: false, error: 'Mohon lengkapi semua kolom pendaftaran.' };
    }

    const res = await SupabaseService.register(cleanName, cleanEmail, pass);
    if (res.requiresConfirmation) {
      return {
        success: false,
        error: 'Pendaftaran berhasil! Silakan verifikasi email Anda terlebih dahulu sebelum masuk.',
      };
    }

    if (res.success && res.user) {
      const nextUser = { ...res.user, mPinHash: '' };
      setUser(nextUser);
      dataService.saveUser(nextUser);
      setIsLoggedIn(true);
      setIsLocked(false);
      dataService.setAuthState(true);
      dataService.setAppLocked(false);
      return { success: true };
    }

    return { success: false, error: res.error || 'Pendaftaran gagal. Silakan coba lagi.' };
  };

  const setAccountPin = async (
    newPin: string,
    oldPin?: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (user.email === 'smith@example.com') {
      return {
        success: false,
        error: 'mPIN akun demo bersifat tetap (1234). Silakan daftar akun pribadi untuk mengatur mPIN.',
      };
    }

    const res = await SupabaseService.setPin(newPin, oldPin);
    if (res.success && res.user) {
      setUser(res.user);
      dataService.saveUser(res.user);
      return { success: true };
    }
    return { success: false, error: res.error || 'Gagal memperbarui mPIN.' };
  };

  const lockApp = () => {
    setIsLocked(true);
    setPinInput('');
    setPinError(null);
    dataService.setAppLocked(true);
  };

  const setPinLockEnabled = (enabled: boolean) => {
    updateUser({ pinEnabled: enabled });
  };

  const updateUser = (updated: Partial<UserProfile>) => {
    const shouldSyncProfileToServer =
      user.email !== 'smith@example.com' &&
      (updated.name !== undefined ||
        updated.avatarUrl !== undefined ||
        updated.biometricEnabled !== undefined ||
        updated.pinEnabled !== undefined);

    setUser((prev) => {
      const next = { ...prev, ...updated, mPinHash: '' };
      dataService.saveUser(next);
      return next;
    });

    if (shouldSyncProfileToServer) {
      SupabaseService.updateProfile({
        name: updated.name,
        avatarUrl: updated.avatarUrl,
        biometricEnabled: updated.biometricEnabled,
        pinEnabled: updated.pinEnabled,
      }).catch(console.error);
    }
  };

  const logout = async () => {
    const currentEmail = user.email;
    await SupabaseService.logout();
    dataService.clearSensitiveSessionData(currentEmail);
    setIsLoggedIn(false);
    setIsLocked(false);
    setPinInput('');
    setPinError(null);
    setPinAttempts(0);
    setPinLockoutUntil(null);
    setPinLockoutRemaining(0);
    setUser(EMPTY_USER);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoggedIn,
        isAuthLoading,
        isLocked,
        pinInput,
        pinError,
        biometricLoading,
        pinAttempts,
        pinLockoutRemaining,
        handleKeypadPress,
        handleKeypadBackspace,
        handleKeypadClear,
        loginWithEmail,
        register,
        loginWithPin,
        loginWithBiometrics,
        unlockWithPin,
        unlockWithBiometrics,
        setAccountPin,
        lockApp,
        setPinLockEnabled,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within a FinanceProvider');
  }
  return context;
}
