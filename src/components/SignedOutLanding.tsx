import React from 'react';
import { Compass, BarChart3, Layers, UserCheck, AlertCircle, Loader2 } from 'lucide-react';
import { TARGET_SPREADSHEET_NAME } from '../services/googleSheets';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <Compass className="w-5 h-5 text-teal-700" strokeWidth={2} />
            <span className="text-base font-bold tracking-tight text-slate-900">
              Geo Blitz Analytics
            </span>
          </div>

          <div className="text-xs text-slate-500 hidden sm:flex items-center gap-2 whitespace-nowrap">
            <span>Google Sheets</span>
            <span aria-hidden="true">·</span>
            <span>Pre-Test &amp; Post-Test</span>
            <span aria-hidden="true">·</span>
            <span>ม.1–ม.3</span>
          </div>

          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSigningIn ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อบัญชี Google'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12 lg:py-16">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column: Primary Connect Anchor */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs font-medium text-teal-700 mb-3">
              ระบบวิเคราะห์คะแนนสอบวิชาภูมิศาสตร์ · มัธยมศึกษาปีที่ 1–3
            </p>
            <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight mb-4"
              style={{ textWrap: 'balance' }}
            >
              วิเคราะห์ผลสอบ Pre-Test และ Post-Test จาก Google Sheets
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
              เชื่อมต่อบัญชี Google เพื่อค้นหาและอ่านข้อมูลจากสเปรดชีต{' '}
              <span className="font-medium text-slate-900">“{TARGET_SPREADSHEET_NAME}”</span>{' '}
              แบบอ่านอย่างเดียว แล้วสรุปเป็นกราฟเปรียบเทียบ แยกตามระดับชั้น และวิเคราะห์พัฒนาการรายบุคคลทันที
            </p>

            {/* Sign-in CTA Box */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md">
              <p className="text-sm font-semibold text-slate-900 mb-1.5">
                เริ่มต้นด้วยการเชื่อมต่อ Google Workspace
              </p>
              <p className="text-xs text-slate-500 leading-relaxed mb-5">
                แอปพลิเคชันขอสิทธิ์เฉพาะการค้นหาชื่อไฟล์ใน Google Drive และอ่านข้อมูลใน Google Sheets โดยไม่แก้ไขไฟล์ต้นฉบับของคุณ
              </p>

              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button w-full"
              >
                <div className="gsi-material-button-content-wrapper">
                  {isSigningIn ? (
                    <Loader2 className="w-5 h-5 text-teal-700 animate-spin" />
                  ) : (
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                  )}
                  <span className="gsi-material-button-contents">
                    {isSigningIn ? 'กำลังเข้าสู่ระบบ...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              {notice && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Clean Capability Overview Panel (no mock data) */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-7">
            <div>
              <h2 className="text-base font-semibold text-slate-900 mb-1">
                สิ่งที่คุณจะได้รับหลังเชื่อมต่อข้อมูล
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                ข้อมูลทุกชุดคำนวณจากคะแนนจริงในสเปรดชีตของคุณโดยตรง
              </p>

              <div className="divide-y divide-slate-100">
                <div className="py-4 first:pt-0 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-teal-700 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      กราฟเปรียบเทียบ Pre-Test และ Post-Test
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      เปรียบเทียบค่าเฉลี่ย มัธยฐาน ส่วนเบี่ยงเบนมาตรฐาน และการกระจายตัวของช่วงคะแนนก่อนเรียนและหลังเรียน
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-teal-700 flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      แยกวิเคราะห์ตามระดับชั้น ม.1 – ม.3
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      รองรับทั้งชีตที่รวมทุกระดับชั้นในแท็บเดียว หรือแยกแท็บตามระดับชั้น พร้อมอัตราการผ่านเกณฑ์ที่ปรับเกณฑ์คะแนนได้
                    </p>
                  </div>
                </div>

                <div className="py-4 last:pb-0 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-teal-700 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      เจาะลึกพัฒนาการรายบุคคลและส่งออก CSV
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      ค้นหานักเรียนรายคน ดูแผนภาพกระจายคะแนน เปรียบเทียบกับค่าเฉลี่ยระดับชั้น และส่งออกสรุปผลเป็นไฟล์ CSV
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between gap-2">
              <span>สิทธิ์การเข้าถึง: อ่านอย่างเดียว</span>
              <span>Google Drive · Google Sheets</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
