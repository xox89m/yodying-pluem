import { DriveSpreadsheet, SheetTabRaw, SpreadsheetData } from '../types/analytics';

export const TARGET_SPREADSHEET_NAME = 'Geo Blitz - ผลสอบ Pre-Test & Post-Test (ม.1-ม.3)';

export class AuthExpiredError extends Error {
  constructor(message = 'สิทธิ์การเชื่อมต่อหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

export class ApiFetchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiFetchError';
    this.status = status;
  }
}

async function fetchGoogleJson<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new AuthExpiredError();
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiFetchError(detail, res.status);
  }

  return (await res.json()) as T;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function extractGidFromUrl(input: string): string | null {
  const match = input.match(/[?#&]gid=(\d+)/);
  return match?.[1] ?? null;
}

/**
 * RFC 4180 compliant CSV parser supporting Thai text, quoted commas,
 * escaped double quotes, and multiline cells.
 */
export function parseCsvToRows(csvText: string): string[][] {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentCell);
        currentCell = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function hashRows(rows: string[][]): string {
  const sample = rows.map((r) => r.join('|')).join('\n');
  let hash = 2166136261;
  for (let i = 0; i < sample.length; i++) {
    hash ^= sample.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${rows.length}:${hash >>> 0}`;
}

async function fetchPublicCsv(url: string): Promise<string[][]> {
  const res = await fetch(url, { cache: 'no-store' });

  if (!res.ok) {
    throw new ApiFetchError(
      res.status === 401 || res.status === 403
        ? 'ไฟล์ Google Sheets ยังไม่ได้เปิดแชร์แบบสาธารณะ (ทุกคนที่มีลิงก์สามารถดูได้)'
        : `HTTP ${res.status}`,
      res.status
    );
  }

  const text = await res.text();
  const trimmed = text.trim();

  // Google redirects private sheets to an HTML sign-in page
  if (
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html') ||
    trimmed.includes('accounts.google.com/ServiceLogin')
  ) {
    throw new ApiFetchError(
      'ไฟล์นี้ยังไม่ได้เปิดสิทธิ์สาธารณะ กรุณาไปที่ Google Sheets → กด "แชร์" → เปลี่ยนการเข้าถึงทั่วไปเป็น "ทุกคนที่มีลิงก์" (ผู้มีสิทธิ์อ่าน)',
      403
    );
  }

  return parseCsvToRows(text);
}

const COMMON_TAB_PROBES = [
  'ม.1',
  'ม.2',
  'ม.3',
  'M.1',
  'M.2',
  'M.3',
  'Pre-Test',
  'Post-Test',
  'ก่อนเรียน',
  'หลังเรียน',
];

/**
 * Fetches a publicly shared Google Sheet (no login, no API key, works on GitHub Pages)
 * using Google Visualization CSV endpoint with cache busting for real-time updates.
 * Automatically discovers common multi-tab layouts (ม.1, ม.2, ม.3, Pre-Test, Post-Test)
 * or uses explicit user-provided tab names.
 */
export async function fetchPublicSpreadsheetData(
  spreadsheetIdOrUrl: string,
  customTabNames: string[] = []
): Promise<SpreadsheetData> {
  const trimmed = spreadsheetIdOrUrl.trim();
  const ts = Date.now();

  // Support direct "Publish to Web" CSV links (e.g. .../pub?output=csv)
  if (/\/pub\?/.test(trimmed) && trimmed.includes('output=csv')) {
    const sep = trimmed.includes('?') ? '&' : '?';
    const rows = await fetchPublicCsv(`${trimmed}${sep}_ts=${ts}`);
    return {
      spreadsheetId: trimmed,
      title: TARGET_SPREADSHEET_NAME,
      tabs: [{ sheetId: 0, title: 'ข้อมูลหลัก', rows }],
      fetchedAt: new Date().toISOString(),
    };
  }

  const spreadsheetId = extractSpreadsheetId(trimmed);
  if (!spreadsheetId) {
    throw new Error('ลิงก์หรือรหัส Google Sheets ไม่ถูกต้อง');
  }

  const gid = extractGidFromUrl(trimmed);
  const baseUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?tqx=out:csv`;

  const cleanedCustomTabs = customTabNames.map((t) => t.trim()).filter(Boolean);

  // If user explicitly listed tab names, fetch those exact tabs
  if (cleanedCustomTabs.length > 0) {
    const results = await Promise.all(
      cleanedCustomTabs.map(async (tabName, idx) => {
        const rows = await fetchPublicCsv(
          `${baseUrl}&sheet=${encodeURIComponent(tabName)}&_ts=${ts}`
        );
        return { sheetId: idx, title: tabName, rows };
      })
    );

    // Deduplicate tabs that fell back to the same sheet
    const seenHashes = new Set<string>();
    const uniqueTabs: SheetTabRaw[] = [];
    for (const tab of results) {
      const h = hashRows(tab.rows);
      if (!seenHashes.has(h) && tab.rows.length > 0) {
        seenHashes.add(h);
        uniqueTabs.push(tab);
      }
    }

    return {
      spreadsheetId,
      title: TARGET_SPREADSHEET_NAME,
      tabs: uniqueTabs.length > 0 ? uniqueTabs : results,
      fetchedAt: new Date().toISOString(),
    };
  }

  // Default: fetch primary tab (or specific gid from URL)
  const primaryUrl = gid ? `${baseUrl}&gid=${encodeURIComponent(gid)}&_ts=${ts}` : `${baseUrl}&_ts=${ts}`;
  const primaryRows = await fetchPublicCsv(primaryUrl);
  const primaryHash = hashRows(primaryRows);

  const tabs: SheetTabRaw[] = [
    {
      sheetId: gid ? Number(gid) : 0,
      title: 'แท็บหลัก',
      rows: primaryRows,
    },
  ];

  // Probe common Thai middle-school & Pre/Post tab names in parallel if no specific gid was forced
  if (!gid) {
    const seenHashes = new Set<string>([primaryHash]);
    const probeResults = await Promise.all(
      COMMON_TAB_PROBES.map(async (tabName, idx) => {
        try {
          const rows = await fetchPublicCsv(
            `${baseUrl}&sheet=${encodeURIComponent(tabName)}&_ts=${ts}`
          );
          return { sheetId: idx + 1, title: tabName, rows };
        } catch {
          return null;
        }
      })
    );

    const discoveredTabs: SheetTabRaw[] = [];
    let primaryMatchedName: string | null = null;

    for (const item of probeResults) {
      if (!item || item.rows.length === 0) continue;
      const h = hashRows(item.rows);
      if (h === primaryHash) {
        if (!primaryMatchedName) primaryMatchedName = item.title;
        continue;
      }
      if (!seenHashes.has(h)) {
        seenHashes.add(h);
        discoveredTabs.push(item);
      }
    }

    if (primaryMatchedName) {
      tabs[0].title = primaryMatchedName;
    }
    tabs.push(...discoveredTabs);
  }

  return {
    spreadsheetId,
    title: TARGET_SPREADSHEET_NAME,
    tabs,
    fetchedAt: new Date().toISOString(),
  };
}

function scoreSpreadsheetMatch(name: string): number {
  const normalized = name.toLowerCase().trim();
  const target = TARGET_SPREADSHEET_NAME.toLowerCase();

  if (normalized === target) return 100;
  let score = 0;
  if (normalized.includes('geo blitz')) score += 60;
  else if (normalized.includes('geoblitz')) score += 55;
  else if (normalized.includes('geo')) score += 20;

  if (
    normalized.includes('pre-test') ||
    normalized.includes('pretest') ||
    normalized.includes('pre test')
  ) {
    score += 15;
  }
  if (
    normalized.includes('post-test') ||
    normalized.includes('posttest') ||
    normalized.includes('post test')
  ) {
    score += 15;
  }
  if (normalized.includes('ม.1') || normalized.includes('ม.3') || normalized.includes('ผลสอบ')) {
    score += 10;
  }

  return score;
}

export async function listUserSpreadsheets(
  accessToken: string,
  searchQuery?: string
): Promise<{ files: DriveSpreadsheet[]; bestMatch: DriveSpreadsheet | null }> {
  const baseFilter = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";

  const makeUrl = (q: string, pageSize: number) => {
    const params = new URLSearchParams({
      q,
      fields: 'files(id,name,modifiedTime,webViewLink)',
      orderBy: 'modifiedTime desc',
      pageSize: String(pageSize),
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
    });
    return `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
  };

  if (searchQuery && searchQuery.trim()) {
    const safeTerm = searchQuery.trim().replace(/'/g, "\\'");
    const searchRes = await fetchGoogleJson<{ files?: DriveSpreadsheet[] }>(
      makeUrl(`${baseFilter} and name contains '${safeTerm}'`, 40),
      accessToken
    );
    const files = searchRes.files ?? [];
    return { files, bestMatch: files[0] ?? null };
  }

  const [geoRes, examRes, recentRes] = await Promise.all([
    fetchGoogleJson<{ files?: DriveSpreadsheet[] }>(
      makeUrl(`${baseFilter} and name contains 'Geo'`, 20),
      accessToken
    ).catch(() => ({ files: [] as DriveSpreadsheet[] })),
    fetchGoogleJson<{ files?: DriveSpreadsheet[] }>(
      makeUrl(`${baseFilter} and name contains 'Pre-Test'`, 20),
      accessToken
    ).catch(() => ({ files: [] as DriveSpreadsheet[] })),
    fetchGoogleJson<{ files?: DriveSpreadsheet[] }>(makeUrl(baseFilter, 50), accessToken),
  ]);

  const seen = new Map<string, DriveSpreadsheet>();
  for (const file of [
    ...(geoRes.files ?? []),
    ...(examRes.files ?? []),
    ...(recentRes.files ?? []),
  ]) {
    if (!seen.has(file.id)) {
      seen.set(file.id, file);
    }
  }

  const allFiles = Array.from(seen.values());

  let bestMatch: DriveSpreadsheet | null = null;
  let highestScore = 0;
  for (const file of allFiles) {
    const s = scoreSpreadsheetMatch(file.name);
    if (s > highestScore) {
      highestScore = s;
      bestMatch = file;
    }
  }

  allFiles.sort((a, b) => {
    const diff = scoreSpreadsheetMatch(b.name) - scoreSpreadsheetMatch(a.name);
    if (diff !== 0) return diff;
    return (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? '');
  });

  return {
    files: allFiles,
    bestMatch: highestScore >= 35 ? bestMatch : null,
  };
}

interface SheetsMetadataResponse {
  spreadsheetId: string;
  properties: {
    title: string;
  };
  sheets: Array<{
    properties: {
      sheetId: number;
      title: string;
      sheetType?: string;
      hidden?: boolean;
      gridProperties?: {
        rowCount?: number;
        columnCount?: number;
      };
    };
  }>;
}

interface BatchGetResponse {
  spreadsheetId: string;
  valueRanges?: Array<{
    range: string;
    values?: string[][];
  }>;
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export async function fetchSpreadsheetData(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetData> {
  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,sheetType,hidden,gridProperties)`;

  const meta = await fetchGoogleJson<SheetsMetadataResponse>(metaUrl, accessToken);

  const gridSheets = (meta.sheets ?? []).filter(
    (s) => !s.properties.sheetType || s.properties.sheetType === 'GRID'
  );
  const visibleGridSheets = gridSheets.filter((s) => !s.properties.hidden);
  const sheetsToRead = visibleGridSheets.length > 0 ? visibleGridSheets : gridSheets;

  if (sheetsToRead.length === 0) {
    return {
      spreadsheetId: meta.spreadsheetId,
      title: meta.properties.title,
      tabs: [],
      fetchedAt: new Date().toISOString(),
    };
  }

  const params = new URLSearchParams({
    majorDimension: 'ROWS',
    valueRenderOption: 'FORMATTED_VALUE',
  });
  for (const sheet of sheetsToRead) {
    params.append('ranges', escapeSheetTitle(sheet.properties.title));
  }

  const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values:batchGet?${params.toString()}`;

  const batchData = await fetchGoogleJson<BatchGetResponse>(batchUrl, accessToken);
  const valueRanges = batchData.valueRanges ?? [];

  const tabs: SheetTabRaw[] = sheetsToRead.map((sheet, idx) => ({
    sheetId: sheet.properties.sheetId,
    title: sheet.properties.title,
    rows: valueRanges[idx]?.values ?? [],
  }));

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties.title,
    tabs,
    fetchedAt: new Date().toISOString(),
  };
}

export function computeSpreadsheetFingerprint(data: SpreadsheetData): string {
  const parts = data.tabs.map((tab) => {
    return `${tab.sheetId}:${hashRows(tab.rows)}`;
  });
  return `${data.spreadsheetId}|${data.title}|${parts.join(',')}`;
}
