import { createClient } from "@/lib/supabase/server";
import type { Student, Subject, SubjectScore, GradeCriterion } from "@/lib/types";
import GradesClient from "./GradesClient";
import { curriculumTables, transferAsSubject } from "@/lib/curriculum";
import type { TransferSubject } from "@/lib/types";

export default async function GradesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ curriculum?: string }>;
}) {
  const { id } = await params;
  const curriculum = (await searchParams).curriculum === "2560" ? "2560" : "2568";
  const tables = curriculumTables(curriculum);
  const supabase = await createClient();
  const { data: classroom } = await supabase.from("classes").select("school_id").eq("id", id).single();

  const [{ data: subjects, error: subjectError }, { data: students }, { data: scores, error: scoreError }, { data: criteria }] =
    await Promise.all([
      supabase.from(tables.subjects).select("*").eq("class_id", id).order("order_no"),
      supabase.from("students").select("*").eq("class_id", id).order("no"),
      supabase
        .from(tables.scores)
        .select("*, students!inner(class_id)")
        .eq("students.class_id", id),
      supabase.from("grade_criteria").select("*").eq("school_id", classroom?.school_id ?? -1).order("sort"),
    ]);

  if (subjectError || scoreError) return <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-900">ยังโหลดข้อมูลคะแนนหลักสูตร {curriculum} ไม่สำเร็จ กรุณาตรวจสิทธิ์และการติดตั้งฐานข้อมูลก่อนกรอกคะแนน</div>;

  return (
    <GradesClient
      classId={id}
      curriculum={curriculum}
      subjects={curriculum === "2560" ? ((subjects as TransferSubject[]) ?? []).filter(s => s.enabled).map(transferAsSubject) : (subjects as Subject[]) ?? []}
      students={(students as Student[]) ?? []}
      scores={(scores as SubjectScore[]) ?? []}
      criteria={(criteria as GradeCriterion[]) ?? []}
    />
  );
}
