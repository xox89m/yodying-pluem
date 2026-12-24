import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { ArrowUpRight, ArrowDownRight, Minus, ChevronRight } from 'lucide-react';
import { DistributionBin, GroupStats, ItemAccuracyStat, StudentRecord } from '../types/analytics';

interface OverviewViewProps {
  overallStats: GroupStats;
  gradeStats: GroupStats[];
  distribution: DistributionBin[];
  itemAccuracyStats: ItemAccuracyStat[];
  students: StudentRecord[];
  maxScore: number;
  selectedGrade: string;
  onSelectStudent: (student: StudentRecord) => void;
}

const PRE_COLOR = '#94A3B8'; // Slate 400
const POST_COLOR = '#0F766E'; // Teal 700

export const OverviewView: React.FC<OverviewViewProps> = ({
  overallStats,
  gradeStats,
  distribution,
  itemAccuracyStats,
  students,
  maxScore,
  selectedGrade,
  onSelectStudent,
}) => {
  const prePct = maxScore > 0 ? ((overallStats.preMean / maxScore) * 100).toFixed(1) : '0.0';
  const postPct = maxScore > 0 ? ((overallStats.postMean / maxScore) * 100).toFixed(1) : '0.0';
  const improvedRatio =
    overallStats.pairedStudents > 0
      ? ((overallStats.improvedCount / overallStats.pairedStudents) * 100).toFixed(1)
      : '0.0';
  const sameRatio =
    overallStats.pairedStudents > 0
      ? ((overallStats.sameCount / overallStats.pairedStudents) * 100).toFixed(1)
      : '0.0';
  const declinedRatio =
    overallStats.pairedStudents > 0
      ? ((overallStats.declinedCount / overallStats.pairedStudents) * 100).toFixed(1)
      : '0.0';

  const gradeChartData = [
    ...gradeStats.map((g) => ({
      name: g.label,
      'Pre-Test': g.preMean,
      'Post-Test': g.postMean,
      gain: g.avgGain,
      count: g.totalStudents,
    })),
    ...(selectedGrade === 'ALL' && gradeStats.length > 1
      ? [
          {
            name: 'รวมทั้งหมด',
            'Pre-Test': overallStats.preMean,
            'Post-Test': overallStats.postMean,
            gain: overallStats.avgGain,
            count: overallStats.totalStudents,
          },
        ]
      : []),
  ];

  const topImprovers = [...students]
    .filter((s) => s.gain !== null)
    .sort((a, b) => {
      if ((b.gain ?? 0) !== (a.gain ?? 0)) return (b.gain ?? 0) - (a.gain ?? 0);
      return (b.postScore ?? 0) - (a.postScore ?? 0);
    })
    .slice(0, 5);

  const gainPrefix = overallStats.avgGain > 0 ? '+' : '';

  return (
    <div className="space-y-6">
      {/* 4-Column Flat KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">จำนวนผู้เข้าสอบ</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {overallStats.totalStudents.toLocaleString('th-TH')}
            </span>
            <span className="text-xs text-slate-500">คน</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            ครบทั้ง 2 รอบ {overallStats.pairedStudents} คน · เต็ม {maxScore} คะแนน
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">ค่าเฉลี่ย Pre-Test</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {overallStats.preMean.toFixed(2)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">({prePct}%)</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            SD {overallStats.preSD.toFixed(2)} · มัธยฐาน {overallStats.preMedian.toFixed(1)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">ค่าเฉลี่ย Post-Test</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-teal-700">
              {overallStats.postMean.toFixed(2)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">({postPct}%)</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            SD {overallStats.postSD.toFixed(2)} · มัธยฐาน {overallStats.postMedian.toFixed(1)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">พัฒนาการเฉลี่ย (Post − Pre)</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold font-mono tabular-nums ${
                overallStats.avgGain > 0
                  ? 'text-emerald-700'
                  : overallStats.avgGain < 0
                  ? 'text-rose-700'
                  : 'text-slate-700'
              }`}
            >
              {gainPrefix}
              {overallStats.avgGain.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500">คะแนน</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            พัฒนาขึ้น {improvedRatio}% · Normalized Gain {overallStats.normalizedGain.toFixed(1)}%
          </p>
        </div>
      </section>

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Grouped Bar Chart: Pre vs Post by Grade */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                เปรียบเทียบคะแนนเฉลี่ย Pre-Test และ Post-Test แยกตามระดับชั้น
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                คะแนนเต็ม {maxScore} คะแนน · แสดงค่าเฉลี่ยของแต่ละระดับชั้นเทียบกับภาพรวม
              </p>
            </div>
          </div>

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={gradeChartData}
                margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                barGap={6}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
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
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload as {
                      'Pre-Test': number;
                      'Post-Test': number;
                      gain: number;
                      count: number;
                    };
                    return (
                      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 text-xs">
                        <p className="font-semibold text-slate-900 mb-1.5">
                          {label} ({row.count} คน)
                        </p>
                        <div className="space-y-1 font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-4 text-slate-600">
                            <span>Pre-Test เฉลี่ย:</span>
                            <span className="font-medium text-slate-900">
                              {row['Pre-Test'].toFixed(2)} / {maxScore}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-teal-700">
                            <span>Post-Test เฉลี่ย:</span>
                            <span className="font-semibold">
                              {row['Post-Test'].toFixed(2)} / {maxScore}
                            </span>
                          </div>
                          <div className="pt-1 mt-1 border-t border-slate-100 flex items-center justify-between gap-4">
                            <span className="text-slate-500">พัฒนาการ:</span>
                            <span
                              className={`font-semibold ${
                                row.gain > 0
                                  ? 'text-emerald-700'
                                  : row.gain < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {row.gain > 0 ? '+' : ''}
                              {row.gain.toFixed(2)} คะแนน
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
                  iconType="square"
                  iconSize={10}
                />
                <Bar
                  dataKey="Pre-Test"
                  name="Pre-Test (ก่อนเรียน)"
                  fill={PRE_COLOR}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                />
                <Bar
                  dataKey="Post-Test"
                  name="Post-Test (หลังเรียน)"
                  fill={POST_COLOR}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Score Distribution Shift */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900">
              การกระจายตัวของช่วงคะแนน
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              จำนวนนักเรียนในแต่ละช่วงคะแนน เพื่อดูการขยับของกลุ่มคะแนนหลังเรียน
            </p>
          </div>

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={distribution}
                margin={{ top: 12, right: 12, left: -16, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="postAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={POST_COLOR} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={POST_COLOR} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="preAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={PRE_COLOR} stopOpacity={0.2} />
                    <stop offset="95%" stopColor={PRE_COLOR} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="rangeLabel"
                  tick={{ fill: '#334155', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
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
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const bin = payload[0]?.payload as DistributionBin;
                    return (
                      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 text-xs font-mono tabular-nums">
                        <p className="font-sans font-semibold text-slate-900 mb-1.5">
                          ช่วงคะแนน {label}
                        </p>
                        <div className="flex items-center justify-between gap-4 text-slate-600">
                          <span className="font-sans">Pre-Test:</span>
                          <span className="font-medium text-slate-900">{bin.preCount} คน</span>
                        </div>
                        <div className="flex items-center justify-between gap-4 text-teal-700 mt-0.5">
                          <span className="font-sans">Post-Test:</span>
                          <span className="font-semibold">{bin.postCount} คน</span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
                  iconType="plainline"
                />
                <Area
                  type="monotone"
                  dataKey="preCount"
                  name="Pre-Test (คน)"
                  stroke="#64748B"
                  strokeWidth={2}
                  fill="url(#preAreaFill)"
                />
                <Area
                  type="monotone"
                  dataKey="postCount"
                  name="Post-Test (คน)"
                  stroke={POST_COLOR}
                  strokeWidth={2.5}
                  fill="url(#postAreaFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom Row: Development Breakdown & Top 5 Improvers */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Progress Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              สรุปทิศทางพัฒนาการนักเรียน
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              พิจารณาจากนักเรียนที่มีคะแนนครบทั้ง Pre-Test และ Post-Test จำนวน{' '}
              <span className="font-mono tabular-nums text-slate-700">
                {overallStats.pairedStudents}
              </span>{' '}
              คน
            </p>

            {/* Stacked Progress Bar */}
            <div className="mt-6 h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              {overallStats.pairedStudents > 0 && (
                <>
                  <div
                    style={{
                      width: `${(overallStats.improvedCount / overallStats.pairedStudents) * 100}%`,
                    }}
                    className="bg-emerald-600 h-full"
                    title={`พัฒนาขึ้น ${overallStats.improvedCount} คน`}
                  />
                  <div
                    style={{
                      width: `${(overallStats.sameCount / overallStats.pairedStudents) * 100}%`,
                    }}
                    className="bg-amber-500 h-full"
                    title={`คงที่ ${overallStats.sameCount} คน`}
                  />
                  <div
                    style={{
                      width: `${(overallStats.declinedCount / overallStats.pairedStudents) * 100}%`,
                    }}
                    className="bg-rose-600 h-full"
                    title={`ลดลง ${overallStats.declinedCount} คน`}
                  />
                </>
              )}
            </div>

            <div className="mt-6 divide-y divide-slate-100">
              <div className="py-3 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 text-emerald-700 font-medium">
                  <ArrowUpRight className="w-4 h-4" />
                  <span>คะแนนพัฒนาขึ้น (Post &gt; Pre)</span>
                </div>
                <div className="font-mono tabular-nums text-right">
                  <span className="font-semibold text-slate-900">
                    {overallStats.improvedCount} คน
                  </span>
                  <span className="text-xs text-slate-500 ml-2">({improvedRatio}%)</span>
                </div>
              </div>

              <div className="py-3 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 text-amber-700 font-medium">
                  <Minus className="w-4 h-4" />
                  <span>คะแนนคงที่ (Post = Pre)</span>
                </div>
                <div className="font-mono tabular-nums text-right">
                  <span className="font-semibold text-slate-900">
                    {overallStats.sameCount} คน
                  </span>
                  <span className="text-xs text-slate-500 ml-2">({sameRatio}%)</span>
                </div>
              </div>

              <div className="py-3 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 text-rose-700 font-medium">
                  <ArrowDownRight className="w-4 h-4" />
                  <span>คะแนนลดลง (Post &lt; Pre)</span>
                </div>
                <div className="font-mono tabular-nums text-right">
                  <span className="font-semibold text-slate-900">
                    {overallStats.declinedCount} คน
                  </span>
                  <span className="text-xs text-slate-500 ml-2">({declinedRatio}%)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
            <span>
              Pre-Test ต่ำสุด–สูงสุด: {overallStats.preMin}–{overallStats.preMax}
            </span>
            <span>
              Post-Test ต่ำสุด–สูงสุด: {overallStats.postMin}–{overallStats.postMax}
            </span>
          </div>
        </div>

        {/* Top 5 Improvers */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                นักเรียนที่มีพัฒนาการสูงสุด 5 อันดับแรก
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                คลิกที่รายชื่อเพื่อเปิดกราฟวิเคราะห์เปรียบเทียบรายบุคคล
              </p>
            </div>
          </div>

          {topImprovers.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              ยังไม่มีข้อมูลนักเรียนที่มีคะแนนครบทั้ง Pre-Test และ Post-Test
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium w-10">#</th>
                    <th className="py-2.5 text-left font-medium">ชื่อ-สกุล</th>
                    <th className="py-2.5 text-left font-medium">ระดับชั้น</th>
                    <th className="py-2.5 text-right font-medium">Pre</th>
                    <th className="py-2.5 text-right font-medium">Post</th>
                    <th className="py-2.5 text-right font-medium">พัฒนาการ</th>
                    <th className="py-2.5 w-7" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topImprovers.map((stu, idx) => (
                    <tr
                      key={stu.id}
                      onClick={() => onSelectStudent(stu)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer group"
                    >
                      <td className="py-3 font-mono tabular-nums text-xs text-slate-400">
                        0{idx + 1}
                      </td>
                      <td className="py-3 font-medium text-slate-900 group-hover:text-teal-700 transition-colors">
                        {stu.name}
                      </td>
                      <td className="py-3 text-xs text-slate-600">{stu.classroom}</td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-600">
                        {stu.preScore}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {stu.postScore}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {stu.gain !== null && stu.gain > 0 ? `+${stu.gain}` : stu.gain}
                      </td>
                      <td className="py-3 text-right text-slate-400 group-hover:text-teal-700">
                        <ChevronRight className="w-4 h-4 inline" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Question-by-Question Item Analysis (automatically shown for Geo Blitz ถูกข้อ 1..10 sheets) */}
      {itemAccuracyStats.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900">
              วิเคราะห์อัตราตอบถูกรายข้อ (ข้อ 1 – ข้อ {itemAccuracyStats.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              เปรียบเทียบร้อยละของผู้ตอบถูกในรอบ Pre-Test และ Post-Test เพื่อดูหัวข้อที่นักเรียนเข้าใจขึ้นหรือควรทบทวน
            </p>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={itemAccuracyStats}
                margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="questionLabel"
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
                    const item = payload[0]?.payload as ItemAccuracyStat;
                    return (
                      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 text-xs font-mono tabular-nums">
                        <p className="font-sans font-semibold text-slate-900 mb-1.5">
                          {item.questionLabel}
                        </p>
                        <div className="flex justify-between gap-4 text-slate-600">
                          <span className="font-sans">Pre-Test ตอบถูก:</span>
                          <span>
                            {item.preCorrectRate}% ({item.preAnswered} คน)
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 text-teal-700 mt-0.5">
                          <span className="font-sans">Post-Test ตอบถูก:</span>
                          <span className="font-semibold">
                            {item.postCorrectRate}% ({item.postAnswered} คน)
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} iconType="square" />
                <Bar
                  dataKey="preCorrectRate"
                  name="Pre-Test ตอบถูก (%)"
                  fill={PRE_COLOR}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="postCorrectRate"
                  name="Post-Test ตอบถูก (%)"
                  fill={POST_COLOR}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
};
