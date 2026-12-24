import {
  ColumnMapping,
  DistributionBin,
  GroupStats,
  ParsedDataset,
  ParsedTabInfo,
  SheetTabRaw,
  StudentRecord,
} from '../types/analytics';

const NAME_KEYWORDS = [
  'ชื่อ-นามสกุล',
  'ชื่อ-สกุล',
  'ชื่อ นามสกุล',
  'ชื่อนักเรียน',
  'ชื่อผู้สอบ',
  'ชื่อผู้เล่น',
  'ผู้เข้าสอบ',
  'ผู้ทำแบบทดสอบ',
  'ผู้เล่น',
  'ชื่อเล่น',
  'นักเรียน',
  'ชื่อ',
  'student name',
  'full name',
  'fullname',
  'player name',
  'player',
  'nickname',
  'username',
  'name',
  'student',
  'email',
  'อีเมล',
];

const ID_KEYWORDS = [
  'รหัสนักเรียน',
  'รหัสประจำตัว',
  'เลขประจำตัว',
  'เลขที่',
  'student id',
  'student_id',
  'code',
  'no.',
  'no',
  'id',
  'ลำดับ',
];

const GRADE_KEYWORDS = [
  'ระดับชั้น',
  'ชั้นเรียน',
  'มัธยม',
  'ชั้น',
  'grade',
  'level',
  'year',
  'class level',
];

const ROOM_KEYWORDS = ['ห้องเรียน', 'ห้อง', 'classroom', 'room', 'section', 'class'];

const PRE_KEYWORDS = [
  'pre-test',
  'pre test',
  'pretest',
  'คะแนนก่อนเรียน',
  'คะแนน pre',
  'ก่อนเรียน',
  'ก่อนสอบ',
  'สอบก่อน',
  'คะแนนก่อน',
  'สอบครั้งที่ 1',
  'ครั้งที่ 1',
  'รอบที่ 1',
  'pre score',
  'pre_score',
  'before',
  'test 1',
  'pre',
  'ก่อน',
];

const POST_KEYWORDS = [
  'post-test',
  'post test',
  'posttest',
  'คะแนนหลังเรียน',
  'คะแนน post',
  'หลังเรียน',
  'หลังสอบ',
  'สอบหลัง',
  'คะแนนหลัง',
  'สอบครั้งที่ 2',
  'ครั้งที่ 2',
  'รอบที่ 2',
  'post score',
  'post_score',
  'after',
  'test 2',
  'post',
  'หลัง',
];

const TEST_TYPE_KEYWORDS = [
  'ประเภทการสอบ',
  'ประเภทแบบทดสอบ',
  'แบบทดสอบ',
  'ประเภท',
  'รอบการสอบ',
  'ช่วงการสอบ',
  'test type',
  'exam type',
  'round',
  'phase',
  'type',
  'mode',
];

const SCORE_KEYWORDS = ['คะแนนที่ได้', 'ผลคะแนน', 'คะแนนรวม', 'คะแนน', 'score', 'point', 'total', 'mark'];

const MAX_SCORE_KEYWORDS = ['คะแนนเต็ม', 'เต็ม', 'max score', 'full score', 'total score', 'max'];

const NOTE_KEYWORDS = ['หมายเหตุ', 'บันทึก', 'ข้อเสนอแนะ', 'สถานะ', 'note', 'remark', 'comment'];

const SKIP_ROW_PREFIXES = [
  'รวม',
  'เฉลี่ย',
  'ค่าเฉลี่ย',
  'ผลรวม',
  'สรุป',
  'total',
  'average',
  'mean',
  'summary',
  'sd',
  's.d.',
  'ส่วนเบี่ยงเบน',
  'สูงสุด',
  'ต่ำสุด',
  'max',
  'min',
  'median',
  'มัธยฐาน',
];

export function normalizeGradeLabel(raw: string): { grade: string; classroom: string } {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { grade: 'ไม่ระบุระดับชั้น', classroom: 'ไม่ระบุ' };
  }

  const thaiRoomMatch = cleaned.match(
    /(?:มัธยม(?:ศึกษาปีที่)?\s*|ม\.?\s*|m\.?\s*)([1-6])(?:\s*[/\-.]\s*(\d+))?/i
  );
  if (thaiRoomMatch) {
    const level = thaiRoomMatch[1];
    const room = thaiRoomMatch[2];
    const grade = `ม.${level}`;
    const classroom = room ? `ม.${level}/${room}` : grade;
    return { grade, classroom };
  }

  const slashRoomMatch = cleaned.match(/^([1-3])\s*\/\s*(\d+)$/);
  if (slashRoomMatch) {
    const level = slashRoomMatch[1];
    const room = slashRoomMatch[2];
    return { grade: `ม.${level}`, classroom: `ม.${level}/${room}` };
  }

  const enGradeMatch = cleaned.match(/(?:grade|gr\.?)\s*(7|8|9)/i);
  if (enGradeMatch) {
    const map: Record<string, string> = { '7': 'ม.1', '8': 'ม.2', '9': 'ม.3' };
    const grade = map[enGradeMatch[1]] ?? cleaned;
    return { grade, classroom: grade };
  }

  if (/^[1-3]$/.test(cleaned)) {
    return { grade: `ม.${cleaned}`, classroom: `ม.${cleaned}` };
  }

  return { grade: cleaned, classroom: cleaned };
}

export function inferGradeFromTabTitle(title: string): string | null {
  const match = title.match(/(?:มัธยม(?:ศึกษาปีที่)?\s*|ม\.?\s*|m\.?\s*)([1-6])/i);
  if (match) {
    return `ม.${match[1]}`;
  }
  return null;
}

export function inferTabTestMode(title: string): 'pre-only' | 'post-only' | null {
  const lower = title.toLowerCase();
  const hasPre =
    lower.includes('pre-test') ||
    lower.includes('pre test') ||
    lower.includes('pretest') ||
    lower.includes('ก่อนเรียน') ||
    /\bpre\b/.test(lower);
  const hasPost =
    lower.includes('post-test') ||
    lower.includes('post test') ||
    lower.includes('posttest') ||
    lower.includes('หลังเรียน') ||
    /\bpost\b/.test(lower);

  if (hasPre && !hasPost) return 'pre-only';
  if (hasPost && !hasPre) return 'post-only';
  return null;
}

export function parseScoreCell(raw: string | undefined): {
  value: number | null;
  detectedMax: number | null;
} {
  if (!raw) return { value: null, detectedMax: null };
  const cleaned = raw.trim().replace(/,/g, '');
  if (
    !cleaned ||
    cleaned === '-' ||
    cleaned === 'N/A' ||
    cleaned === 'n/a' ||
    cleaned === 'ขาดสอบ' ||
    cleaned === 'ยังไม่สอบ'
  ) {
    return { value: null, detectedMax: null };
  }

  // Pattern: "18 / 20" or "18/20 คะแนน"
  const fractionMatch = cleaned.match(
    /^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)(?:\s*(?:คะแนน|pts?|points?))?$/i
  );
  if (fractionMatch) {
    const val = Number(fractionMatch[1]);
    const max = Number(fractionMatch[2]);
    if (Number.isFinite(val) && Number.isFinite(max) && max > 0) {
      return { value: val, detectedMax: max };
    }
  }

  // Pattern: "85%" or "85.5 %"
  const pctMatch = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*%$/);
  if (pctMatch) {
    const val = Number(pctMatch[1]);
    if (Number.isFinite(val)) {
      return { value: val, detectedMax: 100 };
    }
  }

  // Pattern: plain number or number with "คะแนน" / "pts"
  const numMatch = cleaned.match(/^(-?\d+(?:\.\d+)?)(?:\s*(?:คะแนน|pts?|points?))?$/i);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (Number.isFinite(val)) {
      return { value: val, detectedMax: null };
    }
  }

  return { value: null, detectedMax: null };
}

function extractMaxFromHeader(header: string): number | null {
  const match = header.match(/[(/\[]\s*(?:เต็ม\s*)?(\d+(?:\.\d+)?)\s*(?:คะแนน)?\s*[)\]]?/);
  if (match) {
    const num = Number(match[1]);
    if (Number.isFinite(num) && num >= 5 && num <= 1000) {
      return num;
    }
  }
  return null;
}

function matchHeaderScore(cell: string, keywords: string[]): number {
  const lower = cell.toLowerCase().trim();
  if (!lower) return 0;

  const isDiffCol =
    lower.includes('ผลต่าง') ||
    lower.includes('พัฒนาการ') ||
    lower.includes('เปลี่ยนแปลง') ||
    lower.includes('เพิ่ม') ||
    lower.includes('diff') ||
    lower.includes('gain') ||
    lower.includes('delta') ||
    lower.includes('change');

  const isPctCol = lower.includes('ร้อยละ') || lower.includes('%') || lower.includes('percent');

  if (
    isDiffCol &&
    (keywords === PRE_KEYWORDS || keywords === POST_KEYWORDS || keywords === SCORE_KEYWORDS)
  ) {
    return 0;
  }

  let best = 0;
  for (let i = 0; i < keywords.length; i++) {
    const kw = keywords[i].toLowerCase();
    if (lower === kw) {
      best = Math.max(best, 100 - i);
    } else if (lower.includes(kw)) {
      if (kw.length <= 4 && /^[a-z]+$/.test(kw)) {
        const regex = new RegExp(`(^|[^a-z])${kw}([^a-z]|$)`, 'i');
        if (!regex.test(lower)) continue;
      }
      best = Math.max(best, 72 - i);
    }
  }

  // Prefer raw score columns over percentage columns, without rejecting % columns outright
  if (
    best > 0 &&
    isPctCol &&
    (keywords === PRE_KEYWORDS || keywords === POST_KEYWORDS || keywords === SCORE_KEYWORDS)
  ) {
    best = Math.max(10, best - 30);
  }

  return best;
}

function isSummaryOrEmptyTab(title: string): boolean {
  const lower = title.toLowerCase().trim();
  return (
    lower === 'summary' ||
    lower === 'dashboard' ||
    lower === 'chart' ||
    lower === 'charts' ||
    lower === 'กราฟ' ||
    lower.startsWith('สรุปภาพรวม') ||
    lower.startsWith('สรุปผลรวม')
  );
}

export function detectColumnMapping(rows: string[][]): ColumnMapping {
  let bestHeaderRow = 0;
  let bestRowScore = -1;

  const scanLimit = Math.min(rows.length, 10);
  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r] ?? [];
    let rowScore = 0;
    for (const cell of row) {
      if (!cell || !cell.trim()) continue;
      if (matchHeaderScore(cell, NAME_KEYWORDS) > 0) rowScore += 3;
      if (matchHeaderScore(cell, PRE_KEYWORDS) > 0) rowScore += 4;
      if (matchHeaderScore(cell, POST_KEYWORDS) > 0) rowScore += 4;
      if (matchHeaderScore(cell, GRADE_KEYWORDS) > 0) rowScore += 2;
      if (matchHeaderScore(cell, SCORE_KEYWORDS) > 0) rowScore += 2;
      if (matchHeaderScore(cell, ID_KEYWORDS) > 0) rowScore += 1;
    }
    if (rowScore > bestRowScore) {
      bestRowScore = rowScore;
      bestHeaderRow = r;
    }
  }

  const headerRow = rows[bestHeaderRow] ?? [];
  const usedCols = new Set<number>();

  const pickBestCol = (keywords: string[], allowUsed = false): number => {
    let bestIdx = -1;
    let bestVal = 0;
    headerRow.forEach((cell, idx) => {
      if (!allowUsed && usedCols.has(idx)) return;
      const s = matchHeaderScore(cell ?? '', keywords);
      if (s > bestVal) {
        bestVal = s;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0) usedCols.add(bestIdx);
    return bestIdx;
  };

  let preScoreCol = pickBestCol(PRE_KEYWORDS);
  let postScoreCol = pickBestCol(POST_KEYWORDS);
  let nameCol = pickBestCol(NAME_KEYWORDS);
  let gradeCol = pickBestCol(GRADE_KEYWORDS);
  const classroomCol = pickBestCol(ROOM_KEYWORDS);
  const studentIdCol = pickBestCol(ID_KEYWORDS);
  const testTypeCol = pickBestCol(TEST_TYPE_KEYWORDS);
  const maxScoreCol = pickBestCol(MAX_SCORE_KEYWORDS);
  let singleScoreCol = preScoreCol === -1 && postScoreCol === -1 ? pickBestCol(SCORE_KEYWORDS) : -1;
  const noteCol = pickBestCol(NOTE_KEYWORDS);

  // Smart content-based fallback if headers were non-standard
  const sampleRows = rows.slice(bestHeaderRow + 1, bestHeaderRow + 21);
  if (sampleRows.length > 0) {
    const colCount = Math.max(headerRow.length, ...sampleRows.map((r) => r.length));

    // Fallback for grade column by inspecting values like ม.1, ม.2, ม.3
    if (gradeCol === -1) {
      for (let c = 0; c < colCount; c++) {
        if (usedCols.has(c)) continue;
        let gradeHits = 0;
        for (const r of sampleRows) {
          const val = (r[c] ?? '').trim();
          if (/^(?:ม\.?\s*[1-6]|m\.?\s*[1-6]|มัธยม)/i.test(val)) gradeHits++;
        }
        if (gradeHits >= Math.max(2, sampleRows.length * 0.4)) {
          gradeCol = c;
          usedCols.add(c);
          break;
        }
      }
    }

    // Fallback for name column: pick first text-heavy column that isn't timestamp/numeric/grade
    if (nameCol === -1) {
      for (let c = 0; c < colCount; c++) {
        if (usedCols.has(c)) continue;
        let textHits = 0;
        for (const r of sampleRows) {
          const val = (r[c] ?? '').trim();
          if (!val) continue;
          const isNumeric = parseScoreCell(val).value !== null;
          const isDateLike = /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/.test(val);
          if (!isNumeric && !isDateLike && val.length >= 2) {
            textHits++;
          }
        }
        if (textHits >= Math.max(2, sampleRows.length * 0.5)) {
          nameCol = c;
          usedCols.add(c);
          break;
        }
      }
    }

    // Fallback for numeric score columns if no Pre/Post/Score columns matched headers
    if (preScoreCol === -1 && postScoreCol === -1 && singleScoreCol === -1) {
      const numericCols: number[] = [];
      for (let c = 0; c < colCount; c++) {
        if (usedCols.has(c)) continue;
        let scoreHits = 0;
        let sequentialHits = 0;
        let prevVal: number | null = null;
        for (const r of sampleRows) {
          const parsed = parseScoreCell(r[c]);
          if (parsed.value !== null && parsed.value >= 0 && parsed.value <= 1000) {
            scoreHits++;
            if (prevVal !== null && parsed.value === prevVal + 1) sequentialHits++;
            prevVal = parsed.value;
          }
        }
        // Skip 1,2,3,4... index columns
        const looksLikeRowNumber = scoreHits >= 3 && sequentialHits >= scoreHits - 2;
        if (scoreHits >= Math.max(2, sampleRows.length * 0.4) && !looksLikeRowNumber) {
          numericCols.push(c);
        }
      }
      if (numericCols.length >= 2) {
        preScoreCol = numericCols[0];
        postScoreCol = numericCols[1];
      } else if (numericCols.length === 1) {
        singleScoreCol = numericCols[0];
      }
    }
  }

  return {
    headerRowIndex: bestHeaderRow,
    nameCol,
    studentIdCol,
    gradeCol,
    classroomCol,
    preScoreCol,
    postScoreCol,
    singleScoreCol,
    testTypeCol,
    maxScoreCol,
    noteCol,
  };
}

function isAggregateRow(name: string, idText: string): boolean {
  const combined = `${name} ${idText}`.toLowerCase().trim();
  if (!combined) return true;
  return SKIP_ROW_PREFIXES.some(
    (prefix) =>
      name.toLowerCase().trim() === prefix ||
      name.toLowerCase().trim().startsWith(`${prefix} `) ||
      idText.toLowerCase().trim() === prefix
  );
}

function classifyTestType(raw: string): 'pre' | 'post' | null {
  const lower = raw.toLowerCase().trim();
  if (!lower) return null;
  if (lower.includes('pre') || lower.includes('ก่อน') || lower.includes('ครั้งที่ 1')) return 'pre';
  if (lower.includes('post') || lower.includes('หลัง') || lower.includes('ครั้งที่ 2')) return 'post';
  return null;
}

function inferDefaultMaxScore(observedScores: number[], detectedMaxes: number[]): number {
  if (detectedMaxes.length > 0) {
    const counts = new Map<number, number>();
    for (const m of detectedMaxes) {
      counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    let topMax = detectedMaxes[0];
    let topCount = 0;
    for (const [val, cnt] of counts.entries()) {
      if (cnt > topCount) {
        topCount = cnt;
        topMax = val;
      }
    }
    return topMax;
  }

  const maxObserved = observedScores.reduce((acc, v) => Math.max(acc, v), 0);
  if (maxObserved <= 10) return 10;
  if (maxObserved <= 15) return 15;
  if (maxObserved <= 20) return 20;
  if (maxObserved <= 25) return 25;
  if (maxObserved <= 30) return 30;
  if (maxObserved <= 40) return 40;
  if (maxObserved <= 50) return 50;
  if (maxObserved <= 100) return 100;
  return Math.ceil(maxObserved / 10) * 10;
}

export function sortGradeLabels(grades: string[]): string[] {
  return [...grades].sort((a, b) => {
    const numA = a.match(/\d+/)?.[0];
    const numB = b.match(/\d+/)?.[0];
    if (numA && numB) return Number(numA) - Number(numB);
    if (a.includes('ไม่ระบุ')) return 1;
    if (b.includes('ไม่ระบุ')) return -1;
    return a.localeCompare(b, 'th');
  });
}

export function parseSpreadsheetTabs(
  tabs: SheetTabRaw[],
  selectedTabTitle: string | 'ALL',
  mappingOverrides: Record<string, Partial<ColumnMapping>> = {},
  customMaxScore?: number | null
): ParsedDataset {
  const activeTabs =
    selectedTabTitle === 'ALL' ? tabs : tabs.filter((t) => t.title === selectedTabTitle);

  const tabInfos: ParsedTabInfo[] = [];
  const rawRecords: Array<{
    key: string;
    studentCode: string;
    name: string;
    grade: string;
    classroom: string;
    sourceTab: string;
    preScore: number | null;
    postScore: number | null;
    rowMaxScore: number | null;
    note?: string;
  }> = [];

  const allObservedScores: number[] = [];
  const allDetectedMaxes: number[] = [];

  const nonSummaryTabs = activeTabs.filter((t) => !isSummaryOrEmptyTab(t.title));

  for (const tab of activeTabs) {
    const inferredGrade = inferGradeFromTabTitle(tab.title);
    const inferredMode = inferTabTestMode(tab.title);

    if (selectedTabTitle === 'ALL' && nonSummaryTabs.length > 0 && isSummaryOrEmptyTab(tab.title)) {
      tabInfos.push({
        title: tab.title,
        mode: 'skipped',
        mapping: detectColumnMapping(tab.rows),
        headers: tab.rows[0] ?? [],
        rowCount: tab.rows.length,
        detectedStudentCount: 0,
        inferredGrade,
      });
      continue;
    }

    const baseMapping = detectColumnMapping(tab.rows);
    const override = mappingOverrides[tab.title] ?? {};
    const mapping: ColumnMapping = { ...baseMapping, ...override };
    const headers = tab.rows[mapping.headerRowIndex] ?? [];

    if (mapping.preScoreCol >= 0) {
      const m = extractMaxFromHeader(headers[mapping.preScoreCol] ?? '');
      if (m) allDetectedMaxes.push(m);
    }
    if (mapping.postScoreCol >= 0) {
      const m = extractMaxFromHeader(headers[mapping.postScoreCol] ?? '');
      if (m) allDetectedMaxes.push(m);
    }
    if (mapping.singleScoreCol >= 0) {
      const m = extractMaxFromHeader(headers[mapping.singleScoreCol] ?? '');
      if (m) allDetectedMaxes.push(m);
    }

    let mode: ParsedTabInfo['mode'] = 'skipped';
    if (mapping.preScoreCol >= 0 && mapping.postScoreCol >= 0) {
      mode = 'paired';
    } else if (mapping.preScoreCol >= 0 && mapping.postScoreCol === -1) {
      mode = 'pre-only';
    } else if (mapping.postScoreCol >= 0 && mapping.preScoreCol === -1) {
      mode = 'post-only';
    } else if (mapping.singleScoreCol >= 0 && mapping.testTypeCol >= 0) {
      mode = 'long';
    } else if (mapping.singleScoreCol >= 0 && inferredMode) {
      mode = inferredMode;
    } else if (mapping.nameCol >= 0 && mapping.singleScoreCol >= 0) {
      mode = 'paired';
    }

    let detectedStudentCount = 0;

    if (mode !== 'skipped') {
      for (let r = mapping.headerRowIndex + 1; r < tab.rows.length; r++) {
        const row = tab.rows[r] ?? [];
        if (row.every((c) => !c || !c.trim())) continue;

        const rawName = mapping.nameCol >= 0 ? (row[mapping.nameCol] ?? '').trim() : '';
        const rawId = mapping.studentIdCol >= 0 ? (row[mapping.studentIdCol] ?? '').trim() : '';

        if (!rawName && !rawId) continue;
        if (isAggregateRow(rawName, rawId)) continue;

        const displayName = rawName || `นักเรียน #${rawId}`;
        const rawGradeCell = mapping.gradeCol >= 0 ? (row[mapping.gradeCol] ?? '').trim() : '';
        const rawRoomCell = mapping.classroomCol >= 0 ? (row[mapping.classroomCol] ?? '').trim() : '';

        let grade = inferredGrade ?? 'ไม่ระบุระดับชั้น';
        let classroom = inferredGrade ?? 'ไม่ระบุ';

        if (rawGradeCell) {
          const norm = normalizeGradeLabel(rawGradeCell);
          grade = norm.grade;
          classroom = norm.classroom;
        }

        if (rawRoomCell) {
          const roomNorm = normalizeGradeLabel(rawRoomCell);
          if (rawRoomCell.includes('/') || rawRoomCell.includes('ม.')) {
            classroom = roomNorm.classroom;
            if (grade === 'ไม่ระบุระดับชั้น' && roomNorm.grade !== 'ไม่ระบุระดับชั้น') {
              grade = roomNorm.grade;
            }
          } else if (grade !== 'ไม่ระบุระดับชั้น' && /^\d+$/.test(rawRoomCell)) {
            classroom = `${grade}/${rawRoomCell}`;
          } else {
            classroom = `${grade} ${rawRoomCell}`.trim();
          }
        }

        let preScore: number | null = null;
        let postScore: number | null = null;
        let rowMaxScore: number | null = null;

        if (mapping.maxScoreCol >= 0) {
          const parsedMax = parseScoreCell(row[mapping.maxScoreCol]);
          if (parsedMax.value && parsedMax.value > 0) {
            rowMaxScore = parsedMax.value;
            allDetectedMaxes.push(parsedMax.value);
          }
        }

        if (mode === 'paired') {
          if (mapping.preScoreCol >= 0) {
            const p = parseScoreCell(row[mapping.preScoreCol]);
            preScore = p.value;
            if (p.detectedMax) {
              rowMaxScore = rowMaxScore ?? p.detectedMax;
              allDetectedMaxes.push(p.detectedMax);
            }
          }
          if (mapping.postScoreCol >= 0) {
            const p = parseScoreCell(row[mapping.postScoreCol]);
            postScore = p.value;
            if (p.detectedMax) {
              rowMaxScore = rowMaxScore ?? p.detectedMax;
              allDetectedMaxes.push(p.detectedMax);
            }
          }
          if (
            mapping.preScoreCol === -1 &&
            mapping.postScoreCol === -1 &&
            mapping.singleScoreCol >= 0
          ) {
            const p = parseScoreCell(row[mapping.singleScoreCol]);
            postScore = p.value;
            if (p.detectedMax) {
              rowMaxScore = rowMaxScore ?? p.detectedMax;
              allDetectedMaxes.push(p.detectedMax);
            }
          }
        } else if (mode === 'long') {
          const p = parseScoreCell(row[mapping.singleScoreCol]);
          const testType = classifyTestType(row[mapping.testTypeCol] ?? '');
          if (p.detectedMax) {
            rowMaxScore = rowMaxScore ?? p.detectedMax;
            allDetectedMaxes.push(p.detectedMax);
          }
          if (testType === 'pre') preScore = p.value;
          else if (testType === 'post') postScore = p.value;
        } else if (mode === 'pre-only') {
          const colIdx = mapping.preScoreCol >= 0 ? mapping.preScoreCol : mapping.singleScoreCol;
          const p = parseScoreCell(row[colIdx]);
          preScore = p.value;
          if (p.detectedMax) {
            rowMaxScore = rowMaxScore ?? p.detectedMax;
            allDetectedMaxes.push(p.detectedMax);
          }
        } else if (mode === 'post-only') {
          const colIdx = mapping.postScoreCol >= 0 ? mapping.postScoreCol : mapping.singleScoreCol;
          const p = parseScoreCell(row[colIdx]);
          postScore = p.value;
          if (p.detectedMax) {
            rowMaxScore = rowMaxScore ?? p.detectedMax;
            allDetectedMaxes.push(p.detectedMax);
          }
        }

        if (preScore === null && postScore === null) continue;

        if (preScore !== null) allObservedScores.push(preScore);
        if (postScore !== null) allObservedScores.push(postScore);

        const note = mapping.noteCol >= 0 ? (row[mapping.noteCol] ?? '').trim() : undefined;
        const mergeKey = `${displayName.toLowerCase().replace(/\s+/g, ' ')}|${grade}`;

        // Only keep rows separate when a paired row ALREADY has both Pre & Post scores;
        // single-side rows always share mergeKey so separate Pre/Post tabs or rows pair cleanly!
        const hasBothScoresOnRow = preScore !== null && postScore !== null;
        const recordKey =
          mode === 'paired' && hasBothScoresOnRow ? `${tab.title}|${r}|${mergeKey}` : mergeKey;

        rawRecords.push({
          key: recordKey,
          studentCode: rawId || String(detectedStudentCount + 1),
          name: displayName,
          grade,
          classroom,
          sourceTab: tab.title,
          preScore,
          postScore,
          rowMaxScore,
          note: note || undefined,
        });

        detectedStudentCount++;
      }
    }

    tabInfos.push({
      title: tab.title,
      mode,
      mapping,
      headers,
      rowCount: tab.rows.length,
      detectedStudentCount,
      inferredGrade,
    });
  }

  // Merge records sharing the same key (critical for long format or separate Pre-Test & Post-Test tabs!)
  const mergedMap = new Map<string, (typeof rawRecords)[number]>();
  for (const rec of rawRecords) {
    const existing = mergedMap.get(rec.key);
    if (!existing) {
      mergedMap.set(rec.key, { ...rec });
    } else {
      if (rec.preScore !== null) existing.preScore = rec.preScore;
      if (rec.postScore !== null) existing.postScore = rec.postScore;
      if (rec.rowMaxScore !== null && existing.rowMaxScore === null) {
        existing.rowMaxScore = rec.rowMaxScore;
      }
      if (rec.classroom !== rec.grade && existing.classroom === existing.grade) {
        existing.classroom = rec.classroom;
      }
      if (rec.note && !existing.note) existing.note = rec.note;
    }
  }

  const globalMaxScore =
    customMaxScore && customMaxScore > 0
      ? customMaxScore
      : inferDefaultMaxScore(allObservedScores, allDetectedMaxes);

  const students: StudentRecord[] = [];
  let idx = 1;
  for (const item of mergedMap.values()) {
    const maxScore =
      customMaxScore && customMaxScore > 0 ? customMaxScore : item.rowMaxScore ?? globalMaxScore;
    const hasBoth = item.preScore !== null && item.postScore !== null;
    const gain = hasBoth ? Number((item.postScore! - item.preScore!).toFixed(2)) : null;
    const gainPct =
      gain !== null && maxScore > 0 ? Number(((gain / maxScore) * 100).toFixed(1)) : null;
    const relativeGainPct =
      gain !== null && item.preScore !== null && item.preScore > 0
        ? Number(((gain / item.preScore) * 100).toFixed(1))
        : null;

    let status: StudentRecord['status'] = 'incomplete';
    if (gain !== null) {
      if (gain > 0) status = 'improved';
      else if (gain < 0) status = 'declined';
      else status = 'same';
    }

    students.push({
      id: `stu-${idx++}`,
      studentCode: item.studentCode,
      name: item.name,
      grade: item.grade,
      classroom: item.classroom,
      sourceTab: item.sourceTab,
      preScore: item.preScore,
      postScore: item.postScore,
      maxScore,
      gain,
      gainPct,
      relativeGainPct,
      status,
      note: item.note,
    });
  }

  const gradeSet = new Set<string>();
  const roomSet = new Set<string>();
  for (const s of students) {
    gradeSet.add(s.grade);
    roomSet.add(s.classroom);
  }

  return {
    students,
    grades: sortGradeLabels(Array.from(gradeSet)),
    classrooms: sortGradeLabels(Array.from(roomSet)),
    maxScore: globalMaxScore,
    tabInfos,
  };
}

function calcMean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function calcMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function calcSD(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length;
  return Math.sqrt(variance);
}

export function computeGroupStats(
  label: string,
  students: StudentRecord[],
  maxScore: number,
  passThresholdPct = 50
): GroupStats {
  const preScores = students.map((s) => s.preScore).filter((v): v is number => v !== null);
  const postScores = students.map((s) => s.postScore).filter((v): v is number => v !== null);
  const paired = students.filter((s) => s.preScore !== null && s.postScore !== null);

  const preMean = calcMean(preScores);
  const postMean = calcMean(postScores);
  const preMedian = calcMedian(preScores);
  const postMedian = calcMedian(postScores);
  const preSD = calcSD(preScores, preMean);
  const postSD = calcSD(postScores, postMean);

  const preMin = preScores.length > 0 ? Math.min(...preScores) : 0;
  const preMax = preScores.length > 0 ? Math.max(...preScores) : 0;
  const postMin = postScores.length > 0 ? Math.min(...postScores) : 0;
  const postMax = postScores.length > 0 ? Math.max(...postScores) : 0;

  const gains = paired.map((s) => s.gain!);
  const avgGain = gains.length > 0 ? calcMean(gains) : postMean - preMean;
  const avgGainPctOfMax = maxScore > 0 ? (avgGain / maxScore) * 100 : 0;

  const denom = maxScore - preMean;
  const normalizedGain = denom > 0 ? ((postMean - preMean) / denom) * 100 : 0;

  const improvedCount = paired.filter((s) => s.status === 'improved').length;
  const sameCount = paired.filter((s) => s.status === 'same').length;
  const declinedCount = paired.filter((s) => s.status === 'declined').length;

  const passCutoff = (passThresholdPct / 100) * maxScore;
  const prePassCount = preScores.filter((v) => v >= passCutoff).length;
  const postPassCount = postScores.filter((v) => v >= passCutoff).length;

  return {
    label,
    totalStudents: students.length,
    pairedStudents: paired.length,
    preCount: preScores.length,
    postCount: postScores.length,
    preMean: Number(preMean.toFixed(2)),
    postMean: Number(postMean.toFixed(2)),
    preMedian: Number(preMedian.toFixed(2)),
    postMedian: Number(postMedian.toFixed(2)),
    preSD: Number(preSD.toFixed(2)),
    postSD: Number(postSD.toFixed(2)),
    preMin,
    preMax,
    postMin,
    postMax,
    avgGain: Number(avgGain.toFixed(2)),
    avgGainPctOfMax: Number(avgGainPctOfMax.toFixed(1)),
    normalizedGain: Number(normalizedGain.toFixed(1)),
    improvedCount,
    sameCount,
    declinedCount,
    prePassCount,
    postPassCount,
    prePassRate:
      preScores.length > 0 ? Number(((prePassCount / preScores.length) * 100).toFixed(1)) : 0,
    postPassRate:
      postScores.length > 0 ? Number(((postPassCount / postScores.length) * 100).toFixed(1)) : 0,
  };
}

export function computeScoreDistribution(
  students: StudentRecord[],
  maxScore: number
): DistributionBin[] {
  const binCount = 5;
  const safeMax = maxScore > 0 ? maxScore : 20;
  const step = safeMax / binCount;

  const bins: DistributionBin[] = Array.from({ length: binCount }, (_, idx) => {
    const min = Number((idx * step).toFixed(1));
    const max = Number(((idx + 1) * step).toFixed(1));
    const displayMin = idx === 0 ? 0 : Number((min + (safeMax >= 20 ? 0.1 : 0.01)).toFixed(1));
    const isIntegerStep = Number.isInteger(step);
    const label = isIntegerStep
      ? `${idx === 0 ? 0 : idx * step + 1}–${(idx + 1) * step}`
      : `${idx === 0 ? 0 : displayMin}–${max}`;

    return {
      rangeLabel: label,
      min,
      max,
      preCount: 0,
      postCount: 0,
    };
  });

  const placeInBin = (score: number, field: 'preCount' | 'postCount') => {
    const clamped = Math.max(0, Math.min(score, safeMax));
    let idx = Math.floor(clamped / step);
    if (clamped > 0 && clamped % step === 0 && idx > 0) {
      idx = idx - 1;
    }
    idx = Math.max(0, Math.min(binCount - 1, idx));
    bins[idx][field] += 1;
  };

  for (const s of students) {
    if (s.preScore !== null) placeInBin(s.preScore, 'preCount');
    if (s.postScore !== null) placeInBin(s.postScore, 'postCount');
  }

  return bins;
}

export function exportStudentsToCsv(students: StudentRecord[], filename: string) {
  const headers = [
    'รหัส/เลขที่',
    'ชื่อ-สกุล',
    'ระดับชั้น',
    'ห้องเรียน',
    'Pre-Test',
    'Post-Test',
    'คะแนนเต็ม',
    'พัฒนาการ (คะแนน)',
    'พัฒนาการ (% ของคะแนนเต็ม)',
    'สถานะ',
    'แท็บข้อมูล',
  ];

  const statusLabels: Record<StudentRecord['status'], string> = {
    improved: 'พัฒนาขึ้น',
    same: 'คงที่',
    declined: 'ลดลง',
    incomplete: 'ข้อมูลไม่ครบ',
  };

  const escapeCsv = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCsv).join(','),
    ...students.map((s) =>
      [
        s.studentCode,
        s.name,
        s.grade,
        s.classroom,
        s.preScore ?? '',
        s.postScore ?? '',
        s.maxScore,
        s.gain ?? '',
        s.gainPct !== null ? `${s.gainPct}%` : '',
        statusLabels[s.status],
        s.sourceTab,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
