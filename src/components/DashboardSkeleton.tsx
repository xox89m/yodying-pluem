import React from 'react';

export const DashboardSkeleton: React.FC = () => {
  return (
    <div className="space-y-6 animate-pulse" aria-label="กำลังโหลดข้อมูลจาก Google Sheets">
      {/* 4 KPI Skeleton Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="h-3.5 w-24 bg-slate-200 rounded" />
            <div className="h-8 w-28 bg-slate-200 rounded mt-3" />
            <div className="h-3 w-36 bg-slate-100 rounded mt-3" />
          </div>
        ))}
      </div>

      {/* 2 Chart Skeleton Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="h-4 w-64 bg-slate-200 rounded" />
          <div className="h-3 w-48 bg-slate-100 rounded mt-2 mb-6" />
          <div className="h-[290px] w-full bg-slate-100 rounded-lg" />
        </div>
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="h-4 w-48 bg-slate-200 rounded" />
          <div className="h-3 w-40 bg-slate-100 rounded mt-2 mb-6" />
          <div className="h-[290px] w-full bg-slate-100 rounded-lg" />
        </div>
      </div>
    </div>
  );
};
