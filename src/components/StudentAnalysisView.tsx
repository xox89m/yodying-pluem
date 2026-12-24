import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  BarChart,
  Bar,
  Legend,
  Cell,
} from 'recharts';
import { Search, ArrowUpRight, ArrowDownRight, Minus, Download } from 'lucide-react';
import { GroupStats, StudentRecord } from '../types/analytics';
import { exportStudentsToCsv } from '../utils/sheetParser';

interface StudentAnalysisViewProps {
  students: StudentRecord[];
  grades: string[];
  overallStats: GroupStats;
  gradeStatsMap: Map<string, GroupStats>;
  maxScore: number;
  selectedStudentId: string | null;
  onSelectStudentId: (id: string) => void;
}

type StatusFilter = 'all' | 'improved' | 'same' | 'declined';
type SortOption = 'gain-desc' | 'post-desc' | 'pre-desc' | 'name-asc' | 'grade-asc';

export const StudentAnalysisView: React.FC<StudentAnalysisViewProps> = ({
  students,
  grades,
  overallStats,
  gradeStatsMap,
  maxScore,
  selectedStudentId,
  onSelectStudentId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('gain-desc');

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = students.filter((s) => {
      if (gradeFilter !== 'ALL' && s.grade !== gradeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.studentCode} ${s.classroom} ${s.grade}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'gain-desc':
          return (b.gain ?? -999) - (a.gain ?? -999);
        case 'post-desc':
          return (b.postScore ?? -999) - (a.postScore ?? -999);
        case 'pre-desc':
          return (b.preScore ?? -999) - (a.preScore ?? -999);
        case 'name-asc':
          return a.name.localeCompare(b.name, 'th');
        case 'grade-asc':
          return (
            a.classroom.localeCompare(b.classroom, 'th') || a.name.localeCompare(b.name, 'th')
          );
        default:
          return 0;
      }
    });
  }, [students, searchQuery, gradeFilter, statusFilter, sortBy]);

  const activeStudent = useMemo(() => {
    if (selectedStudentId) {
      const found = students.find((s) => s.id === selectedStudentId);
      if (found) return found;
    }
    return filteredStudents[0] ?? students[0] ?? null;
  }, [selectedStudentId, students, filteredStudents]);

  const scatterData = useMemo(() => {
    return filteredStudents
      .filter((s) => s.preScore !== null && s.postScore !== null)
      .map((s) => ({
        id: s.id,
        name: s.name,
        classroom: s.classroom,
        x: s.preScore!,
        y: s.postScore!,
        gain: s.gain!,
        status: s.status,
      }));
  }, [filteredStudents]);

  // Individual ranking & benchmark data
  const activeStudentDetails = useMemo(() => {
    if (!activeStudent) return null;
    const sameGradePeers = students.filter(
      (s) => s.grade === activeStudent.grade && s.postScore !== null
    );
    const sortedByPost = [...sameGradePeers].sort(
      (a, b) => (b.postScore ?? 0) - (a.postScore ?? 0)
    );
    const rankInGrade =
      activeStudent.postScore !== null
        ? sortedByPost.findIndex((s) => s.id === activeStudent.id) + 1
        : null;

    const percentile =
      rankInGrade && sameGradePeers.length > 0
        ? Math.round(((sameGradePeers.length - rankInGrade + 1) / sameGradePeers.length) * 100)
        : null;

    const gradeStat = gradeStatsMap.get(activeStudent.grade);

    const benchmarkData = [
      {
        label: 'นักเรียนคนนี้',
        'Pre-Test': activeStudent.preScore ?? 0,
        'Post-Test': activeStudent.postScore ?? 0,
      },
      ...(gradeStat
        ? [
            {
              label: `เฉลี่ย ${activeStudent.grade}`,
              'Pre-Test': gradeStat.preMean,
              'Post-Test': gradeStat.postMean,
            },
          ]
        : []),
      {
        label: 'เฉลี่ยทั้งหมด',
        'Pre-Test': overallStats.preMean,
        'Post-Test': overallStats.postMean,
      },
    ];

    return {
      rankInGrade,
      peerCount: sameGradePeers.length,
      percentile,
      gradeStat,
      benchmarkData,
    };
  }, [activeStudent, students, gradeStatsMap, overallStats]);

  const renderStatusText = (status: StudentRecord['status'], gain: number | null) => {
    if (status === 'improved') {
      return (
        <span className="inline-flex items-center justify-end gap-1 font-mono tabular-nums font-semibold text-emerald-700">
          <ArrowUpRight className="w-3.5 h-3.5" />+{gain}
        </span>
      );
    }
    if (status === 'declined') {
      return (
        <span className="inline-flex items-center justify-end gap-1 font-mono tabular-nums font-semibold text-rose-700">
          <ArrowDownRight className="w-3.5 h-3.5" />
          {gain}
        </span>
      );
    }
    if (status === 'same') {
      return (
        <span className="inline-flex items-center justify-end gap-1 font-mono tabular-nums text-amber-700">
          <Minus className="w-3.5 h-3.5" />0
        </span>
      );
    }
    return <span className="text-xs text-slate-400">ไม่ครบ</span>;
  };

  return (
    <div className="space-y-6">
      {/* Top Split: Individual Benchmark Profile + Scatter Plot */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Individual Student Deep-Dive Card */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          {activeStudent && activeStudentDetails ? (
            <>
              <div>
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      ข้อมูลรายบุคคล · {activeStudent.classroom} · รหัส/เลขที่{' '}
                      <span className="font-mono">{activeStudent.studentCode}</span>
                    </p>
                    <h2 className="text-xl font-bold text-slate-900 mt-1 truncate">
                      {activeStudent.name}
                    </h2>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-500">พัฒนาการ</p>
                    <p
                      className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                        activeStudent.status === 'improved'
                          ? 'text-emerald-700'
                          : activeStudent.status === 'declined'
                          ? 'text-rose-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {activeStudent.gain !== null
                        ? `${activeStudent.gain > 0 ? '+' : ''}${activeStudent.gain} คะแนน`
                        : 'ข้อมูลไม่ครบ'}
                    </p>
                  </div>
                </div>

                {/* 4 compact inline metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">Pre-Test</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeStudent.preScore !== null
                        ? `${activeStudent.preScore}/${activeStudent.maxScore}`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Post-Test</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-teal-700 mt-0.5">
                      {activeStudent.postScore !== null
                        ? `${activeStudent.postScore}/${activeStudent.maxScore}`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">อันดับใน {activeStudent.grade}</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeStudentDetails.rankInGrade
                        ? `${activeStudentDetails.rankInGrade}/${activeStudentDetails.peerCount}`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">เปอร์เซ็นไทล์ Post</p>
                    <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {activeStudentDetails.percentile !== null
                        ? `P${activeStudentDetails.percentile}`
                        : '—'}
                    </p>
                  </div>
                </div>

                {/* Individual Benchmark Bar Chart */}
                <div className="mt-5">
                  <p className="text-xs font-medium text-slate-600 mb-3">
                    เปรียบเทียบคะแนนกับค่าเฉลี่ยระดับชั้นและภาพรวม
                  </p>
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={activeStudentDetails.benchmarkData}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                        barGap={6}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: '#334155', fontSize: 12 }}
                          axisLine={{ stroke: '#CBD5E1' }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, maxScore]}
                          tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: '#F1F5F9' }}
                          formatter={(val, name) => [
                            `${Number(val ?? 0).toFixed(2)} / ${maxScore}`,
                            String(name ?? ''),
                          ]}
                        />
                        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="square" />
                        <Bar
                          dataKey="Pre-Test"
                          fill="#94A3B8"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={42}
                        />
                        <Bar
                          dataKey="Post-Test"
                          fill="#0F766E"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={42}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                {/* Time spent & Question-by-Question item detail (when present in sheet) */}
                {(activeStudent.preTimeSec != null ||
                  activeStudent.postTimeSec != null ||
                  activeStudent.preItems ||
                  activeStudent.postItems) && (
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                    {(activeStudent.preTimeSec != null || activeStudent.postTimeSec != null) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono tabular-nums">
                        <span className="font-sans text-slate-500">เวลาที่ใช้ทำแบบทดสอบ:</span>
                        <span>
                          Pre {activeStudent.preTimeSec != null ? `${activeStudent.preTimeSec} วินาที` : '—'} · Post{' '}
                          {activeStudent.postTimeSec != null ? `${activeStudent.postTimeSec} วินาที` : '—'}
                        </span>
                      </div>
                    )}

                    {(activeStudent.preItems || activeStudent.postItems) && (
                      <div>
                        <p className="text-xs text-slate-500 mb-2">
                          ผลรายข้อ (Pre / Post): ✓ ถูก · ✕ ผิด
                        </p>
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                          {Array.from(
                            {
                              length: Math.max(
                                activeStudent.preItems?.length ?? 0,
                                activeStudent.postItems?.length ?? 0
                              ),
                            },
                            (_, i) => {
                              const preOk = activeStudent.preItems?.[i];
                              const postOk = activeStudent.postItems?.[i];
                              return (
                                <div
                                  key={i}
                                  className="border border-slate-200 rounded-md py-1.5 px-1 text-center font-mono text-[11px]"
                                >
                                  <div className="text-slate-400">ข้อ {i + 1}</div>
                                  <div className="mt-0.5 flex items-center justify-center gap-1">
                                    <span
                                      className={
                                        preOk === true
                                          ? 'text-emerald-700 font-semibold'
                                          : preOk === false
                                          ? 'text-rose-600'
                                          : 'text-slate-300'
                                      }
                                      title="Pre-Test"
                                    >
                                      {preOk === true ? '✓' : preOk === false ? '✕' : '–'}
                                    </span>
                                    <span className="text-slate-300">/</span>
                                    <span
                                      className={
                                        postOk === true
                                          ? 'text-teal-700 font-semibold'
                                          : postOk === false
                                          ? 'text-rose-600'
                                          : 'text-slate-300'
                                      }
                                      title="Post-Test"
                                    >
                                      {postOk === true ? '✓' : postOk === false ? '✕' : '–'}
                                    </span>
                                  </div>
                                </div>
                              );
                            }
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {activeStudent.note && (
                <p className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
                  หมายเหตุจากชีต: {activeStudent.note}
                </p>
              )}
            </>
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">
              เลือกรายชื่อนักเรียนจากตารางด้านล่างเพื่อดูข้อมูลรายบุคคล
            </div>
          )}
        </div>

        {/* Individual Scatter Plot: Pre-Test (X) vs Post-Test (Y) */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              แผนภาพกระจายคะแนน Pre-Test เทียบ Post-Test รายบุคคล
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              จุดที่อยู่เหนือเส้นทแยงมุม (y = x) หมายถึงคะแนนหลังเรียนสูงกว่าก่อนเรียน · คลิกที่จุดเพื่อเลือกนักเรียน
            </p>
          </div>

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, left: -12, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Pre-Test"
                  domain={[0, maxScore]}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  label={{
                    value: 'คะแนน Pre-Test',
                    position: 'insideBottom',
                    offset: -10,
                    fill: '#475569',
                    fontSize: 11,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Post-Test"
                  domain={[0, maxScore]}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  label={{
                    value: 'คะแนน Post-Test',
                    angle: -90,
                    position: 'insideLeft',
                    offset: 20,
                    fill: '#475569',
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  segment={[
                    { x: 0, y: 0 },
                    { x: maxScore, y: maxScore },
                  ]}
                  stroke="#94A3B8"
                  strokeDasharray="5 5"
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0]?.payload as {
                      name: string;
                      classroom: string;
                      x: number;
                      y: number;
                      gain: number;
                    };
                    return (
                      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 text-xs">
                        <p className="font-semibold text-slate-900">{pt.name}</p>
                        <p className="text-slate-500 mb-1.5">{pt.classroom}</p>
                        <div className="font-mono tabular-nums space-y-0.5">
                          <div>Pre-Test: {pt.x}</div>
                          <div className="text-teal-700 font-semibold">Post-Test: {pt.y}</div>
                          <div
                            className={
                              pt.gain > 0
                                ? 'text-emerald-700 font-semibold'
                                : pt.gain < 0
                                ? 'text-rose-700 font-semibold'
                                : 'text-slate-600'
                            }
                          >
                            พัฒนาการ: {pt.gain > 0 ? `+${pt.gain}` : pt.gain}
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={scatterData}
                  onClick={(entry) => {
                    const datum = (entry as { payload?: { id?: string } })?.payload;
                    if (datum?.id) onSelectStudentId(datum.id);
                  }}
                  className="cursor-pointer"
                >
                  {scatterData.map((entry) => {
                    const isSelected = activeStudent?.id === entry.id;
                    const fill =
                      entry.status === 'improved'
                        ? '#0F766E'
                        : entry.status === 'declined'
                        ? '#DC2626'
                        : '#D97706';
                    return (
                      <Cell
                        key={entry.id}
                        fill={fill}
                        fillOpacity={isSelected ? 1 : 0.72}
                        stroke={isSelected ? '#0F172A' : '#FFFFFF'}
                        strokeWidth={isSelected ? 2.5 : 1}
                        r={isSelected ? 7 : 5}
                      />
                    );
                  })}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-700" />
              พัฒนาขึ้น
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
              คงที่
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              ลดลง
            </span>
          </div>
        </div>
      </section>

      {/* Filterable Student Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search + Grade Filter */}
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ-สกุล, เลขที่ หรือห้องเรียน..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setGradeFilter('ALL')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  gradeFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ทุกชั้น
              </button>
              {grades.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    gradeFilter === g
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'improved', label: 'พัฒนาขึ้น' },
                  { id: 'same', label: 'คงที่' },
                  { id: 'declined', label: 'ลดลง' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort + Export */}
          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label="เรียงลำดับนักเรียน"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="gain-desc">เรียงตามพัฒนาการมากสุด</option>
              <option value="post-desc">เรียงตาม Post-Test สูงสุด</option>
              <option value="pre-desc">เรียงตาม Pre-Test สูงสุด</option>
              <option value="grade-asc">เรียงตามระดับชั้น</option>
              <option value="name-asc">เรียงตามชื่อ ก–ฮ</option>
            </select>

            <button
              type="button"
              onClick={() =>
                exportStudentsToCsv(filteredStudents, 'geo-blitz-student-analytics.csv')
              }
              className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ส่งออก CSV</span>
            </button>
          </div>
        </div>

        <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 text-xs text-slate-500 font-mono tabular-nums flex items-center justify-between">
          <span>
            แสดง {filteredStudents.length} จาก {students.length} รายการ
          </span>
          <span className="font-sans">คลิกแถวเพื่อเปรียบเทียบกับค่าเฉลี่ยระดับชั้น</span>
        </div>

        <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
          <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs text-slate-500 z-10">
              <tr>
                <th className="px-5 py-3 text-left font-medium w-20">รหัส/เลขที่</th>
                <th className="px-4 py-3 text-left font-medium">ชื่อ-สกุล</th>
                <th className="px-4 py-3 text-left font-medium">ระดับชั้น / ห้อง</th>
                <th className="px-4 py-3 text-right font-medium">Pre-Test</th>
                <th className="px-4 py-3 text-right font-medium">Post-Test</th>
                <th className="px-4 py-3 text-right font-medium">พัฒนาการ</th>
                <th className="px-5 py-3 text-right font-medium">เปลี่ยนแปลง (% เต็ม)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    ไม่พบรายชื่อนักเรียนที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => {
                  const isSelected = activeStudent?.id === stu.id;
                  return (
                    <tr
                      key={stu.id}
                      onClick={() => onSelectStudentId(stu.id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-5 py-2.5 font-mono tabular-nums text-xs text-slate-500">
                        {stu.studentCode}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{stu.name}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{stu.classroom}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {stu.preScore !== null ? stu.preScore : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {stu.postScore !== null ? stu.postScore : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {renderStatusText(stu.status, stu.gain)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono tabular-nums text-xs text-slate-600">
                        {stu.gainPct !== null
                          ? `${stu.gainPct > 0 ? '+' : ''}${stu.gainPct}%`
                          : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
