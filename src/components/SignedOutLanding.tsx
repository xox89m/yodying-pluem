import React, { useRef, useState } from 'react';
import {
  Compass,
  BarChart3,
  Layers,
  UserCheck,
  AlertCircle,
  Loader2,
  Link2,
  Upload,
  FileSpreadsheet,
  Copy,
  Check,
} from 'lucide-react';
import {
  extractSpreadsheetId,
  parseCsvToRows,
  TARGET_SPREADSHEET_NAME,
} from '../services/googleSheets';
import {
  copyTextToClipboard,
  getPinnedCopySheetUrl,
  savePinnedCopySheetUrl,
} from '../config/sheetLink';
import { SpreadsheetData } from '../types/analytics';

interface SignedOutLandingProps {
  onConnectPublicSheet: (sheetUrlOrId: string, customTabs: string[]) => void;
  onImportLocalCsv: (data: SpreadsheetData) => void;
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onConnectPublicSheet,
  onImportLocalCsv,
  onSignIn,
  isSigningIn,
  notice,
}) => {
  const [pinnedUrl, setPinnedUrl] = useState<string>(() => getPinnedCopySheetUrl());
  const [isEditingPinned, setIsEditingPinned] = useState<boolean>(false);
  const [pinnedDraft, setPinnedDraft] = useState<string>(pinnedUrl);
  const [copiedPinned, setCopiedPinned] = useState<boolean>(false);

  const [sheetUrl, setSheetUrl] = useState('');
  const [customTabsInput, setCustomTabsInput] = useState('');
  const [showAdvancedTabs, setShowAdvancedTabs] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isLoadingAttached, setIsLoadingAttached] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCopyPinnedUrl = async () => {
    if (!pinnedUrl) return;
    const ok = await copyTextToClipboard(pinnedUrl);
    if (ok) {
      setCopiedPinned(true);
      window.setTimeout(() => setCopiedPinned(false), 2500);
    }
  };

  const handleSavePinnedUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pinnedDraft.trim();
    savePinnedCopySheetUrl(trimmed);
    setPinnedUrl(trimmed);
    setIsEditingPinned(false);
  };

  const handleLoadAttachedDataset = async () => {
    setIsLoadingAttached(true);
    setUrlError(null);
    try {
      const res = await fetch(
        './assets/aistudio/Geo_Blitz_-_______Pre-Test___Post-Test___.1-__a763c5b2.3_'
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const rows = parseCsvToRows(text);
      if (rows.length === 0) throw new Error('ไม่พบข้อมูลในไฟล์');
      onImportLocalCsv({
        spreadsheetId: 'local:geo-blitz-attached',
        title: TARGET_SPREADSHEET_NAME,
        tabs: [{ sheetId: 0, title: 'ผลสอบ Geo Blitz', rows }],
        fetchedAt: new Date().toISOString(),
      });
    } catch {
      setUrlError('ไม่สามารถโหลดไฟล์ที่แนบได้ กรุณาวางลิงก์ Google Sheets ด้านบนหรืออัปโหลดไฟล์ CSV');
    } finally {
      setIsLoadingAttached(false);
    }
  };

  const handlePublicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sheetUrl.trim();
    const isPubCsv = /\/pub\?/.test(trimmed) && trimmed.includes('output=csv');
    const id = extractSpreadsheetId(trimmed);

    if (!isPubCsv && !id) {
      setUrlError(
        'กรุณาวางลิงก์ Google Sheets ให้ถูกต้อง เช่น https://docs.google.com/spreadsheets/d/...'
      );
      return;
    }

    setUrlError(null);
    const tabs = customTabsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    onConnectPublicSheet(trimmed, tabs);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const rows = parseCsvToRows(content);
      if (rows.length === 0) {
        setUrlError('ไม่พบข้อมูลในไฟล์ CSV ที่เลือก');
        return;
      }
      setUrlError(null);
      onImportLocalCsv({
        spreadsheetId: `local:${file.name}`,
        title: file.name.replace(/\.csv$/i, ''),
        tabs: [{ sheetId: 0, title: 'ข้อมูลจาก CSV', rows }],
        fetchedAt: new Date().toISOString(),
      });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <Compass className="w-5 h-5 text-teal-700" strokeWidth={2} />
            <span className="text-base font-bold tracking-tight text-slate-900">
              Geo Blitz Analytics
            </span>
          </div>

          <div className="text-xs text-slate-500 hidden sm:flex items-center gap-2 whitespace-nowrap">
            <span>Google Sheets</span>
            <span aria-hidden="true">·</span>
            <span>อัปเดตเรียลไทม์</span>
            <span aria-hidden="true">·</span>
            <span>ม.1–ม.3</span>
          </div>

          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSigningIn ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบ Google (ไฟล์ส่วนตัว)'}
          </button>
        </div>
      </header>

      {/* Top Copyable Link Strip: แสดงลิงก์เป็นข้อความพร้อมปุ่มก็อปปี้ด้านบนสุด */}
      <div className="w-full bg-teal-50/70 border-b border-teal-200/80">
        <div className="max-w-5xl mx-auto px-6 py-3">
          {!isEditingPinned && pinnedUrl ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-teal-900 mb-1">
                  ลิงก์ Google Sheets ({TARGET_SPREADSHEET_NAME}) — กดก็อปปี้แล้วนำไปวางในช่องด้านล่าง:
                </p>
                <div className="flex items-center gap-2 bg-white border border-teal-200 rounded-lg px-3 py-2">
                  <Link2 className="w-4 h-4 text-teal-700 shrink-0" />
                  <code className="text-xs font-mono text-slate-800 break-all select-all flex-1">
                    {pinnedUrl}
                  </code>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 sm:self-end">
                <button
                  type="button"
                  onClick={handleCopyPinnedUrl}
                  className="h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copiedPinned ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>ก็อปปี้ลิงก์แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>ก็อปปี้ลิงก์</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSavePinnedUrl}
              className="flex flex-col sm:flex-row sm:items-center gap-2.5"
            >
              <span className="text-xs font-semibold text-teal-900 whitespace-nowrap shrink-0">
                แปะลิงก์ชีตไว้ด้านบน (ให้คนอื่นกดก็อป):
              </span>
              <input
                type="text"
                value={pinnedDraft}
                onChange={(e) => setPinnedDraft(e.target.value)}
                placeholder="วางลิงก์ https://docs.google.com/spreadsheets/d/... เพื่อแปะให้กดก็อปปี้ด้านบน"
                className="flex-1 h-9 px-3 text-xs bg-white border border-teal-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  แปะลิงก์ไว้ด้านบน
                </button>
                {pinnedUrl && (
                  <button
                    type="button"
                    onClick={() => setIsEditingPinned(false)}
                    className="h-9 px-3 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-6 py-10 lg:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column: Instant No-Login Public Sheet Connect */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs font-medium text-teal-700 mb-3">
              ระบบวิเคราะห์ผลสอบ Geo Blitz · Pre-Test &amp; Post-Test (ม.1–ม.3)
            </p>
            <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight mb-4"
              style={{ textWrap: 'balance' }}
            >
              เชื่อมต่อ Google Sheets ได้ทันทีโดยไม่ต้องล็อกอิน
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-7">
              กดปุ่ม <strong>ก็อปปี้ลิงก์</strong> ด้านบนแล้วนำมาวางในช่องด้านล่าง หรือวางลิงก์ไฟล์{' '}
              <span className="font-medium text-slate-900">“{TARGET_SPREADSHEET_NAME}”</span>{' '}
              เพื่อดูกราฟเปรียบเทียบ แยกตามระดับชั้น และรายบุคคลแบบเรียลไทม์ทันที
            </p>

            {/* Direct Link Form (No Login Required) */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <form onSubmit={handlePublicSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="public-sheet-url"
                    className="block text-sm font-semibold text-slate-900 mb-1.5"
                  >
                    วางลิงก์ Google Sheets ที่นี่
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="public-sheet-url"
                        type="text"
                        value={sheetUrl}
                        onChange={(e) => {
                          setSheetUrl(e.target.value);
                          if (urlError) setUrlError(null);
                        }}
                        placeholder="วางลิงก์ที่ก็อปปี้มา (https://docs.google.com/spreadsheets/d/...)"
                        className="w-full h-11 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                      />
                    </div>
                    <button
                      type="submit"
                      className="h-11 px-5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      วิเคราะห์ทันที
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    ตั้งค่าในชีต: กด <strong>แชร์</strong> → <strong>ทุกคนที่มีลิงก์</strong> (ผู้มีสิทธิ์อ่าน)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedTabs((v) => !v)}
                    className="text-teal-700 hover:underline font-medium cursor-pointer"
                  >
                    {showAdvancedTabs ? 'ซ่อนชื่อแท็บ' : 'ระบุชื่อแท็บเอง (ถ้ามีหลายแท็บ)'}
                  </button>
                </div>

                {showAdvancedTabs && (
                  <div className="pt-1">
                    <label
                      htmlFor="custom-tab-names"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      ชื่อแท็บในสเปรดชีต (คั่นด้วยเครื่องหมายจุลภาค ,)
                    </label>
                    <input
                      id="custom-tab-names"
                      type="text"
                      value={customTabsInput}
                      onChange={(e) => setCustomTabsInput(e.target.value)}
                      placeholder="เช่น ม.1, ม.2, ม.3 หรือ Pre-Test, Post-Test (เว้นว่างให้ระบบตรวจจับอัตโนมัติ)"
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                )}

                {urlError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{urlError}</span>
                  </div>
                )}
              </form>

              {/* Divider + Secondary Options */}
              <div className="mt-5 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleLoadAttachedDataset}
                  disabled={isLoadingAttached}
                  className="h-11 px-4 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100/70 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {isLoadingAttached ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4 text-teal-700" />
                  )}
                  <span>เปิดข้อมูล Geo Blitz ที่แนบไว้</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-11 px-4 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>อัปโหลด CSV</span>
                </button>

                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button flex-1"
                >
                  <div className="gsi-material-button-content-wrapper">
                    {isSigningIn ? (
                      <Loader2 className="w-5 h-5 text-teal-700 animate-spin" />
                    ) : (
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </div>
                    )}
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'กำลังเข้าสู่ระบบ...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>

              {notice && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Clean Capability Overview Panel */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-7">
            <div>
              <h2 className="text-base font-semibold text-slate-900 mb-1">
                สิ่งที่คุณจะได้รับหลังเชื่อมต่อข้อมูล
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                ซิงค์คะแนนจริงจาก Google Sheets แบบเรียลไทม์โดยไม่แก้ไขต้นฉบับ
              </p>

              <div className="divide-y divide-slate-100">
                <div className="py-4 first:pt-0 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-teal-700 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      กราฟเปรียบเทียบ Pre-Test และ Post-Test
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      เปรียบเทียบค่าเฉลี่ย มัธยฐาน ส่วนเบี่ยงเบนมาตรฐาน การกระจายตัวของช่วงคะแนน และอัตราตอบถูกรายข้อ
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-teal-700 flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      แยกวิเคราะห์ตามระดับชั้น ม.1 – ม.3
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      รองรับทั้งชีตที่รวมทุกระดับชั้นในแท็บเดียว หรือแยกแท็บตามระดับชั้น พร้อมปรับเกณฑ์คะแนนผ่านได้ทันที
                    </p>
                  </div>
                </div>

                <div className="py-4 last:pb-0 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-teal-700 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      เจาะลึกรายบุคคลและแชร์ลิงก์แดชบอร์ดได้
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      ค้นหานักเรียนรายคน ดูแผนภาพกระจายคะแนน อัปเดตอัตโนมัติทุก 5–30 วินาที และส่งออกไฟล์ CSV ได้ทันที
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between gap-2">
              <span>ใช้งานได้ทันทีไม่ต้องล็อกอิน</span>
              <span>Google Sheets · CSV</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
