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
  Share2,
  Check,
  ArrowLeft,
  Copy,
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
  fetchPublicSpreadsheetData,
  fetchSpreadsheetData,
  listUserSpreadsheets,
  TARGET_SPREADSHEET_NAME,
} from '../services/googleSheets';
import {
  computeGroupStats,
  computeItemAccuracyStats,
  computeScoreDistribution,
  parseSpreadsheetTabs,
} from '../utils/sheetParser';
import { OverviewView } from './OverviewView';
import { GradeAnalysisView } from './GradeAnalysisView';
import { StudentAnalysisView } from './StudentAnalysisView';
import { RawSheetView } from './RawSheetView';
import { SpreadsheetPickerModal } from './SpreadsheetPickerModal';
import { DashboardSkeleton } from './DashboardSkeleton';

export type WorkspaceSource =
  | { type: 'oauth'; user: User; token: string }
  | { type: 'public'; sheetUrlOrId: string; customTabs: string[] }
  | { type: 'local'; data: SpreadsheetData };

interface AuthenticatedWorkspaceProps {
  source: WorkspaceSource;
  onExit: () => void;
  onAuthExpired: (message: string) => void;
  onChangePublicSheet: (sheetUrlOrId: string, customTabs: string[]) => void;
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
  source,
  onExit,
  onAuthExpired,
  onChangePublicSheet,
}) => {
  const [activeNav, setActiveNav] = useState<ActiveNavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [publicLinkModalOpen, setPublicLinkModalOpen] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [copiedSheetUrl, setCopiedSheetUrl] = useState(false);
  const [topLinkInput, setTopLinkInput] = useState(
    source.type === 'public' ? source.sheetUrlOrId : ''
  );
  const [topLinkError, setTopLinkError] = useState<string | null>(null);

  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheet[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(source.type === 'oauth');

  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetData | null>(
    source.type === 'local' ? source.data : null
  );
  const [isLoadingSheet, setIsLoadingSheet] = useState(source.type === 'public');
  const [isSilentSyncing, setIsSilentSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Real-time auto-sync state (enabled by default every 10 seconds for Google Sheets)
  const [syncIntervalSec, setSyncIntervalSec] = useState<number>(
    source.type === 'local' ? 0 : 10
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    source.type === 'local' ? source.data.fetchedAt : null
  );
  const [recentUpdateNotice, setRecentUpdateNotice] = useState<string | null>(null);
  const fingerprintRef = useRef<string | null>(null);
  const isSyncInFlightRef = useRef<boolean>(false);

  // Quick URL / Public sheet modal inputs
  const [quickUrl, setQuickUrl] = useState(
    source.type === 'public' ? source.sheetUrlOrId : ''
  );
  const [quickTabs, setQuickTabs] = useState(
    source.type === 'public' ? source.customTabs.join(', ') : ''
  );
  const [quickUrlError, setQuickUrlError] = useState<string | null>(null);

  const [selectedTabTitle, setSelectedTabTitle] = useState<string | 'ALL'>('ALL');
  const [selectedGrade, setSelectedGrade] = useState<string>('ALL');
  const [passThresholdPct, setPassThresholdPct] = useState<number>(50);
  const [customMaxScore, setCustomMaxScore] = useState<number | null>(null);
  const [mappingOverrides, setMappingOverrides] = useState<
    Record<string, Partial<ColumnMapping>>
  >({});
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const oauthToken = source.type === 'oauth' ? source.token : null;
  const publicSheetUrlOrId = source.type === 'public' ? source.sheetUrlOrId : null;
  const publicCustomTabsKey =
    source.type === 'public' ? source.customTabs.join(',') : '';

  const applyFetchedData = useCallback(
    (data: SpreadsheetData, silent: boolean, resetView: boolean) => {
      const nextFingerprint = computeSpreadsheetFingerprint(data);
      const hasChanged =
        fingerprintRef.current !== null && fingerprintRef.current !== nextFingerprint;

      fingerprintRef.current = nextFingerprint;
      setLastSyncedAt(data.fetchedAt);
      setLoadError(null);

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
    },
    []
  );

  // OAuth spreadsheet loader
  const loadOAuthSpreadsheetById = useCallback(
    async (spreadsheetId: string, options: { silent?: boolean; resetView?: boolean } = {}) => {
      if (!oauthToken) return;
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
        const data = await fetchSpreadsheetData(oauthToken, spreadsheetId);
        try {
          window.localStorage.setItem(LAST_SHEET_STORAGE_KEY, data.spreadsheetId);
        } catch {
          // Ignore storage errors
        }
        applyFetchedData(data, silent, resetView);
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired(err.message);
          return;
        }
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
        if (silent) setIsSilentSyncing(false);
        else setIsLoadingSheet(false);
      }
    },
    [oauthToken, onAuthExpired, applyFetchedData]
  );

  // Public (No-Login) spreadsheet loader
  const loadPublicSpreadsheet = useCallback(
    async (
      sheetUrlOrId: string,
      customTabs: string[],
      options: { silent?: boolean; resetView?: boolean } = {}
    ) => {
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
        const data = await fetchPublicSpreadsheetData(sheetUrlOrId, customTabs);
        applyFetchedData(data, silent, resetView);
      } catch (err) {
        if (!silent) {
          const msg =
            err instanceof Error
              ? err.message
              : 'ไม่สามารถโหลดข้อมูลจากลิงก์ Google Sheets นี้ได้';
          setLoadError(
            msg.includes('Failed to fetch')
              ? 'ไม่สามารถเชื่อมต่อ Google Sheets ได้ กรุณาตรวจสอบว่าไฟล์ตั้งค่าแชร์เป็น “ทุกคนที่มีลิงก์ (ผู้มีสิทธิ์อ่าน)” แล้วลองใหม่อีกครั้ง'
              : msg
          );
        }
      } finally {
        isSyncInFlightRef.current = false;
        if (silent) setIsSilentSyncing(false);
        else setIsLoadingSheet(false);
      }
    },
    [applyFetchedData]
  );

  // Initial load for Public mode
  useEffect(() => {
    if (source.type !== 'public' || !publicSheetUrlOrId) return;
    fingerprintRef.current = null;
    setQuickUrl(publicSheetUrlOrId);
    setTopLinkInput(publicSheetUrlOrId);
    setQuickTabs(publicCustomTabsKey);
    const tabs = publicCustomTabsKey
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    void loadPublicSpreadsheet(publicSheetUrlOrId, tabs, { silent: false, resetView: true });
  }, [source.type, publicSheetUrlOrId, publicCustomTabsKey, loadPublicSpreadsheet]);

  // Initial load for Local CSV mode
  useEffect(() => {
    if (source.type === 'local') {
      setSpreadsheet(source.data);
      setLastSyncedAt(source.data.fetchedAt);
      setIsLoadingSheet(false);
      setIsLoadingFiles(false);
      setLoadError(null);
    }
  }, [source]);

  // OAuth Drive discovery
  const discoverSpreadsheets = useCallback(
    async (searchQuery?: string, autoLoadBest = false) => {
      if (!oauthToken) return;
      setIsLoadingFiles(true);
      if (autoLoadBest) setLoadError(null);
      try {
        const { files, bestMatch } = await listUserSpreadsheets(oauthToken, searchQuery);
        setDriveFiles(files);
        if (autoLoadBest) {
          let lastId: string | null = null;
          try {
            lastId = window.localStorage.getItem(LAST_SHEET_STORAGE_KEY);
          } catch {
            lastId = null;
          }
          if (bestMatch) {
            await loadOAuthSpreadsheetById(bestMatch.id, { resetView: true });
          } else if (lastId) {
            await loadOAuthSpreadsheetById(lastId, { resetView: true });
          }
        }
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired(err.message);
          return;
        }
        if (autoLoadBest) {
          let lastId: string | null = null;
          try {
            lastId = window.localStorage.getItem(LAST_SHEET_STORAGE_KEY);
          } catch {
            lastId = null;
          }
          if (lastId) {
            await loadOAuthSpreadsheetById(lastId, { resetView: true });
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
    [oauthToken, onAuthExpired, loadOAuthSpreadsheetById]
  );

  useEffect(() => {
    if (source.type === 'oauth') {
      void discoverSpreadsheets(undefined, true);
    }
  }, [source.type, discoverSpreadsheets]);

  // Auto-clear update toast after 5 seconds
  useEffect(() => {
    if (!recentUpdateNotice) return;
    const timer = window.setTimeout(() => setRecentUpdateNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [recentUpdateNotice]);

  // Real-time polling interval + visibility/focus instant sync (works in BOTH Public & OAuth modes!)
  useEffect(() => {
    if (source.type === 'local' || syncIntervalSec <= 0) return;
    if (source.type === 'oauth' && !spreadsheet?.spreadsheetId) return;
    if (source.type === 'public' && !publicSheetUrlOrId) return;

    const triggerSync = () => {
      if (document.visibilityState !== 'visible') return;
      if (source.type === 'oauth' && spreadsheet?.spreadsheetId) {
        void loadOAuthSpreadsheetById(spreadsheet.spreadsheetId, {
          silent: true,
          resetView: false,
        });
      } else if (source.type === 'public' && publicSheetUrlOrId) {
        const tabs = publicCustomTabsKey
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        void loadPublicSpreadsheet(publicSheetUrlOrId, tabs, {
          silent: true,
          resetView: false,
        });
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
  }, [
    source.type,
    spreadsheet?.spreadsheetId,
    publicSheetUrlOrId,
    publicCustomTabsKey,
    syncIntervalSec,
    loadOAuthSpreadsheetById,
    loadPublicSpreadsheet,
  ]);

  const handleManualRefresh = () => {
    if (source.type === 'oauth' && spreadsheet) {
      void loadOAuthSpreadsheetById(spreadsheet.spreadsheetId, {
        silent: false,
        resetView: false,
      });
    } else if (source.type === 'public' && publicSheetUrlOrId) {
      const tabs = publicCustomTabsKey
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      void loadPublicSpreadsheet(publicSheetUrlOrId, tabs, {
        silent: false,
        resetView: false,
      });
    }
  };

  const handleQuickUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickUrl.trim();
    const isPubCsv = /\/pub\?/.test(trimmed) && trimmed.includes('output=csv');
    const id = extractSpreadsheetId(trimmed);

    if (!isPubCsv && !id) {
      setQuickUrlError(
        'ไม่พบรหัสไฟล์ในลิงก์ กรุณาวางลิงก์ Google Sheets เช่น https://docs.google.com/spreadsheets/d/...'
      );
      return;
    }

    setQuickUrlError(null);
    if (source.type === 'oauth' && id) {
      void loadOAuthSpreadsheetById(id, { resetView: true });
    } else {
      const tabs = quickTabs
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      onChangePublicSheet(trimmed, tabs);
      setPublicLinkModalOpen(false);
    }
  };

  const handleTopLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = topLinkInput.trim();
    const isPubCsv = /\/pub\?/.test(trimmed) && trimmed.includes('output=csv');
    const id = extractSpreadsheetId(trimmed);

    if (!isPubCsv && !id) {
      setTopLinkError('กรุณาวางลิงก์ Google Sheets ให้ถูกต้อง เช่น https://docs.google.com/spreadsheets/d/...');
      return;
    }

    setTopLinkError(null);
    if (source.type === 'oauth' && id) {
      void loadOAuthSpreadsheetById(id, { resetView: true });
    } else {
      onChangePublicSheet(trimmed, []);
    }
  };

  const handleCopySheetUrl = async () => {
    const rawIdOrUrl =
      source.type === 'public'
        ? source.sheetUrlOrId
        : spreadsheet?.spreadsheetId && !spreadsheet.spreadsheetId.startsWith('local:')
        ? `https://docs.google.com/spreadsheets/d/${spreadsheet.spreadsheetId}/edit`
        : topLinkInput.trim();

    if (!rawIdOrUrl) return;
    const normalizedUrl = rawIdOrUrl.startsWith('http')
      ? rawIdOrUrl
      : `https://docs.google.com/spreadsheets/d/${rawIdOrUrl}/edit`;
    try {
      await navigator.clipboard.writeText(normalizedUrl);
      setCopiedSheetUrl(true);
      window.setTimeout(() => setCopiedSheetUrl(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyShareLink = async () => {
    if (source.type !== 'public' || !publicSheetUrlOrId) return;
    const sheetId = extractSpreadsheetId(publicSheetUrlOrId) ?? publicSheetUrlOrId;
    const url = new URL(window.location.href);
    url.searchParams.set('sheet', sheetId);
    if (publicCustomTabsKey) {
      url.searchParams.set('tabs', publicCustomTabsKey);
    } else {
      url.searchParams.delete('tabs');
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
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

  const itemAccuracyStats = useMemo(() => {
    return computeItemAccuracyStats(
      filteredOverviewStudents,
      parsedDataset?.questionCount ?? 0
    );
  }, [filteredOverviewStudents, parsedDataset?.questionCount]);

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

  const openChangeSheetDialog = () => {
    if (source.type === 'oauth') {
      setPickerOpen(true);
    } else {
      setPublicLinkModalOpen(true);
    }
    setMobileMenuOpen(false);
  };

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
          <p className="text-xs font-medium text-slate-400 px-1.5">
            {source.type === 'local' ? 'แหล่งข้อมูลไฟล์ CSV' : 'แหล่งข้อมูล Google Sheets'}
          </p>
          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
            <div className="flex items-start gap-2">
              <FileSpreadsheet className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 leading-snug break-words">
                  {spreadsheet ? spreadsheet.title : 'กำลังเชื่อมต่อสเปรดชีต...'}
                </p>
                {spreadsheet && (
                  <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                    {spreadsheet.tabs.length} แท็บ · อัปเดต {formattedUpdatedTime}
                  </p>
                )}
              </div>
            </div>

            {source.type !== 'local' && (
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

            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={openChangeSheetDialog}
                className="w-full py-1.5 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {source.type === 'public' ? 'เปลี่ยนลิงก์ / ระบุชื่อแท็บ' : 'เปลี่ยนไฟล์สเปรดชีต'}
              </button>

              {source.type === 'public' && (
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="w-full py-1.5 px-3 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200/80 rounded-md hover:bg-teal-100/70 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedShareLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>คัดลอกลิงก์แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>คัดลอกลิงก์เปิดทันที</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Footer / Connection Mode */}
      <div className="p-4 border-t border-slate-200 shrink-0">
        {source.type === 'oauth' ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {source.user.displayName || 'ผู้ใช้งาน Google'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{source.user.email}</p>
            </div>
            <button
              type="button"
              onClick={onExit}
              title="ออกจากระบบ"
              aria-label="ออกจากระบบ"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {source.type === 'public' ? 'โหมดลิงก์สาธารณะ' : 'โหมดไฟล์ CSV'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">ใช้งานโดยไม่ต้องล็อกอิน</p>
            </div>
            <button
              type="button"
              onClick={onExit}
              title="กลับหน้าเชื่อมต่อ"
              aria-label="กลับหน้าเชื่อมต่อ"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        )}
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
        {/* Top Bar Contract */}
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
              onClick={openChangeSheetDialog}
              className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              เปลี่ยนชีต
            </button>
            {source.type !== 'local' && (
              <button
                type="button"
                onClick={handleManualRefresh}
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
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 max-w-[1440px] w-full mx-auto">
          {/* Always-Visible Top Google Sheets Link Paste & Copy Bar */}
          <section className="mb-5 bg-white border border-slate-200 rounded-xl p-3.5">
            <form
              onSubmit={handleTopLinkSubmit}
              className="flex flex-col md:flex-row md:items-center gap-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
                <Link2 className="w-4 h-4 text-teal-700" />
                <span>ลิงก์ Google Sheets:</span>
              </div>
              <input
                type="text"
                value={topLinkInput}
                onChange={(e) => {
                  setTopLinkInput(e.target.value);
                  if (topLinkError) setTopLinkError(null);
                }}
                placeholder="วางลิงก์ Google Sheets ที่เปิดแชร์สาธารณะที่นี่ เพื่ออัปเดตข้อมูลแบบเรียลไทม์..."
                className="flex-1 h-9 px-3 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เชื่อมต่อชีต
                </button>
                {(source.type === 'public' ||
                  (spreadsheet && !spreadsheet.spreadsheetId.startsWith('local:'))) && (
                  <button
                    type="button"
                    onClick={handleCopySheetUrl}
                    className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedSheetUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="text-emerald-700">คัดลอกแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>ก็อปลิงก์ชีต</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </form>
            {topLinkError && <p className="mt-2 text-xs text-rose-700">{topLinkError}</p>}
          </section>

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
                  <p className="text-xs text-rose-700 mt-0.5 break-words leading-relaxed">
                    {loadError}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openChangeSheetDialog}
                  className="px-3.5 py-2 text-xs font-medium text-rose-800 bg-white border border-rose-200 rounded-lg hover:bg-rose-100/50 cursor-pointer"
                >
                  เปลี่ยนลิงก์ชีต
                </button>
                <button
                  type="button"
                  onClick={handleManualRefresh}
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
            <section className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto mt-6">
              <div className="text-center">
                <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-4">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  เลือกไฟล์สเปรดชีต Geo Blitz เพื่อเริ่มวิเคราะห์
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-lg mx-auto">
                  วางลิงก์ไฟล์ “{TARGET_SPREADSHEET_NAME}” ด้านล่างเพื่อเริ่มโหลดข้อมูลและสร้างกราฟทันที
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
              {quickUrlError && <p className="mt-2 text-xs text-rose-700">{quickUrlError}</p>}

              {source.type === 'oauth' && (
                <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    เลือกจากรายการ Google Drive ({driveFiles.length} ไฟล์)
                  </button>
                </div>
              )}
            </section>
          ) : parsedDataset && parsedDataset.students.length === 0 && activeNav !== 'raw' ? (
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
                  onClick={openChangeSheetDialog}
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
                      {source.type !== 'local' && (
                        <>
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
                        </>
                      )}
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

              {activeNav === 'overview' && (
                <OverviewView
                  overallStats={overallStats}
                  gradeStats={gradeStatsList}
                  distribution={scoreDistribution}
                  itemAccuracyStats={itemAccuracyStats}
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

      {/* OAuth Drive Picker Modal */}
      {source.type === 'oauth' && (
        <SpreadsheetPickerModal
          isOpen={pickerOpen}
          onClose={() => setPickerOpen(false)}
          files={driveFiles}
          currentSpreadsheetId={spreadsheet?.spreadsheetId ?? null}
          isLoadingList={isLoadingFiles}
          onSearchDrive={(q) => discoverSpreadsheets(q, false)}
          onSelectSpreadsheet={(id) => loadOAuthSpreadsheetById(id, { resetView: true })}
        />
      )}

      {/* Public Sheet Link & Tab Settings Modal */}
      {publicLinkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-link-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 id="public-link-modal-title" className="text-base font-semibold text-slate-900">
                  เปลี่ยนลิงก์ Google Sheets (ไม่ต้องล็อกอิน)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ไฟล์ต้องตั้งค่าแชร์เป็น “ทุกคนที่มีลิงก์” (ผู้มีสิทธิ์อ่าน)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublicLinkModalOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickUrlSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ลิงก์ Google Sheets หรือ Spreadsheet ID
                </label>
                <input
                  type="text"
                  value={quickUrl}
                  onChange={(e) => {
                    setQuickUrl(e.target.value);
                    if (quickUrlError) setQuickUrlError(null);
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อแท็บที่ต้องการโหลด (ไม่บังคับ — คั่นด้วยเครื่องหมายจุลภาค)
                </label>
                <input
                  type="text"
                  value={quickTabs}
                  onChange={(e) => setQuickTabs(e.target.value)}
                  placeholder="เช่น ม.1, ม.2, ม.3 หรือ Pre-Test, Post-Test"
                  className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>

              {quickUrlError && <p className="text-xs text-rose-700">{quickUrlError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPublicLinkModalOpen(false)}
                  className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  เชื่อมต่อและโหลดข้อมูล
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
