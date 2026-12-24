/**
 * ลิงก์ Google Sheets หลักที่แสดงเป็นข้อความพร้อมปุ่มก็อปปี้ไว้ด้านบนของหน้าเว็บ
 * สามารถนำลิงก์ Google Sheets จริง (https://docs.google.com/spreadsheets/d/.../edit) มาใส่ตรงนี้ได้เลย
 */
export const DEFAULT_PRESET_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1nglD14_TQkWqUfBRhAM29wzxx2CypvfU3B-qQ52Nzo4/edit?usp=drivesdk';

const PINNED_SHEET_URL_KEY = 'geo_blitz_pinned_copy_url';

export function getPinnedCopySheetUrl(): string {
  if (DEFAULT_PRESET_SHEET_URL.trim()) {
    return DEFAULT_PRESET_SHEET_URL.trim();
  }
  try {
    return window.localStorage.getItem(PINNED_SHEET_URL_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function savePinnedCopySheetUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) {
      window.localStorage.setItem(PINNED_SHEET_URL_KEY, trimmed);
    } else {
      window.localStorage.removeItem(PINNED_SHEET_URL_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
