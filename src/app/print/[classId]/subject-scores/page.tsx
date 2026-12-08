import { loadCurriculumBundle } from "@/lib/report-data";
import { scoreToGrade, gradeText } from "@/lib/grading";
import { completeSum, completeAverage } from "@/lib/draft-report";
import { fullName } from "@/lib/types";
import PrintToolbar from "@/components/PrintToolbar";
import Link from "next/link";

export const dynamic = "force-dynamic";

function n2(v: number | null): string {
  return v === null || Number.isNaN(v) ? "-" : v.toFixed(2);
}

export default async function SubjectScoresPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ curriculum?: string }>;
}) {
  const { classId } = await params;
  const curriculum = (await searchParams).curriculum === "2560" ? "2560" : "2568";
  const bundle = await loadCurriculumBundle(classId, curriculum);
  const { school, cls, students, subjects, subjectScores, criteria } = bundle;

  const scoreOf = (studentId: string, subjectId: string) =>
    subjectScores.find((s) => s.student_id === studentId && s.subject_id === subjectId);

  const missingFields = subjects.reduce((count, subject) => count + students.reduce((studentCount, student) => {
    const score = scoreOf(student.id, subject.id);
    return studentCount + [score?.sem1_mid, score?.sem1_final, score?.sem2_mid, score?.sem2_final].filter((value) => value === null || value === undefined).length;
  }, 0), 0);
  const ready = students.length > 0 && subjects.length > 0 && missingFields === 0;

  const notice = !ready && <div className="no-print mx-auto my-4 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
    <h1 className="text-xl font-bold">ฉบับร่าง — คะแนนยังไม่ครบ</h1>
    <p className="mt-2">ดูตัวอย่างและพิมพ์ได้ ช่องว่างแสดงเป็นขีด และยังไม่คำนวณผลรวมที่ข้อมูลไม่ครบ</p>
    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
      {!students.length && <li>ยังไม่มีนักเรียนในห้อง</li>}
      {!subjects.length && <li>ยังไม่มีรายวิชา</li>}
      {!!missingFields && <li>คะแนนยังไม่ครบ {missingFields} ช่อง</li>}
    </ul>
    <Link href={`/classes/${classId}/grades?curriculum=${curriculum}`} className="mt-5 inline-block rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white">กลับไปกรอกคะแนน</Link>
  </div>;

  return (
    <>
      <PrintToolbar title={`ตารางคะแนนรายวิชา หลักสูตร ${curriculum}${!ready ? " · ฉบับร่าง" : ""}`} />
      {notice}
      <div className="py-4 print:py-0">
        {subjects.flatMap((subject) => Array.from({ length: Math.max(1, Math.ceil(students.length / 30)) }, (_, pageIndex) => (
          <div key={`${subject.id}-${pageIndex}`} className="print-page score-sheet">
            <header className="plain-form-header">
              {!ready && <div className="text-center text-sm font-bold">ฉบับร่าง — คะแนนยังไม่ครบ · ช่องว่างไม่คิดเป็นศูนย์</div>}
              <div className="plain-form-title">รายวิชา{subject.category === "เพิ่มเติม" ? "เพิ่มเติม" : "พื้นฐาน"} : {subject.name} คะแนนเฉลี่ย</div>
              <div className="plain-form-context">หลักสูตร {curriculum} · {cls?.grade_level} {cls?.room ? `ห้อง ${cls.room}` : ""} ปีการศึกษา {cls?.academic_year || school?.academic_year}</div>
            </header>
            <table className="report-table score-table">
              <colgroup>
                <col style={{ width: "4.5%" }} />
                <col style={{ width: "26%" }} />
                {Array.from({ length: 8 }, (_, i) => <col key={`score-${i}`} style={{ width: "5.25%" }} />)}
                <col style={{ width: "7%" }} />
                <col style={{ width: "6%" }} />
                <col style={{ width: "7.25%" }} />
                <col style={{ width: "7.25%" }} />
              </colgroup>
              <thead>
                <tr><th rowSpan={3}>ที่</th><th rowSpan={3}>{subject.category} : {subject.name}<br />ชื่อ - นามสกุล</th><th colSpan={4}>ภาคเรียนที่ 1</th><th colSpan={4}>ภาคเรียนที่ 2</th><th rowSpan={3}><span className="vtext">คะแนนเฉลี่ย 2 ภาคเรียน</span></th><th rowSpan={3}><span className="vtext">ผลการเรียนตลอดปี</span></th><th colSpan={2} rowSpan={2}>สรุปผลการประเมิน</th></tr>
                <tr>{[1,2].flatMap(term => ["ระหว่างภาค","ปลายภาค","รวม","ผลการเรียน"].map(label => <th key={`${term}-${label}`}><span className="vtext">{label}</span></th>))}</tr>
                <tr>{[1,2].flatMap(term => [subject.midterm_max,subject.final_max,subject.midterm_max+subject.final_max,""].map((value,i) => <th key={`${term}-${i}`}>{value}</th>))}<th>ผ่าน</th><th>ไม่ผ่าน</th></tr>
              </thead>
              <tbody>
                {students.slice(pageIndex * 30, (pageIndex + 1) * 30).map((st) => {
                  const sc = scoreOf(st.id, subject.id);
                  const sem1Total = completeSum([sc?.sem1_mid, sc?.sem1_final]);
                  const sem2Total = completeSum([sc?.sem2_mid, sc?.sem2_final]);
                  const yearAvg = completeAverage([sem1Total, sem2Total]);
                  const res = { sem1Total, sem2Total, yearAvg, sem1Grade: scoreToGrade(sem1Total, criteria), sem2Grade: scoreToGrade(sem2Total, criteria), yearGrade: yearAvg === null ? null : sc?.override_grade ?? scoreToGrade(yearAvg, criteria) };
                  return (
                    <tr key={st.id}>
                      <td className="text-center">{st.no}</td>
                      <td>{fullName(st)}</td>
                      <td className="text-center">{sc?.sem1_mid ?? "-"}</td>
                      <td className="text-center">{sc?.sem1_final ?? "-"}</td>
                      <td className="text-center">{res.sem1Total ?? "-"}</td>
                      <td className="text-center font-semibold">{gradeText(res.sem1Grade) || "-"}</td>
                      <td className="text-center">{sc?.sem2_mid ?? "-"}</td>
                      <td className="text-center">{sc?.sem2_final ?? "-"}</td>
                      <td className="text-center">{res.sem2Total ?? "-"}</td>
                      <td className="text-center font-semibold">{gradeText(res.sem2Grade) || "-"}</td>
                      <td className="text-center">{n2(res.yearAvg)}</td>
                      <td className="text-center font-bold">{gradeText(res.yearGrade) || "-"}</td>
                      <td className="text-center">{res.yearGrade === null ? "-" : res.yearGrade > 0 ? "✓" : ""}</td>
                      <td className="text-center">{res.yearGrade === null ? "-" : res.yearGrade === 0 ? "✓" : ""}</td>
                    </tr>
                  );
                })}
                {Array.from({ length: Math.max(0, 30 - students.slice(pageIndex * 30, (pageIndex + 1) * 30).length) }).map((_, i) => (
                  <tr key={`b${i}`}>
                    <td className="text-center">{pageIndex * 30 + students.slice(pageIndex * 30, (pageIndex + 1) * 30).length + i + 1}</td>
                    <td></td><td></td><td></td><td></td><td></td>
                    <td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="score-note">
              คะแนนเต็ม: ระหว่างภาค {subject.midterm_max} + ปลายภาค {subject.final_max} = {subject.midterm_max + subject.final_max}
            </div>
          </div>
        )))}
        {subjects.length === 0 && (
          <div className="print-page text-center text-slate-400 pt-20">ยังไม่มีรายวิชา</div>
        )}
      </div>
    </>
  );
}
