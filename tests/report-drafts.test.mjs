import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function moduleUrl(file, imports = {}) {
  let code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  for (const [name, url] of Object.entries(imports)) code = code.replaceAll(`"${name}"`, JSON.stringify(url));
  return `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
}
const { computeStudentReport, computeTransferReport, rankByGpaTransfer } = await import(moduleUrl("../src/lib/report-compute.ts", {
  "@/lib/grading": moduleUrl("../src/lib/grading.ts"),
  "@/lib/draft-report": moduleUrl("../src/lib/draft-report.ts"),
}));
const student = { id: "pupil", no: 1 };
const bundle = {
  school: null,
  subjects: [{ id: "a", credits: 1 }, { id: "b", credits: 1 }],
  criteria: [{ min_score: 0, grade_point: 0 }, { min_score: 50, grade_point: 1 }, { min_score: 80, grade_point: 4 }],
  subjectScores: ["a", "b"].map(subject_id => ({ student_id: student.id, subject_id, sem1_mid: 50, sem1_final: 30, sem2_mid: 50, sem2_final: 30 })),
  items: [{ id: "i", kind: "characteristic" }], assessmentScores: [],
  activities: [{ id: "activity" }], activityResults: [],
  transferSubjects: [{ id: "t", enabled: true, credits: 1 }],
  transferSources: ["a", "b"].map(subject_id => ({ transfer_subject_id: "t", subject_id })),
};
const original = structuredClone(bundle);
assert.equal(computeStudentReport(bundle, student, true).gpa, 4);
assert.equal(computeTransferReport(bundle, student, "year", true).rows[0].score, 80);
assert.deepEqual(bundle, original, "Report calculation must not mutate source data");
bundle.subjectScores[1].sem2_final = null;
let report = computeStudentReport(bundle, student, true);
assert.equal(report.rows[1].sem1Total, 80);
assert.equal(report.rows[1].sem2Total, null);
assert.equal(report.rows[1].yearAvg, null);
assert.equal(report.gpa, null);
let transfer = computeTransferReport(bundle, student, "year", true);
assert.equal(transfer.rows[0].score, null, "Missing source must not become a partial weighted average");
assert.equal(transfer.gpa, null);
assert.equal(rankByGpaTransfer([transfer]).has(student.id), false);
assert.equal(computeTransferReport(bundle, student, "1", true).rows[0].score, 80, "Complete first term remains printable as complete");
bundle.subjectScores = [];
assert.equal(computeStudentReport(bundle, student, true).rows[0].yearGrade, null);
bundle.subjectScores = original.subjectScores.map(row => ({ ...row, sem1_mid: 0, sem1_final: 0, sem2_mid: 0, sem2_final: 0 }));
report = computeStudentReport(bundle, student, true);
assert.equal(report.rows[0].yearAvg, 0);
assert.equal(report.gpa, 0, "An entered zero remains a real zero");
assert.equal(computeTransferReport(bundle, student, "year", true).rows[0].score, 0);
assert.equal(report.characteristicLevel, "");
assert.equal(report.activityOverall, "");
bundle.transferSources.push({ transfer_subject_id: "t", subject_id: "missing" });
assert.equal(computeTransferReport(bundle, student, "year", true).rows[0].score, null);
console.log("Individual and transfer draft tests passed: partial, missing, complete term, zero, rank and source preservation");
