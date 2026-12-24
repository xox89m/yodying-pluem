/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { clearCachedToken, googleSignIn, initAuth, logout } from './services/auth';
import { SignedOutLanding } from './components/SignedOutLanding';
import { AuthenticatedWorkspace, WorkspaceSource } from './components/AuthenticatedWorkspace';
import { SpreadsheetData } from './types/analytics';

const PUBLIC_SHEET_STORAGE_KEY = 'geo_blitz_public_sheet_url';
const PUBLIC_TABS_STORAGE_KEY = 'geo_blitz_public_sheet_tabs';

function getInitialPublicSource(): { sheetUrlOrId: string; customTabs: string[] } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const sheetParam = params.get('sheet');
    if (sheetParam && sheetParam.trim()) {
      const tabsParam = params.get('tabs') ?? '';
      return {
        sheetUrlOrId: sheetParam.trim(),
        customTabs: tabsParam
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };
    }

    const savedSheet = window.localStorage.getItem(PUBLIC_SHEET_STORAGE_KEY);
    if (savedSheet && savedSheet.trim()) {
      const savedTabs = window.localStorage.getItem(PUBLIC_TABS_STORAGE_KEY) ?? '';
      return {
        sheetUrlOrId: savedSheet.trim(),
        customTabs: savedTabs
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };
    }
  } catch {
    // Ignore URL/storage access issues
  }
  return null;
}

export default function App() {
  const [initialPublic] = useState(() => getInitialPublicSource());

  const [isCheckingAuth, setIsCheckingAuth] = useState(!initialPublic);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [publicSource, setPublicSource] = useState<{
    sheetUrlOrId: string;
    customTabs: string[];
  } | null>(initialPublic);
  const [localCsvData, setLocalCsvData] = useState<SpreadsheetData | null>(null);

  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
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
        setPublicSource(null);
        setLocalCsvData(null);
      }
    } catch (err) {
      console.error('Login failed:', err);
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-blocked') {
        setAuthNotice(
          'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาตป๊อปอัป หรือวางลิงก์ Google Sheets ด้านบนเพื่อใช้งานได้ทันทีโดยไม่ต้องล็อกอิน'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice(
          'หน้าต่างเข้าสู่ระบบถูกปิดก่อนเสร็จสิ้น คุณสามารถวางลิงก์ Google Sheets ด้านบนเพื่อใช้งานได้ทันทีโดยไม่ต้องล็อกอิน'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          'โดเมนนี้ยังไม่ได้เพิ่มใน Firebase Authorized Domains — แนะนำให้วางลิงก์ Google Sheets ด้านบนเพื่อใช้งานแบบไม่ต้องล็อกอินได้เลยครับ'
        );
      } else {
        const msg = err instanceof Error ? err.message : '';
        setAuthNotice(
          `ไม่สามารถเชื่อมต่อบัญชี Google ได้${msg ? ` (${msg})` : ''} — แนะนำให้วางลิงก์ Google Sheets ด้านบนเพื่อใช้งานทันทีโดยไม่ต้องล็อกอิน`
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleConnectPublicSheet = (sheetUrlOrId: string, customTabs: string[]) => {
    setAuthNotice(null);
    setLocalCsvData(null);
    setPublicSource({ sheetUrlOrId, customTabs });
    try {
      window.localStorage.setItem(PUBLIC_SHEET_STORAGE_KEY, sheetUrlOrId);
      window.localStorage.setItem(PUBLIC_TABS_STORAGE_KEY, customTabs.join(','));
    } catch {
      // Ignore storage errors
    }
  };

  const handleImportLocalCsv = (data: SpreadsheetData) => {
    setAuthNotice(null);
    setPublicSource(null);
    setLocalCsvData(data);
  };

  const handleExitWorkspace = async () => {
    if (user || token) {
      await logout();
      setUser(null);
      setToken(null);
    }
    setPublicSource(null);
    setLocalCsvData(null);
    setAuthNotice(null);
    try {
      window.localStorage.removeItem(PUBLIC_SHEET_STORAGE_KEY);
      window.localStorage.removeItem(PUBLIC_TABS_STORAGE_KEY);
      const url = new URL(window.location.href);
      if (url.searchParams.has('sheet') || url.searchParams.has('tabs')) {
        url.searchParams.delete('sheet');
        url.searchParams.delete('tabs');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore
    }
  };

  const handleAuthExpired = (message: string) => {
    clearCachedToken();
    setToken(null);
    setAuthNotice(message);
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
        <span className="text-sm font-medium">กำลังเตรียมแดชบอร์ด...</span>
      </div>
    );
  }

  let activeSource: WorkspaceSource | null = null;
  if (localCsvData) {
    activeSource = { type: 'local', data: localCsvData };
  } else if (publicSource) {
    activeSource = {
      type: 'public',
      sheetUrlOrId: publicSource.sheetUrlOrId,
      customTabs: publicSource.customTabs,
    };
  } else if (user && token) {
    activeSource = { type: 'oauth', user, token };
  }

  if (!activeSource) {
    return (
      <SignedOutLanding
        onConnectPublicSheet={handleConnectPublicSheet}
        onImportLocalCsv={handleImportLocalCsv}
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  return (
    <AuthenticatedWorkspace
      source={activeSource}
      onExit={handleExitWorkspace}
      onAuthExpired={handleAuthExpired}
      onChangePublicSheet={handleConnectPublicSheet}
    />
  );
}
