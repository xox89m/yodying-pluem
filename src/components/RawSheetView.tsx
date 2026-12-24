import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ColumnMapping, ParsedTabInfo, SheetTabRaw } from '../types/analytics';

interface RawSheetViewProps {
  tabs: SheetTabRaw[];
  tabInfos: ParsedTabInfo[];
  mappingOverrides: Record<string, Partial<ColumnMapping>>;
  onUpdateMapping: (tabTitle: string, patch: Partial<ColumnMapping>) => void;
  onResetMapping: (tabTitle: string) => void;
  detectedMaxScore: number;
  customMaxScore: number | null;
  onChangeCustomMaxScore: (val: number | null) => void;
}

export const RawSheetView: React.FC<RawSheetViewProps> = ({
  tabs,
  tabInfos,
  mappingOverrides,
  onUpdateMapping,
  onResetMapping,
  detectedMaxScore,
  customMaxScore,
  onChangeCustomMaxScore,
}) => {
  const [selectedTabTitle, setSelectedTabTitle] = useState<string>(tabs[0]?.title ?? '');

  const currentTab = tabs.find((t) => t.title === selectedTabTitle) ?? tabs[0];
  const currentInfo = tabInfos.find((i) => i.title === currentTab?.title);

  if (!currentTab || !currentInfo) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        ไม่พบแท็บข้อมูลในสเปรดชีตนี้
      </div>
    );
  }

  const headerRowIdx = currentInfo.mapping.headerRowIndex;
  const headerCells = currentTab.rows[headerRowIdx] ?? [];
  const previewRows = currentTab.rows.slice(headerRowIdx + 1, headerRowIdx + 51);
  const maxCols = Math.max(
    headerCells.length,
    ...previewRows.map((r) => r.length),
    1
  );

  const colOptions = Array.from({ length: maxCols }, (_, idx) => ({
    idx,
    label: headerCells[idx]
      ? `คอลัมน์ ${String.fromCharCode(65 + (idx % 26))}: ${headerCells[idx]}`
      : `คอลัมน์ ${String.fromCharCode(65 + (idx % 26))}`,
  }));

  const hasOverride = Boolean(
    mappingOverrides[currentTab.title] &&
      Object.keys(mappingOverrides[currentTab.title]).length > 0
  );

  return (
    <div className="space-y-6">
      {/* Tab Switcher + Global Max Score Setting */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">แท็บในชีต:</span>
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {tabs.map((tab) => {
              const info = tabInfos.find((i) => i.title === tab.title);
              return (
                <button
                  key={tab.sheetId}
                  type="button"
                  onClick={() => setSelectedTabTitle(tab.title)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    currentTab.title === tab.title
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.title} ({info?.detectedStudentCount ?? 0})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          <label htmlFor="custom-max-score" className="text-slate-600 font-medium whitespace-nowrap">
            คะแนนเต็ม:
          </label>
          <input
            id="custom-max-score"
            type="number"
            min={1}
            max={1000}
            value={customMaxScore ?? ''}
            placeholder={String(detectedMaxScore)}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (!raw) {
                onChangeCustomMaxScore(null);
              } else {
                const n = Number(raw);
                if (Number.isFinite(n) && n > 0) onChangeCustomMaxScore(n);
              }
            }}
            className="w-20 h-8 px-2.5 font-mono tabular-nums text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
          />
          <span className="text-slate-400">
            (อัตโนมัติ: {detectedMaxScore})
          </span>
        </div>
      </div>

      {/* Column Mapping Configurator */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              การจับคู่คอลัมน์ของแท็บ “{currentTab.title}”
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ระบบตรวจจับหัวตารางให้อัตโนมัติ หากชื่อคอลัมน์ในชีตต่างออกไปสามารถปรับแก้ได้ทันที
            </p>
          </div>
          {hasOverride && (
            <button
              type="button"
              onClick={() => onResetMapping(currentTab.title)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>คืนค่าอัตโนมัติ</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">แถวหัวตาราง (Row)</label>
            <select
              value={currentInfo.mapping.headerRowIndex}
              onChange={(e) =>
                onUpdateMapping(currentTab.title, { headerRowIndex: Number(e.target.value) })
              }
              className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            >
              {Array.from({ length: Math.min(10, Math.max(1, currentTab.rows.length)) }, (_, i) => (
                <option key={i} value={i}>
                  แถวที่ {i + 1}
                </option>
              ))}
            </select>
          </div>

          {(
            [
              { key: 'nameCol', label: 'ชื่อ-สกุลนักเรียน' },
              { key: 'gradeCol', label: 'ระดับชั้น (ม.1–ม.3)' },
              { key: 'classroomCol', label: 'ห้องเรียน (ถ้ามี)' },
              { key: 'preScoreCol', label: 'คะแนน Pre-Test' },
              { key: 'postScoreCol', label: 'คะแนน Post-Test' },
            ] as const
          ).map((field) => (
            <div key={field.key}>
              <label className="block text-xs text-slate-500 mb-1">{field.label}</label>
              <select
                value={currentInfo.mapping[field.key]}
                onChange={(e) =>
                  onUpdateMapping(currentTab.title, { [field.key]: Number(e.target.value) })
                }
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value={-1}>— ไม่ระบุ —</option>
                {colOptions.map((c) => (
                  <option key={c.idx} value={c.idx}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </section>

      {/* Live Raw Table Preview */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              ตัวอย่างข้อมูลดิบจาก Google Sheets
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              แสดงสูงสุด 50 แถวแรก · พบข้อมูลทั้งหมด {Math.max(0, currentTab.rows.length - headerRowIdx - 1)} แถว
            </p>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 z-10">
              <tr>
                <th className="px-4 py-2.5 text-left font-mono text-slate-400 w-12">#</th>
                {Array.from({ length: maxCols }, (_, cIdx) => (
                  <th key={cIdx} className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                    {headerCells[cIdx] || `คอลัมน์ ${cIdx + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {previewRows.length === 0 ? (
                <tr>
                  <td colSpan={maxCols + 1} className="py-10 text-center text-slate-500">
                    ไม่พบแถวข้อมูลภายใต้หัวตารางที่เลือก
                  </td>
                </tr>
              ) : (
                previewRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono tabular-nums text-slate-400">
                      {headerRowIdx + rIdx + 2}
                    </td>
                    {Array.from({ length: maxCols }, (_, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-4 py-2 text-slate-700 whitespace-nowrap max-w-[260px] truncate"
                      >
                        {row[cIdx] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
