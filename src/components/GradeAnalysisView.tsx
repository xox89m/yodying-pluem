import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { ChevronRight } from 'lucide-react';
import { GroupStats, StudentRecord } from '../types/analytics';
import { computeGroupStats, computeScoreDistribution, sortGradeLabels } from '../utils/sheetParser';

interface GradeAnalysisViewProps {
  allStudents: StudentRecord[];
  grades: string[];
  maxScore: number;
  passThresholdPct: number;
  onChangePassThreshold: (pct: number) => void;
  onSelectStudent: (student: StudentRecord) => void;
}

type ChartMode = 'means' | 'passrate' | 'distribution';

export const GradeAnalysisView: React.FC<GradeAnalysisViewProps> = ({
  allStudents,
  grades,
  maxScore,
  passThresholdPct,
  onChangePassThreshold,
  onSelectStudent,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('means');
  const [groupBy, setGroupBy] = useState<'grade' | 'classroom'>('grade');
  const [focusedGrade, setFocusedGrade] = useState<string>(grades[0] ?? 'ALL');

  const effectiveFocusedGrade =
    focusedGrade !== 'ALL' && grades.includes(focusedGrade) ? focusedGrade : grades[0] ?? 'ALL';

  const hasDistinctClassrooms = useMemo(() => {
    const rooms = new Set(allStudents.map((s) => s.classroom));
    return rooms.size > grades.length;
  }, [allStudents, grades.length]);

  const groupLabels = useMemo(() => {
    if (groupBy === 'classroom' && hasDistinctClassrooms) {
      return sortGradeLabels(Array.from(new Set(allStudents.map((s) => s.classroom))));
    }
    return grades;
  }, [allStudents, grades, groupBy, hasDistinctClassrooms]);

  const statsList: GroupStats[] = useMemo(() => {
    return groupLabels.map((label) => {
      const subset =
        groupBy === 'classroom' && hasDistinctClassrooms
          ? allStudents.filter((s) => s.classroom === label)
          : allStudents.filter((s) => s.grade === label);
      return computeGroupStats(label, subset, maxScore, passThresholdPct);
    });
  }, [allStudents, groupLabels, groupBy, hasDistinctClassrooms, maxScore, passThresholdPct]);

  const focusedStudents = useMemo(() => {
    if (effectiveFocusedGrade === 'ALL') return allStudents;
    return allStudents.filter((s) => s.grade === effectiveFocusedGrade);
  }, [allStudents, effectiveFocusedGrade]);

  const focusedDistribution = useMemo(
    () => computeScoreDistribution(focusedStudents, maxScore),
    [focusedStudents, maxScore]
  );

  const focusedTopStudents = useMemo(() => {
    return [...focusedStudents]
      .sort((a, b) => (b.postScore ?? -1) - (a.postScore ?? -1))
      .slice(0, 6);
  }, [focusedStudents]);

  const passCutoffScore = Number(((passThresholdPct / 100) * maxScore).toFixed(1));

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Chart Mode Segmented Buttons */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setChartMode('means')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'means'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              เปรียบเทียบค่าเฉลี่ย
            </button>
            <button
              type="button"
              onClick={() => setChartMode('passrate')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'passrate'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              อัตราการผ่านเกณฑ์
            </button>
            <button
              type="button"
              onClick={() => setChartMode('distribution')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'distribution'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              การกระจายคะแนนรายชั้น
            </button>
          </div>

          {/* Group By Grade vs Classroom (only shown if classrooms exist) */}
          {hasDistinctClassrooms && chartMode !== 'distribution' && (
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setGroupBy('grade')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  groupBy === 'grade'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ระดับชั้น
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('classroom')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  groupBy === 'classroom'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                แยกตามห้องเรียน
              </button>
            </div>
          )}
        </div>

        {/* Passing Threshold Control */}
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <label htmlFor="pass-threshold-range" className="whitespace-nowrap font-medium">
            เกณฑ์ผ่าน:
          </label>
          <input
            id="pass-threshold-range"
            type="range"
            min={30}
            max={90}
            step={5}
            value={passThresholdPct}
            onChange={(e) => onChangePassThreshold(Number(e.target.value))}
            className="w-28 accent-teal-700 cursor-pointer"
          />
          <span className="font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
            {passThresholdPct}% ({passCutoffScore}/{maxScore})
          </span>
        </div>
      </div>

      {/* Main Grade Comparison Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        {chartMode === 'means' && (
          <>
            <div className="mb-5">
              <h2 className="text-base font-semibold text-slate-900">
                เปรียบเทียบคะแนนเฉลี่ย Pre-Test กับ Post-Test แยกตาม
                {groupBy === 'classroom' && hasDistinctClassrooms ? 'ห้องเรียน' : 'ระดับชั้น'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เส้นประแนวนอนแสดงเกณฑ์คะแนนผ่าน {passCutoffScore} คะแนน ({passThresholdPct}%)
              </p>
            </div>
            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statsList}
                  margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  barGap={8}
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
                  <ReferenceLine
                    y={passCutoffScore}
                    stroke="#D97706"
                    strokeDasharray="4 4"
                    label={{
                      value: `เกณฑ์ผ่าน ${passCutoffScore}`,
                      position: 'insideTopRight',
                      fill: '#B45309',
                      fontSize: 11,
                    }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const g = payload[0]?.payload as GroupStats;
                      return (
                        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 text-xs">
                          <p className="font-semibold text-slate-900 mb-1.5">
                            {g.label} · {g.totalStudents} คน
                          </p>
                          <div className="space-y-1 font-mono tabular-nums">
                            <div className="flex justify-between gap-4 text-slate-600">
                              <span>Pre-Test เฉลี่ย:</span>
                              <span className="text-slate-900">
                                {g.preMean.toFixed(2)} (SD {g.preSD.toFixed(2)})
                              </span>
                            </div>
                            <div className="flex justify-between gap-4 text-teal-700">
                              <span>Post-Test เฉลี่ย:</span>
                              <span className="font-semibold">
                                {g.postMean.toFixed(2)} (SD {g.postSD.toFixed(2)})
                              </span>
                            </div>
                            <div className="flex justify-between gap-4 pt-1 border-t border-slate-100">
                              <span className="text-slate-500">พัฒนาการเฉลี่ย:</span>
                              <span
                                className={`font-semibold ${
                                  g.avgGain >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {g.avgGain > 0 ? '+' : ''}
                                {g.avgGain.toFixed(2)} คะแนน
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} iconType="square" />
                  <Bar
                    dataKey="preMean"
                    name="Pre-Test เฉลี่ย"
                    fill="#94A3B8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                  <Bar
                    dataKey="postMean"
                    name="Post-Test เฉลี่ย"
                    fill="#0F766E"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        {chartMode === 'passrate' && (
          <>
            <div className="mb-5">
              <h2 className="text-base font-semibold text-slate-900">
                เปรียบเทียบอัตราการผ่านเกณฑ์ ({passThresholdPct}% ขึ้นไป)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                สัดส่วนร้อยละของนักเรียนที่ทำคะแนนได้ตั้งแต่ {passCutoffScore} จาก {maxScore} คะแนนขึ้นไป
              </p>
            </div>
            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statsList}
                  margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  barGap={8}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#334155', fontSize: 12 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const g = payload[0]?.payload as GroupStats;
                      return (
                        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 text-xs font-mono tabular-nums">
                          <p className="font-sans font-semibold text-slate-900 mb-1.5">{g.label}</p>
                          <div className="flex justify-between gap-4 text-slate-600">
                            <span className="font-sans">ผ่านเกณฑ์ Pre-Test:</span>
                            <span>
                              {g.prePassRate}% ({g.prePassCount}/{g.preCount})
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-teal-700 mt-1">
                            <span className="font-sans">ผ่านเกณฑ์ Post-Test:</span>
                            <span className="font-semibold">
                              {g.postPassRate}% ({g.postPassCount}/{g.postCount})
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} iconType="square" />
                  <Bar
                    dataKey="prePassRate"
                    name="ผ่านเกณฑ์ Pre-Test (%)"
                    fill="#94A3B8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                  <Bar
                    dataKey="postPassRate"
                    name="ผ่านเกณฑ์ Post-Test (%)"
                    fill="#0D9488"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        {chartMode === 'distribution' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  การกระจายช่วงคะแนนของระดับชั้น {effectiveFocusedGrade}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  จำนวนผู้เข้าสอบในระดับชั้นนี้ {focusedStudents.length} คน
                </p>
              </div>
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                {grades.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFocusedGrade(g)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      effectiveFocusedGrade === g
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={focusedDistribution}
                  margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  barGap={6}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="rangeLabel"
                    tick={{ fill: '#334155', fontSize: 12, fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    formatter={(value, name) => [`${value ?? 0} คน`, String(name ?? '')]}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} iconType="square" />
                  <Bar
                    dataKey="preCount"
                    name="Pre-Test (คน)"
                    fill="#94A3B8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="postCount"
                    name="Post-Test (คน)"
                    fill="#0F766E"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>

      {/* Statistical Comparison Table across Grade Levels */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            ตารางเปรียบเทียบค่าสถิติแยกตาม
            {groupBy === 'classroom' && hasDistinctClassrooms ? 'ห้องเรียน' : 'ระดับชั้น'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            แสดงค่าเฉลี่ย ส่วนเบี่ยงเบนมาตรฐาน พัฒนาการเฉลี่ย และอัตราการผ่านเกณฑ์ครบทุกกลุ่ม
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <th className="px-5 py-3 text-left font-medium">กลุ่ม</th>
                <th className="px-4 py-3 text-right font-medium">นักเรียน</th>
                <th className="px-4 py-3 text-right font-medium">Pre เฉลี่ย (±SD)</th>
                <th className="px-4 py-3 text-right font-medium">Post เฉลี่ย (±SD)</th>
                <th className="px-4 py-3 text-right font-medium">พัฒนาการเฉลี่ย</th>
                <th className="px-4 py-3 text-right font-medium">Norm. Gain</th>
                <th className="px-4 py-3 text-right font-medium">ผ่านเกณฑ์ Pre → Post</th>
                <th className="px-4 py-3 text-right font-medium">Post ต่ำ–สูง</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {statsList.map((g) => (
                <tr key={g.label} className="hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {g.label}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                    {g.totalStudents}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {g.preMean.toFixed(2)}{' '}
                    <span className="text-xs text-slate-400">±{g.preSD.toFixed(1)}</span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-teal-700 whitespace-nowrap">
                    {g.postMean.toFixed(2)}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      ±{g.postSD.toFixed(1)}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-3.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      g.avgGain > 0
                        ? 'text-emerald-700'
                        : g.avgGain < 0
                        ? 'text-rose-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {g.avgGain > 0 ? '+' : ''}
                    {g.avgGain.toFixed(2)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                    {g.normalizedGain.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="text-slate-500">{g.prePassRate}%</span>
                    <span className="mx-1.5 text-slate-400">→</span>
                    <span className="font-semibold text-slate-900">{g.postPassRate}%</span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {g.postMin}–{g.postMax}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Grade Highlight Roster */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              คะแนน Post-Test สูงสุดประจำระดับชั้น {effectiveFocusedGrade}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              คลิกที่รายชื่อเพื่อดูข้อมูลวิเคราะห์รายบุคคล
            </p>
          </div>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {grades.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setFocusedGrade(g)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveFocusedGrade === g
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {focusedTopStudents.map((stu, idx) => (
            <button
              key={stu.id}
              type="button"
              onClick={() => onSelectStudent(stu)}
              className="text-left p-4 border border-slate-200 rounded-lg hover:border-teal-600 hover:bg-slate-50/70 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  อันดับ {idx + 1} · {stu.classroom}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-teal-700" />
              </div>
              <p className="text-sm font-semibold text-slate-900 mt-1 truncate group-hover:text-teal-700">
                {stu.name}
              </p>
              <div className="mt-2.5 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-500">
                  Pre {stu.preScore ?? '—'} → Post{' '}
                  <strong className="text-slate-900">{stu.postScore ?? '—'}</strong>
                </span>
                {stu.gain !== null && (
                  <span
                    className={`font-semibold ${
                      stu.gain > 0
                        ? 'text-emerald-700'
                        : stu.gain < 0
                        ? 'text-rose-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {stu.gain > 0 ? `+${stu.gain}` : stu.gain}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
