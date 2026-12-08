import { createClient } from "@/lib/supabase/server";
import type {
  ClassRoom,
  LearningOutcomeConfig,
  LearningOutcomeIndicator,
  LearningOutcomeQualityLevel,
  LearningOutcomeScore,
  Student,
  Subject,
} from "@/lib/types";
import LearningOutcomesClient from "./LearningOutcomesClient";
import { curriculumTables, transferAsSubject } from "@/lib/curriculum";
import type { TransferSubject } from "@/lib/types";

export default async function LearningOutcomesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ curriculum?: string }> }) {
  const { id } = await params;
  const curriculum = (await searchParams).curriculum === "2560" ? "2560" : "2568";
  const tables = curriculumTables(curriculum);
  const supabase = await createClient();
  const [{ data: classroom }, { data: subjects }, { data: students }] = await Promise.all([
    supabase.from("classes").select("*").eq("id", id).single(),
    supabase.from(tables.subjects).select("*").eq("class_id", id).eq(curriculum === "2560" ? "enabled" : "is_active", true).order("order_no"),
    supabase.from("students").select("*").eq("class_id", id).order("no"),
  ]);

  const subjectIds = (subjects ?? []).map((subject) => subject.id);
  const { data: configs, error: configError } = subjectIds.length
    ? await supabase.from(tables.configs).select("*").in("subject_id", subjectIds).order("term")
    : { data: [], error: null };
  const configIds = (configs ?? []).map((config) => config.id);
  const { data: indicators, error: indicatorError } = configIds.length
    ? await supabase.from(tables.indicators).select("*").in("config_id", configIds).order("order_no")
    : { data: [], error: null };
  const indicatorIds = (indicators ?? []).map((indicator) => indicator.id);
  const { data: scores, error: scoreError } = indicatorIds.length
    ? await supabase.from(tables.outcomeScores).select("*").in("indicator_id", indicatorIds)
    : { data: [], error: null };
  const { data: qualityLevels } = classroom?.school_id
    ? await supabase
        .from("learning_outcome_quality_levels")
        .select("*")
        .eq("school_id", classroom.school_id)
        .order("sort")
    : { data: [] };

  if (configError || indicatorError || scoreError) return <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-900">ยังโหลดผลลัพธ์การเรียนรู้หลักสูตร {curriculum} ไม่สำเร็จ กรุณาตรวจสิทธิ์และการติดตั้งฐานข้อมูลก่อนบันทึก</div>;

  return (
    <LearningOutcomesClient
      classId={id}
      curriculum={curriculum}
      schoolId={(classroom as ClassRoom | null)?.school_id ?? 0}
      subjects={curriculum === "2560" ? ((subjects as TransferSubject[]) ?? []).map(transferAsSubject) : (subjects as Subject[]) ?? []}
      students={(students as Student[]) ?? []}
      initialConfigs={(configs as LearningOutcomeConfig[]) ?? []}
      initialIndicators={(indicators as LearningOutcomeIndicator[]) ?? []}
      initialScores={(scores as LearningOutcomeScore[]) ?? []}
      initialQualityLevels={(qualityLevels as LearningOutcomeQualityLevel[]) ?? []}
    />
  );
}

