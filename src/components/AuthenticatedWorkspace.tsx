import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Compass,
  BarChart3,
  Layers,
  Users,
  Table2,
  RefreshCw,
  FileSpreadsheet,
  LogOut,
  AlertCircle,
  Menu,
  X,
  SlidersHorizontal,
  Link2,
  Radio,
} from 'lucide-react';
import {
  ActiveNavTab,
  ColumnMapping,
  DriveSpreadsheet,
  SpreadsheetData,
  StudentRecord,
} from '../types/analytics';
import {
  ApiFetchError,
  AuthExpiredError,
  computeSpreadsheetFingerprint,
  extractSpreadsheetId,
  fetchSpreadsheetData,
  listUserSpreadsheets,
  TARGET_SPREADSHEET_NAME,
} from '../services/googleSheets';
import {
  computeGroupStats,
  computeScoreDistribution,
  parseSpreadsheetTabs,
} from '../utils/sheetParser';
import { OverviewView } from './OverviewView';
import { GradeAnalysisView } from './GradeAnalysisView';
import { StudentAnalysisView } from './StudentAnalysisView';
import { RawSheetView } from './RawSheetView';
import { SpreadsheetPickerModal } from './SpreadsheetPickerModal';
import { DashboardSkeleton } from './DashboardSkeleton';

interface AuthenticatedWorkspaceProps {
  user: User;
  token: string;
  onLogout: () => void;
  onAuthExpired: (message: string) => void;
}

const LAST_SHEET_STORAGE_KEY = 'geo_blitz_last_spreadsheet_id';

const NAV_ITEMS: Array<{
  id: ActiveNavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'ภาพรวมเปรียบเทียบ', icon: BarChart3 },
  { id: 'grades', label: 'แยกตามระดับชั้น', icon: Layers },
  { id: 'students', label: 'วิเคราะห์รายบุคคล', icon: Users },
  { id: 'raw', label: 'ข้อมูลดิบและคอลัมน์', icon: Table2 },
];

export const AuthenticatedWorkspace: React.FC<AuthenticatedWorkspaceProps> = ({
  user,
  token,
  onLogout,
  onAuthExpired,
}) => {
  const [activeNav, setActiveNav] = useState<ActiveNavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheet[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(true);

  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetData | null>(null);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [isSilentSyncing, setIsSilentSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Real-time auto-sync state (enabled by default every 10 seconds)
  const [syncIntervalSec, setSyncIntervalSec] = useState<number>(10);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [recentUpdateNotice, setRecentUpdateNotice] = useState<string | null>(null);
  const fingerprintRef = useRef<string | null>(null);
  const isSyncInFlightRef = useRef<boolean>(false);

  // Inline URL quick-connect on empty state
  const [quickUrl, setQuickUrl] = useState('');
  const [quickUrlError, setQuickUrlError] = useState<string | null>(null);

  const [selectedTabTitle, setSelectedTabTitle] = useState<string | 'ALL'>('ALL');
  const [selectedGrade, setSelectedGrade] = useState<string>('ALL');
  const [passThresholdPct, setPassThresholdPct] = useState<number>(50);
  const [customMaxScore, setCustomMaxScore] = useState<number | null>(null);
  const [mappingOverrides, setMappingOverrides] = useState<
    Record<string, Partial<ColumnMapping>>
  >({});
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const loadSpreadsheetById = useCallback(
    async (spreadsheetId: string, options: { silent?: boolean; resetView?: boolean } = {}) => {
      const { silent = false, resetView = false } = options;

      if (silent && isSyncInFlightRef.current) return;
      isSyncInFlightRef.current = true;

      if (silent) {
        setIsSilentSyncing(true);
      } else {
        setIsLoadingSheet(true);
        setLoadError(null);
      }

      try {
        const data = await fetchSpreadsheetData(token, spreadsheetId);
        const nextFingerprint = computeSpreadsheetFingerprint(data);
        const hasChanged =
          fingerprintRef.current !== null && fingerprintRef.current !== nextFingerprint;

        fingerprintRef.current = nextFingerprint;
        setLastSyncedAt(data.fetchedAt);
        setLoadError(null);

        try {
          window.localStorage.setItem(LAST_SHEET_STORAGE_KEY, data.spreadsheetId);
        } catch {
          // Ignore storage quota errors
        }

        // Only replace spreadsheet state when initial load or data actually changed
        if (!silent || hasChanged) {
          setSpreadsheet(data);
        }

        if (silent && hasChanged) {
          setRecentUpdateNotice('อัปเดตข้อมูลใหม่จาก Google Sheets แล้ว');
        }

        if (resetView) {
          setSelectedTabTitle('ALL');
          setSelectedGrade('ALL');
          setMappingOverrides({});
          setCustomMaxScore(null);
          setSelectedStudentId(null);
        }
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired(err.message);
          return;
        }
        // On rate limit during background polling, gently slow interval instead of showing fatal error
        if (silent && err instanceof ApiFetchError && err.status === 429) {
          setSyncIntervalSec((prev) => (prev > 0 ? Math.max(prev, 30) : prev));
          return;
        }
        if (!silent) {
          setLoadError(
            err instanceof Error
              ? `ไม่สามารถอ่านข้อมูลจากสเปรดชีตได้: ${err.message}`
              : 'เกิดข้อผิดพลาดในการโหลดข้อมูลจาก Google Sheets'
          );
        }
      } finally {
        isSyncInFlightRef.current = false;
        if (silent) {
          setIsSilentSyncing(false);
        } else {
          setIsLoadingSheet(false);
        }
      }
    },
    [token, onAuthExpired]
  );

  // Auto-clear update notice after 5 seconds
  useEffect(() => {
    if (!recentUpdateNotice) return;
    const timer = window.setTimeout(() => setRecentUpdateNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [recentUpdateNotice]);

  // Real-time polling interval + visibility/focus instant sync
  useEffect(() => {
    if (!spreadsheet?.spreadsheetId || syncIntervalSec <= 0) return;

    const spreadsheetId = spreadsheet.spreadsheetId;

    const triggerSync = () => {
      if (document.visibilityState === 'visible') {
        void loadSpreadsheetById(spreadsheetId, { silent: true, resetView: false });
      }
    };

    const intervalId = window.setInterval(triggerSync, syncIntervalSec * 1000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        triggerSync();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [spreadsheet?.spreadsheetId, syncIntervalSec, loadSpreadsheetById]);

  const discoverSpreadsheets = useCallback(
    async (searchQuery?: string, autoLoadBest = false) => {
      setIsLoadingFiles(true);
      if (autoLoadBest) setLoadError(null);
      try {
        const { files, bestMatch } = await listUserSpreadsheets(token, searchQuery);
        setDriveFiles(files);
        if (autoLoadBest) {
          let lastId: string | null = null;
          try {
            lastId = window.localStorage.getItem(LAST_SHEET_STORAGE_KEY);
          } catch {
            lastId = null;
          }

          if (bestMatch) {
            await loadSpreadsheetById(bestMatch.id, { resetView: true });
          } else if (lastId) {
            await loadSpreadsheetById(lastId, { resetView: true });
          }
        }
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired(err.message);
          return;
        }
        if (autoLoadBest) {
          // If Drive listing fails (e.g., Drive API restriction), still try last saved sheet ID if present
          let lastId: string | null = null;
          try {
            lastId = window.localStorage.getItem(LAST_SHEET_STORAGE_KEY);
          } catch {
            lastId = null;
          }
          if (lastId) {
            await loadSpreadsheetById(lastId, { resetView: true });
          } else {
            setLoadError(
              err instanceof Error
                ? `ไม่สามารถค้นหาไฟล์ใน Google Drive ได้ (${err.message}) — คุณสามารถวางลิงก์ Google Sheets ด้านล่างเพื่อเปิดได้ทันที`
                : 'ไม่สามารถค้นหาไฟล์ใน Google Drive ได้ กรุณาวางลิงก์ Google Sheets โดยตรง'
            );
          }
        }
      } finally {
        setIsLoadingFiles(false);
      }
    },
    [token, onAuthExpired, loadSpreadsheetById]
  );

  useEffect(() => {
    discoverSpreadsheets(undefined, true);
  }, [discoverSpreadsheets]);

  const handleQuickUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(quickUrl);
    if (!id) {
      setQuickUrlError(
        'ไม่พบรหัสไฟล์ในลิงก์ กรุณาวางลิงก์ Google Sheets เช่น https://docs.google.com/spreadsheets/d/...'
      );
      return;
    }
    setQuickUrlError(null);
    void loadSpreadsheetById(id, { resetView: true });
  };

  const parsedDataset = useMemo(() => {
    if (!spreadsheet) return null;
    return parseSpreadsheetTabs(
      spreadsheet.tabs,
      selectedTabTitle,
      mappingOverrides,
      customMaxScore
    );
  }, [spreadsheet, selectedTabTitle, mappingOverrides, customMaxScore]);

  const effectiveMaxScore = parsedDataset?.maxScore ?? 20;

  const filteredOverviewStudents = useMemo(() => {
    if (!parsedDataset) return [];
    if (selectedGrade === 'ALL') return parsedDataset.students;
    return parsedDataset.students.filter((s) => s.grade === selectedGrade);
  }, [parsedDataset, selectedGrade]);

  const overallStats = useMemo(() => {
    return computeGroupStats(
      selectedGrade === 'ALL' ? 'รวมทั้งหมด' : selectedGrade,
      filteredOverviewStudents,
      effectiveMaxScore,
      passThresholdPct
    );
  }, [filteredOverviewStudents, selectedGrade, effectiveMaxScore, passThresholdPct]);

  const allStudentsOverallStats = useMemo(() => {
    return computeGroupStats(
      'รวมทั้งหมด',
      parsedDataset?.students ?? [],
      effectiveMaxScore,
      passThresholdPct
    );
  }, [parsedDataset, effectiveMaxScore, passThresholdPct]);

  const gradeStatsList = useMemo(() => {
    if (!parsedDataset) return [];
    const targetGrades =
      selectedGrade === 'ALL'
        ? parsedDataset.grades
        : parsedDataset.grades.filter((g) => g === selectedGrade);
    return targetGrades.map((g) =>
      computeGroupStats(
        g,
        parsedDataset.students.filter((s) => s.grade === g),
        effectiveMaxScore,
        passThresholdPct
      )
    );
  }, [parsedDataset, selectedGrade, effectiveMaxScore, passThresholdPct]);

  const allGradeStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeGroupStats>>();
    if (!parsedDataset) return map;
    for (const g of parsedDataset.grades) {
      map.set(
        g,
        computeGroupStats(
          g,
          parsedDataset.students.filter((s) => s.grade === g),
          effectiveMaxScore,
          passThresholdPct
        )
      );
    }
    return map;
  }, [parsedDataset, effectiveMaxScore, passThresholdPct]);

  const scoreDistribution = useMemo(() => {
    return computeScoreDistribution(filteredOverviewStudents, effectiveMaxScore);
  }, [filteredOverviewStudents, effectiveMaxScore]);

  const handleSelectStudentFromAnywhere = (student: StudentRecord) => {
    setSelectedStudentId(student.id);
    setActiveNav('students');
  };

  const handleUpdateMapping = (tabTitle: string, patch: Partial<ColumnMapping>) => {
    setMappingOverrides((prev) => ({
      ...prev,
      [tabTitle]: { ...(prev[tabTitle] ?? {}), ...patch },
    }));
  };

  const handleResetMapping = (tabTitle: string) => {
    setMappingOverrides((prev) => {
      const next = { ...prev };
      delete next[tabTitle];
      return next;
    });
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? '';

  const formattedUpdatedTime = useMemo(() => {
    const iso = lastSyncedAt ?? spreadsheet?.fetchedAt;
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  }, [lastSyncedAt, spreadsheet?.fetchedAt]);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <Compass className="w-5 h-5 text-teal-700 shrink-0" strokeWidth={2} />
          <span className="text-base font-bold tracking-tight text-slate-900">
            Geo Blitz Analytics
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="ปิดเมนู"
          className="lg:hidden w-8 h-8 flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="p-3 space-y-1 flex-1 overflow-y-auto" aria-label="เมนูหลัก">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}

        {/* Active Spreadsheet & Real-Time Sync Control Block */}
        <div className="pt-5 mt-5 border-t border-slate-100 px-2 space-y-3">
          <p className="text-xs font-medium text-slate-400 px-1.5">แหล่งข้อมูล Google Sheets</p>
          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
            <div className="flex items-start gap-2">
              <FileSpreadsheet className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 leading-snug break-words">
                  {spreadsheet ? spreadsheet.title : 'ยังไม่ได้เลือกไฟล์'}
                </p>
                {spreadsheet && (
                  <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                    {spreadsheet.tabs.length} แท็บ · อัปเดต {formattedUpdatedTime}
                  </p>
                )}
              </div>
            </div>

            {spreadsheet && (
              <div className="mt-3 pt-3 border-t border-slate-200/80">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-medium text-slate-600 flex items-center gap-1.5">
                    <Radio
                      className={`w-3.5 h-3.5 ${
                        syncIntervalSec > 0 ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    อัปเดตเรียลไทม์
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {isSilentSyncing
                      ? 'กำลังซิงค์...'
                      : syncIntervalSec > 0
                      ? `ทุก ${syncIntervalSec} วิ`
                      : 'ปิดอยู่'}
                  </span>
                </div>
                <select
                  aria-label="ความถี่ในการอัปเดตแบบเรียลไทม์"
                  value={syncIntervalSec}
                  onChange={(e) => setSyncIntervalSec(Number(e.target.value))}
                  className="w-full h-8 px-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-600 cursor-pointer"
                >
                  <option value={5}>อัตโนมัติทุก 5 วินาที (เร็วสุด)</option>
                  <option value={10}>อัตโนมัติทุก 10 วินาที (แนะนำ)</option>
                  <option value={30}>อัตโนมัติทุก 30 วินาที</option>
                  <option value={0}>หยุดการอัปเดตอัตโนมัติ</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setPickerOpen(true);
                setMobileMenuOpen(false);
              }}
              className="mt-3 w-full py-1.5 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
            >
              เปลี่ยนไฟล์สเปรดชีต
            </button>
          </div>
        </div>
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-slate-200 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {user.displayName || 'ผู้ใช้งาน Google'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="ออกจากระบบ"
            aria-label="ออกจากระบบ"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1-2 single-line actions on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนูนำทาง"
              className="lg:hidden w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                Geo Blitz Analytics
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{activeNavLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              เลือกชีต
            </button>
            {spreadsheet && (
              <button
                type="button"
                onClick={() =>
                  loadSpreadsheetById(spreadsheet.spreadsheetId, {
                    silent: false,
                    resetView: false,
                  })
                }
                disabled={isLoadingSheet || isSilentSyncing}
                className="h-9 px-3.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isLoadingSheet || isSilentSyncing ? 'animate-spin' : ''
                  }`}
                />
                <span>ซิงค์ทันที</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {/* Live Change Toast Notification */}
          {recentUpdateNotice && (
            <div className="mb-4 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between gap-2">
              <span className="font-medium">{recentUpdateNotice}</span>
              <span className="font-mono tabular-nums text-emerald-700">
                {formattedUpdatedTime} น.
              </span>
            </div>
          )}

          {/* Error Banner */}
          {loadError && (
            <div
              role="alert"
              className="mb-6 bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3 text-sm text-rose-800">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">ไม่สามารถโหลดข้อมูลสเปรดชีตได้</p>
                  <p className="text-xs text-rose-700 mt-0.5 break-words">{loadError}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-3.5 py-2 text-xs font-medium text-rose-800 bg-white border border-rose-200 rounded-lg hover:bg-rose-100/50 cursor-pointer"
                >
                  เลือกไฟล์อื่น
                </button>
                <button
                  type="button"
                  onClick={() =>
                    spreadsheet
                      ? loadSpreadsheetById(spreadsheet.spreadsheetId, { resetView: false })
                      : discoverSpreadsheets(undefined, true)
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-700 rounded-lg hover:bg-rose-800 cursor-pointer"
                >
                  ลองใหม่อีกครั้ง
                </button>
              </div>
            </div>
          )}

          {/* Loading State */}
          {isLoadingSheet || (isLoadingFiles && !spreadsheet) ? (
            <DashboardSkeleton />
          ) : !spreadsheet ? (
            /* Real Empty State with Direct Paste URL + Picker */
            <section className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto mt-6">
              <div className="text-center">
                <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-4">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  เลือกไฟล์สเปรดชีต Geo Blitz เพื่อเริ่มวิเคราะห์
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-lg mx-auto">
                  ไม่พบไฟล์ชื่อ “{TARGET_SPREADSHEET_NAME}” โดยอัตโนมัติใน Google Drive ของคุณ
                  วางลิงก์ Google Sheets ด้านล่าง หรือเลือกจากรายการไฟล์ได้เลย
                </p>
              </div>

              <form onSubmit={handleQuickUrlSubmit} className="mt-6 flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={quickUrl}
                    onChange={(e) => {
                      setQuickUrl(e.target.value);
                      if (quickUrlError) setQuickUrlError(null);
                    }}
                    placeholder="วางลิงก์ Google Sheets (https://docs.google.com/spreadsheets/d/...)"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 px-5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เชื่อมต่อชีตนี้
                </button>
              </form>
              {quickUrlError && (
                <p className="mt-2 text-xs text-rose-700">{quickUrlError}</p>
              )}

              <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  เลือกจากรายการ Google Drive ({driveFiles.length} ไฟล์)
                </button>
                <button
                  type="button"
                  onClick={() => discoverSpreadsheets(undefined, true)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  ค้นหาอีกครั้ง
                </button>
              </div>
            </section>
          ) : parsedDataset && parsedDataset.students.length === 0 && activeNav !== 'raw' ? (
            /* Loaded spreadsheet but 0 parsed rows -> guide directly to column mapper */
            <section className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto mt-8 text-center">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
                <SlidersHorizontal className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                ยังตรวจจับคอลัมน์คะแนนใน “{spreadsheet.title}” ไม่ครบถ้วน
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                พบแท็บข้อมูล {spreadsheet.tabs.length} แท็บ แต่ชื่อหัวตารางอาจแตกต่างจากรูปแบบมาตรฐาน
                กรุณาตรวจสอบแท็บและระบุคอลัมน์ชื่อ-สกุล และคะแนน Pre-Test / Post-Test
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveNav('raw')}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
                >
                  ตั้งค่าการจับคู่คอลัมน์
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  เปลี่ยนไฟล์สเปรดชีต
                </button>
              </div>
            </section>
          ) : parsedDataset ? (
            <>
              {/* Workspace Contextual Header & Real-Time Sync Status Bar */}
              {activeNav === 'overview' && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                      {spreadsheet.title}
                    </h2>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            syncIntervalSec > 0 ? 'bg-emerald-600' : 'bg-slate-400'
                          }`}
                        />
                        {syncIntervalSec > 0
                          ? `อัปเดตเรียลไทม์ทุก ${syncIntervalSec} วินาที`
                          : 'หยุดอัปเดตอัตโนมัติ'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        ซิงค์ล่าสุด {formattedUpdatedTime} น.
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {parsedDataset.students.length} นักเรียน
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {parsedDataset.grades.length} ระดับชั้น ({parsedDataset.grades.join(', ')})
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Sheet Tab Selector (only if more than 1 tab) */}
                    {spreadsheet.tabs.length > 1 && (
                      <select
                        aria-label="เลือกแท็บสเปรดชีต"
                        value={selectedTabTitle}
                        onChange={(e) => {
                          setSelectedTabTitle(e.target.value);
                          setSelectedGrade('ALL');
                        }}
                        className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 cursor-pointer"
                      >
                        <option value="ALL">รวมทุกแท็บข้อมูล ({spreadsheet.tabs.length})</option>
                        {spreadsheet.tabs.map((t) => (
                          <option key={t.sheetId} value={t.title}>
                            แท็บ: {t.title}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Grade Filter Segmented Control */}
                    <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setSelectedGrade('ALL')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedGrade === 'ALL'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        ทุกระดับชั้น
                      </button>
                      {parsedDataset.grades.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setSelectedGrade(g)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selectedGrade === g
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Active View */}
              {activeNav === 'overview' && (
                <OverviewView
                  overallStats={overallStats}
                  gradeStats={gradeStatsList}
                  distribution={scoreDistribution}
                  students={filteredOverviewStudents}
                  maxScore={effectiveMaxScore}
                  selectedGrade={selectedGrade}
                  onSelectStudent={handleSelectStudentFromAnywhere}
                />
              )}

              {activeNav === 'grades' && (
                <GradeAnalysisView
                  allStudents={parsedDataset.students}
                  grades={parsedDataset.grades}
                  maxScore={effectiveMaxScore}
                  passThresholdPct={passThresholdPct}
                  onChangePassThreshold={setPassThresholdPct}
                  onSelectStudent={handleSelectStudentFromAnywhere}
                />
              )}

              {activeNav === 'students' && (
                <StudentAnalysisView
                  students={parsedDataset.students}
                  grades={parsedDataset.grades}
                  overallStats={allStudentsOverallStats}
                  gradeStatsMap={allGradeStatsMap}
                  maxScore={effectiveMaxScore}
                  selectedStudentId={selectedStudentId}
                  onSelectStudentId={setSelectedStudentId}
                />
              )}

              {activeNav === 'raw' && (
                <RawSheetView
                  tabs={spreadsheet.tabs}
                  tabInfos={parsedDataset.tabInfos}
                  mappingOverrides={mappingOverrides}
                  onUpdateMapping={handleUpdateMapping}
                  onResetMapping={handleResetMapping}
                  detectedMaxScore={parsedDataset.maxScore}
                  customMaxScore={customMaxScore}
                  onChangeCustomMaxScore={setCustomMaxScore}
                />
              )}
            </>
          ) : null}
        </main>
      </div>

      {/* Spreadsheet Picker Modal */}
      <SpreadsheetPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        files={driveFiles}
        currentSpreadsheetId={spreadsheet?.spreadsheetId ?? null}
        isLoadingList={isLoadingFiles}
        onSearchDrive={(q) => discoverSpreadsheets(q, false)}
        onSelectSpreadsheet={(id) => loadSpreadsheetById(id, { resetView: true })}
      />
    </div>
  );
};
