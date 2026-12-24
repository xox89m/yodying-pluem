export interface DriveSpreadsheet {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabRaw {
  sheetId: number;
  title: string;
  rows: string[][];
}

export interface SpreadsheetData {
  spreadsheetId: string;
  title: string;
  tabs: SheetTabRaw[];
  fetchedAt: string;
}

export interface ColumnMapping {
  headerRowIndex: number;
  nameCol: number;
  studentIdCol: number;
  gradeCol: number;
  classroomCol: number;
  preScoreCol: number;
  postScoreCol: number;
  singleScoreCol: number;
  testTypeCol: number;
  maxScoreCol: number;
  timeCol: number;
  noteCol: number;
}

export interface StudentRecord {
  id: string;
  sessionId?: string;
  studentCode: string;
  name: string;
  grade: string; // Canonical: "ม.1", "ม.2", "ม.3", etc.
  classroom: string; // e.g., "ม.2/1" or "ม.2"
  sourceTab: string;
  preScore: number | null;
  postScore: number | null;
  maxScore: number;
  gain: number | null; // postScore - preScore
  gainPct: number | null; // (gain / maxScore) * 100
  relativeGainPct: number | null; // ((post - pre) / pre) * 100 when pre > 0
  preTimeSec?: number | null;
  postTimeSec?: number | null;
  preItems?: Array<boolean | null>; // ถูกข้อ 1..N (Pre-Test)
  postItems?: Array<boolean | null>; // ถูกข้อ 1..N (Post-Test)
  status: 'improved' | 'same' | 'declined' | 'incomplete';
  note?: string;
}

export interface ItemAccuracyStat {
  questionLabel: string;
  questionNumber: number;
  preCorrectRate: number;
  postCorrectRate: number;
  preAnswered: number;
  postAnswered: number;
  delta: number;
}

export interface ParsedTabInfo {
  title: string;
  mode: 'paired' | 'long' | 'pre-only' | 'post-only' | 'skipped';
  mapping: ColumnMapping;
  headers: string[];
  rowCount: number;
  detectedStudentCount: number;
  inferredGrade: string | null;
}

export interface ParsedDataset {
  students: StudentRecord[];
  grades: string[];
  classrooms: string[];
  maxScore: number;
  questionCount: number;
  tabInfos: ParsedTabInfo[];
}

export interface GroupStats {
  label: string;
  totalStudents: number;
  pairedStudents: number;
  preCount: number;
  postCount: number;
  preMean: number;
  postMean: number;
  preMedian: number;
  postMedian: number;
  preSD: number;
  postSD: number;
  preMin: number;
  preMax: number;
  postMin: number;
  postMax: number;
  avgGain: number;
  avgGainPctOfMax: number;
  normalizedGain: number; // (postMean - preMean) / (maxScore - preMean)
  improvedCount: number;
  sameCount: number;
  declinedCount: number;
  prePassCount: number;
  postPassCount: number;
  prePassRate: number;
  postPassRate: number;
}

export interface DistributionBin {
  rangeLabel: string;
  min: number;
  max: number;
  preCount: number;
  postCount: number;
}

export type ActiveNavTab = 'overview' | 'grades' | 'students' | 'raw';
