import React, { useState } from 'react';
import { X, Search, FileSpreadsheet, Link2, Loader2, ExternalLink } from 'lucide-react';
import { DriveSpreadsheet } from '../types/analytics';
import { extractSpreadsheetId, TARGET_SPREADSHEET_NAME } from '../services/googleSheets';

interface SpreadsheetPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  files: DriveSpreadsheet[];
  currentSpreadsheetId: string | null;
  isLoadingList: boolean;
  onSearchDrive: (query: string) => void;
  onSelectSpreadsheet: (spreadsheetId: string, name?: string) => void;
}

export const SpreadsheetPickerModal: React.FC<SpreadsheetPickerModalProps> = ({
  isOpen,
  onClose,
  files,
  currentSpreadsheetId,
  isLoadingList,
  onSearchDrive,
  onSelectSpreadsheet,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchDrive(searchInput);
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(urlInput);
    if (!id) {
      setUrlError('ไม่พบรหัสสเปรดชีตในลิงก์ที่ระบุ กรุณาวางลิงก์ Google Sheets หรือ Spreadsheet ID ที่ถูกต้อง');
      return;
    }
    setUrlError(null);
    onSelectSpreadsheet(id);
    onClose();
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('th-TH', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="picker-modal-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="picker-modal-title" className="text-base font-semibold text-slate-900">
              เลือกไฟล์ Google Sheets
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ค้นหาจาก Google Drive หรือวางลิงก์ไฟล์ “{TARGET_SPREADSHEET_NAME}”
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Direct URL / ID input */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
          <form onSubmit={handleUrlSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                placeholder="วางลิงก์ Google Sheets (https://docs.google.com/spreadsheets/d/...)"
                className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              เปิดจากลิงก์
            </button>
          </form>
          {urlError && <p className="mt-2 text-xs text-rose-700">{urlError}</p>}
        </div>

        {/* Drive Search */}
        <div className="px-6 pt-4 pb-3">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="ค้นหาชื่อไฟล์ใน Google Drive เช่น Geo Blitz"
                className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <button
              type="submit"
              disabled={isLoadingList}
              className="h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ค้นหา
            </button>
          </form>
        </div>

        {/* File List */}
        <div className="flex-1 overflow-y-auto px-6 pb-5">
          {isLoadingList ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2.5">
              <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
              <span className="text-sm">กำลังค้นหาไฟล์ Google Sheets...</span>
            </div>
          ) : files.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">ไม่พบไฟล์สเปรดชีตที่ตรงกับคำค้นหา</p>
              <p className="text-xs text-slate-500 mt-1">
                ลองล้างคำค้นหาหรือวางลิงก์ Google Sheets โดยตรงในช่องด้านบน
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {files.map((file) => {
                const isSelected = file.id === currentSpreadsheetId;
                return (
                  <li key={file.id} className="bg-white hover:bg-slate-50 transition-colors">
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSpreadsheet(file.id, file.name);
                          onClose();
                        }}
                        className="flex-1 text-left flex items-start gap-3 min-w-0 cursor-pointer"
                      >
                        <FileSpreadsheet
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isSelected ? 'text-teal-700' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {file.name}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                            <span>แก้ไขล่าสุด {formatDate(file.modifiedTime)}</span>
                            {isSelected && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-teal-700 font-medium">กำลังใช้งาน</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          title="เปิดใน Google Sheets"
                          className="w-8 h-8 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
