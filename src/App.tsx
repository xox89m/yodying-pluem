/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { clearCachedToken, googleSignIn, initAuth, logout } from './services/auth';
import { SignedOutLanding } from './components/SignedOutLanding';
import { AuthenticatedWorkspace } from './components/AuthenticatedWorkspace';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      console.error('Login failed:', err);
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-blocked') {
        setAuthNotice(
          'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาตป๊อปอัป (Pop-ups) สำหรับหน้านี้แล้วกดลองใหม่อีกครั้ง'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('หน้าต่างเข้าสู่ระบบถูกปิดก่อนเสร็จสิ้น กรุณากดปุ่ม Sign in with Google เพื่อลองใหม่');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          'โดเมนปัจจุบันยังไม่ได้รับอนุญาตใน Firebase Auth กรุณาเปิดผ่าน URL พรีวิวหลักของ AI Studio'
        );
      } else {
        const msg = err instanceof Error ? err.message : '';
        setAuthNotice(
          `ไม่สามารถเชื่อมต่อบัญชี Google ได้${msg ? ` (${msg})` : ''} กรุณาลองใหม่อีกครั้ง`
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(null);
  };

  const handleAuthExpired = (message: string) => {
    clearCachedToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(message);
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
        <span className="text-sm font-medium">กำลังตรวจสอบสถานะการเชื่อมต่อ...</span>
      </div>
    );
  }

  if (needsAuth || !user || !token) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  return (
    <AuthenticatedWorkspace
      user={user}
      token={token}
      onLogout={handleLogout}
      onAuthExpired={handleAuthExpired}
    />
  );
}
