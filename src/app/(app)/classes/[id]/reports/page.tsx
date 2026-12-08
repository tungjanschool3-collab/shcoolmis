import Link from "next/link";
import CriteriaPdfCard from "./CriteriaPdfCard";

export default async function ReportsHub({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ curriculum?: string }>;
}) {
  const { id } = await params;
  const curriculum = (await searchParams).curriculum === "2560" ? "2560" : "2568";

  const groups = [
    {
      title: "รายงานผลการพัฒนาคุณภาพผู้เรียน (รายคน)",
      desc: "แบบรายงานรายบุคคล เต็มหน้า A4 ตามแบบ ปพ.5 — เลือกภาคเรียน/รายปี",
      icon: "🧑‍🎓",
      links: [
        { href: `/print/${id}/report-person?term=1`, label: "ภาคเรียนที่ 1" },
        { href: `/print/${id}/report-person?term=2`, label: "ภาคเรียนที่ 2" },
        { href: `/print/${id}/report-person?term=year`, label: "รายปี" },
        ...["1", "2", "year"].map(term => ({ href: `/print/${id}/report-person?term=${term}&detail=1`, label: `สมรรถนะและความสามารถ (${term === "year" ? "รายปี" : `ภาค ${term}`})` })),
      ],
    },
    {
      title: "รายงานผลการพัฒนาฯ (แบบเทียบโอน)",
      desc: "แบบรายงานตามโครงสร้างหลักสูตร 2560 ดึงคะแนนจากวิชาหลักสูตรใหม่ที่จับคู่ไว้ พร้อมภาพรวมและสถิติ",
      icon: "🔄",
      links: [
        { href: `/print/${id}/report-transfer?term=1`, label: "ภาคเรียนที่ 1" },
        { href: `/print/${id}/report-transfer?term=2`, label: "ภาคเรียนที่ 2" },
        { href: `/print/${id}/report-transfer?term=year`, label: "รายปี" },
        { href: `/print/${id}/transfer-summary?term=1`, label: "ภาพรวม / สถิติ" },
      ],
    },
    {
      title: "ปฏิทินการศึกษาและตารางเวลาเรียน",
      desc: "วันเปิดเรียนรายภาคเรียน ตารางเช็ก / ข ล และสรุปเวลาเรียนรายเดือน",
      icon: "📅",
      links: [
        { href: `/print/${id}/attendance?term=1`, label: "PDF เวลาเรียน ภาคเรียนที่ 1" },
        { href: `/print/${id}/attendance?term=2`, label: "PDF เวลาเรียน ภาคเรียนที่ 2" },
        { href: `/classes/${id}/attendance`, label: "ตั้งค่าปฏิทิน/เลือกปี" },
      ],
    },
    {
      title: "ผลลัพธ์การเรียนรู้",
      desc: "ตรวจความครบถ้วนของคะแนนทั้งสองภาคเรียนก่อนเปิดหน้าพิมพ์หรือบันทึกเป็น PDF",
      icon: "📈",
      links: [{ href: `/print/${id}/learning-outcomes`, label: "ตรวจสอบและเปิด PDF" }],
    },
    {
      title: "ตารางคะแนนรายวิชา",
      desc: "ตารางสรุปคะแนน/เกรดทั้งห้อง แยกรายวิชา (ระหว่างภาค/ปลายภาค/รวม/ผล 2 ภาคเรียน)",
      icon: "📊",
      links: [{ href: `/print/${id}/subject-scores`, label: "เปิดทุกวิชา" }],
    },
    {
      title: "ปก ปพ.5 และบัญชีรายชื่อนักเรียน",
      desc: "หน้าปกสมุดบันทึกการพัฒนาคุณภาพผู้เรียน (สรุปสถิติ) + บัญชีรายชื่อนักเรียน",
      icon: "📔",
      links: [{ href: `/print/${id}/cover`, label: "เปิดหน้าปก + รายชื่อ" }],
    },
  ];

  return (
    <div className="grid sm:grid-cols-2 gap-4">
      <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-semibold">พิมพ์รายงาน / PDF</h2>
        <p className="mt-2 text-sm text-slate-500">เลือกหลักสูตร แล้วเลือกประเภทรายงานและภาคเรียน รายงานรายบุคคลสามารถเลือกนักเรียนในหน้าตัวอย่างก่อนพิมพ์</p>
        <div className="mt-4 flex gap-2">{["2568", "2560"].map(year => <Link key={year} href={`/classes/${id}/reports?curriculum=${year}`} aria-current={curriculum === year ? "page" : undefined} className={`rounded-lg px-4 py-2 text-sm ${curriculum === year ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}>หลักสูตร {year}</Link>)}</div>
      </div>
      {groups.filter(g => curriculum === "2560"
        ? !g.links.some(l => /report-person/.test(l.href))
        : !g.links.some(l => /report-transfer|transfer-summary/.test(l.href))).map((g) => (
        <div key={g.title} className="bg-white rounded-xl shadow-sm border border-slate-100 p-5">
          <div className="text-3xl">{g.icon}</div>
          <div className="mt-3 font-semibold text-slate-800">{g.title}</div>
          <div className="text-sm text-slate-500 mt-1">{g.desc}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {g.links.map((l) => (
              <Link
                key={l.href}
                href={`${l.href}${l.href.includes("?") ? "&" : "?"}curriculum=${curriculum}`}
                target="_blank"
                className="inline-block rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-3 py-1.5 text-sm"
              >
                {l.label} ↗
              </Link>
            ))}
          </div>
        </div>
      ))}
      {curriculum === "2568" && <CriteriaPdfCard classId={id} />}
      <p className="sm:col-span-2 text-xs text-slate-400">
        เปิดหน้าพิมพ์ → กด “พิมพ์ / บันทึกเป็น PDF” → เลือกปลายทาง “บันทึกเป็น PDF” และตั้งขนาดกระดาษ A4 ขอบ (Margins) เป็นไม่มี (None) · ขนาด 100% · ปิดหัวกระดาษและท้ายกระดาษ
      </p>
    </div>
  );
}
