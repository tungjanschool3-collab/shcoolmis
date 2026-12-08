"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

export default function ClassTabs({ classId }: { classId: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const base = `/classes/${classId}`;
  const year = search.get("curriculum") === "2560" ? "2560" : "2568";
  const reports = pathname === `${base}/reports`;
  const assessment = ["competencies", "characteristics", "activities"].some(p => pathname === `${base}/${p}`);
  const href = (path: string, curriculum = year) => `${base}${path ? `/${path}` : ""}?curriculum=${curriculum}`;
  const tabs = year === "2568" ? [
    ["students", "นักเรียน"], ["subjects", "วิชา"], ["attendance", "ปฏิทินเวลาเรียน"],
    ["competency-levels", "เกณฑ์ความสามารถ"], ["learning-outcomes", "ผลลัพธ์การเรียนรู้"],
    ["grades", "กรอกคะแนน"], ["competencies", "การประเมินผู้เรียน"],
    ["readwrite", "เกณฑ์ความสามารถพื้นฐานและการประยุกต์ใช้"], ["transfer", "เทียบโอน"],
  ] : [["students", "นักเรียน"], ["transfer", "วิชา"], ["attendance", "ปฏิทินเวลาเรียน"], ["competencies", "การประเมินผู้เรียน"]];
  const style = (active: boolean) => `rounded-xl px-4 py-3 text-sm font-medium transition ${active ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-50 text-slate-700 hover:bg-indigo-50"}`;
  return <nav aria-label="เมนูห้องเรียน" className="no-print space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-4">
      <Link href={href("", "2568")} className={style(!reports && year === "2568")}>หลักสูตร 2568</Link>
      <Link href={href("", "2560")} className={style(!reports && year === "2560")}>หลักสูตร 2560</Link>
      <Link href={href("reports")} className={style(reports)}>พิมพ์รายงาน / PDF</Link>
    </div>
    {!reports && <>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {tabs.map(([path, label], i) => { const active = pathname === `${base}/${path}` || (path === "competencies" && assessment); return <Link key={path} href={href(path)} aria-current={active ? "page" : undefined} className={style(active)}><span className="mr-2 opacity-60">{i + 1}.</span>{label}</Link>; })}
      </div>
      {assessment && <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3" aria-label="การประเมินผู้เรียน">
        {[["competencies", "สมรรถนะ"], ["characteristics", "คุณลักษณะอันพึงประสงค์"], ["activities", "กิจกรรมพัฒนาผู้เรียน"]].map(([path, label]) => <Link key={path} href={href(path)} className={style(pathname === `${base}/${path}`)}>{label}</Link>)}
      </div>}
    </>}
  </nav>;
}
