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

function scoreSpreadsheetMatch(name: string): number {
  const normalized = name.toLowerCase().trim();
  const target = TARGET_SPREADSHEET_NAME.toLowerCase();

  if (normalized === target) return 100;
  let score = 0;
  if (normalized.includes('geo blitz')) score += 60;
  else if (normalized.includes('geoblitz')) score += 55;
  else if (normalized.includes('geo')) score += 20;

  if (normalized.includes('pre-test') || normalized.includes('pretest') || normalized.includes('pre test')) {
    score += 15;
  }
  if (normalized.includes('post-test') || normalized.includes('posttest') || normalized.includes('post test')) {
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

  // Run targeted searches (Geo Blitz & ผลสอบ) + recent spreadsheets list in parallel
  const [geoRes, examRes, recentRes] = await Promise.all([
    fetchGoogleJson<{ files?: DriveSpreadsheet[] }>(
      makeUrl(`${baseFilter} and name contains 'Geo'`, 20),
      accessToken
    ).catch(() => ({ files: [] as DriveSpreadsheet[] })),
    fetchGoogleJson<{ files?: DriveSpreadsheet[] }>(
      makeUrl(`${baseFilter} and name contains 'Pre-Test'`, 20),
      accessToken
    ).catch(() => ({ files: [] as DriveSpreadsheet[] })),
    fetchGoogleJson<{ files?: DriveSpreadsheet[] }>(
      makeUrl(baseFilter, 50),
      accessToken
    ),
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

  // Only read GRID sheets (skip chart-only OBJECT sheets which break values:batchGet)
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

  // Pass bare escaped sheet names so Google Sheets v4 returns all populated cells
  // without EVER throwing "exceeds grid limits" on sheets with <= 26 columns or < 2000 rows!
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
    const rowCount = tab.rows.length;
    const sample = tab.rows
      .map((r) => r.join('|'))
      .join('\n');
    // Fast FNV-1a 32-bit hash for instant diff detection
    let hash = 2166136261;
    for (let i = 0; i < sample.length; i++) {
      hash ^= sample.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `${tab.sheetId}:${rowCount}:${hash >>> 0}`;
  });
  return `${data.spreadsheetId}|${data.title}|${parts.join(',')}`;
}
