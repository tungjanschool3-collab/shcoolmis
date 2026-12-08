"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Student } from "@/lib/types";
import { parseStudentsCsv } from "@/lib/student-csv";
import { usePasswordDelete } from "@/components/PasswordDeleteGuard";

type Row = Partial<Student> & { _key: string; _dirty?: boolean; _new?: boolean };

const PREFIXES = ["เด็กชาย", "เด็กหญิง", "นาย", "นางสาว"];
const ACTIVITY_LEVELS = ["ไม่ผ่าน", "ผ่าน"];
const QUALITY_LEVELS = ["กำหนด", "ผ่าน", "ดี", "ดีเยี่ยม"];

export default function StudentsClient({ classId, initial }: { classId: string; initial: Student[] }) {
  const supabase = createClient();
  const [rows, setRows] = useState<Row[]>(initial.map((s) => ({ ...s, _key: s.id })));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { requestDelete, deletePasswordDialog } = usePasswordDelete();

  function update(key: string, field: keyof Student, value: string | number) {
    setRows((rs) => rs.map((r) => (r._key === key ? { ...r, [field]: value, _dirty: true } : r)));
  }

  function addRow() {
    const nextNo = rows.reduce((m, r) => Math.max(m, r.no || 0), 0) + 1;
    setRows((rs) => [
      ...rs,
      {
        _key: `new-${Date.now()}-${Math.random()}`,
        _new: true,
        _dirty: true,
        class_id: classId,
        no: nextNo,
        student_code: "",
        national_id: "",
        prefix: "เด็กชาย",
        first_name: "",
        last_name: "",
        gender: "",
        status: "กำลังศึกษา",
        birth_date: "",
        blood_type: "",
        expected_basic_level: "ชำนาญ",
        expected_applied_level: "ชำนาญ",
        expected_activity_level: "ผ่าน",
        expected_characteristic_level: "กำหนด",
        expected_competency_level: "กำหนด",
      },
    ]);
  }

  async function importCsv(file: File) {
    setMsg(null);
    try {
      const buffer = await file.arrayBuffer();
      let text = new TextDecoder("utf-8").decode(buffer);
      if (text.includes("�")) text = new TextDecoder("windows-874").decode(buffer);

      const nextNo = rows.reduce((max, row) => Math.max(max, Number(row.no) || 0), 0) + 1;
      const imported = parseStudentsCsv(text, nextNo);
      const existingCodes = new Set(rows.map((row) => row.student_code?.trim()).filter(Boolean));
      const existingNationalIds = new Set(rows.map((row) => row.national_id?.trim()).filter(Boolean));
      const accepted: Row[] = [];
      let skipped = 0;

      for (const student of imported) {
        const duplicateCode = student.student_code && existingCodes.has(student.student_code);
        const duplicateNationalId = student.national_id && existingNationalIds.has(student.national_id);
        if (duplicateCode || duplicateNationalId) {
          skipped += 1;
          continue;
        }
        if (student.student_code) existingCodes.add(student.student_code);
        if (student.national_id) existingNationalIds.add(student.national_id);
        accepted.push({
          ...student,
          class_id: classId,
          _key: `csv-${Date.now()}-${accepted.length}`,
          _new: true,
          _dirty: true,
        });
      }

      if (!accepted.length) {
        setMsg(skipped ? "ไม่ได้นำเข้า: ข้อมูลซ้ำกับรายชื่อเดิมทั้งหมด" : "ไม่พบข้อมูลที่นำเข้าได้");
        return;
      }
      setRows((current) => [...current, ...accepted].sort((a, b) => (Number(a.no) || 0) - (Number(b.no) || 0)));
      setMsg(`นำเข้า ${accepted.length} คน รอตรวจสอบและกดบันทึก${skipped ? ` (ข้ามข้อมูลซ้ำ ${skipped} คน)` : ""}`);
    } catch (error) {
      setMsg(`นำเข้าไม่สำเร็จ: ${error instanceof Error ? error.message : "รูปแบบไฟล์ไม่ถูกต้อง"}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function downloadTemplate() {
    const csv = "\uFEFFเลขที่,เลขประจำตัว,เลขบัตรประชาชน,คำนำหน้า,ชื่อ,นามสกุล,เพศ,วันเกิด,หมู่เลือด,สถานะ\r\n1,65001,1234567890123,เด็กชาย,สมชาย,ใจดี,ชาย,01/01/2555,O,กำลังศึกษา\r\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "student-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function removeRow(key: string) {
    const row = rows.find((r) => r._key === key);
    if (!row) return;
    requestDelete({
      title: "ยืนยันการลบนักเรียน",
      description: row._new ? "ลบรายชื่อนักเรียนที่ยังไม่ได้บันทึก?" : "ลบนักเรียนคนนี้? คะแนนที่บันทึกไว้จะถูกลบด้วย",
      onVerified: async () => {
        if (row._new) {
          setRows((rs) => rs.filter((r) => r._key !== key));
          return;
        }
        const { error } = await supabase.from("students").delete().eq("id", row.id!);
        if (error) setMsg("ลบไม่สำเร็จ: " + error.message);
        else setRows((rs) => rs.filter((r) => r._key !== key));
      },
    });
  }

  async function saveAll() {
    setSaving(true);
    setMsg(null);
    const dirty = rows.filter((r) => r._dirty);
    let ok = true;
    for (const r of dirty) {
      const payload = {
        class_id: classId,
        no: Number(r.no) || 0,
        student_code: r.student_code || "",
        national_id: r.national_id || "",
        prefix: r.prefix || "",
        first_name: r.first_name || "",
        last_name: r.last_name || "",
        gender: r.gender || (r.prefix === "เด็กหญิง" || r.prefix === "นางสาว" ? "หญิง" : "ชาย"),
        status: r.status || "กำลังศึกษา",
        birth_date: r.birth_date || "",
        blood_type: r.blood_type || "",
        expected_basic_level: r.expected_basic_level || "ชำนาญ",
        expected_applied_level: r.expected_applied_level || "ชำนาญ",
        expected_activity_level: r.expected_activity_level || "ผ่าน",
        expected_characteristic_level: r.expected_characteristic_level || "กำหนด",
        expected_competency_level: r.expected_competency_level || "กำหนด",
      };
      if (r._new) {
        const { data, error } = await supabase.from("students").insert(payload).select("id").single();
        if (error) { ok = false; setMsg("บันทึกไม่สำเร็จ: " + error.message); break; }
        r.id = data!.id;
        r._new = false;
      } else {
        const { error } = await supabase.from("students").update(payload).eq("id", r.id!);
        if (error) { ok = false; setMsg("บันทึกไม่สำเร็จ: " + error.message); break; }
      }
      r._dirty = false;
    }
    setRows((rs) => [...rs]);
    setSaving(false);
    if (ok) setMsg("บันทึกข้อมูลนักเรียนแล้ว");
  }

  const dirtyCount = rows.filter((r) => r._dirty).length;

  return (
    <div className="space-y-4">
      {deletePasswordDialog}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-sm text-slate-500">นักเรียน {rows.length} คน</div>
        <div className="flex items-center gap-2">
          {msg && <span className="text-sm text-slate-500">{msg}</span>}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importCsv(file);
            }}
          />
          <button onClick={downloadTemplate} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            ดาวน์โหลด CSV ตัวอย่าง
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-100"
          >
            นำเข้า CSV
          </button>
          <button onClick={addRow} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            + เพิ่มนักเรียน
          </button>
          <button
            onClick={saveAll}
            disabled={saving || dirtyCount === 0}
            className="rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? "กำลังบันทึก..." : `บันทึก${dirtyCount ? ` (${dirtyCount})` : ""}`}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-x-auto">
        <table className="text-sm min-w-[1900px] w-full">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-2 py-2 w-14">เลขที่</th>
              <th className="px-2 py-2 w-24">เลขประจำตัว</th>
              <th className="px-2 py-2 w-36">เลขบัตร ปชช.</th>
              <th className="px-2 py-2 w-24">คำนำหน้า</th>
              <th className="px-2 py-2">ชื่อ</th>
              <th className="px-2 py-2">นามสกุล</th>
              <th className="px-2 py-2 w-24">วันเกิด</th>
              <th className="px-2 py-2 w-20">อายุ (ปี)</th>
              <th className="px-2 py-2 w-28">สถานะ</th>
              <th className="px-2 py-2 w-32">คาดหวัง<br />กิจกรรม</th>
              <th className="px-2 py-2 w-36">คาดหวัง<br />คุณลักษณะ</th>
              <th className="px-2 py-2 w-36">คาดหวัง<br />สมรรถนะ</th>
              <th className="px-2 py-2 w-12"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r._key} className={`border-t border-slate-100 ${r._dirty ? "bg-amber-50" : ""}`}>
                <td className="px-1 py-1"><Inp v={r.no} onC={(v) => update(r._key, "no", v)} w="w-12" type="number" /></td>
                <td className="px-1 py-1"><Inp v={r.student_code} onC={(v) => update(r._key, "student_code", v)} /></td>
                <td className="px-1 py-1"><Inp v={r.national_id} onC={(v) => update(r._key, "national_id", v)} /></td>
                <td className="px-1 py-1">
                  <select
                    value={r.prefix || ""}
                    onChange={(e) => update(r._key, "prefix", e.target.value)}
                    className="w-full rounded border border-slate-200 px-1 py-1"
                  >
                    <option value=""></option>
                    {PREFIXES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </td>
                <td className="px-1 py-1"><Inp v={r.first_name} onC={(v) => update(r._key, "first_name", v)} /></td>
                <td className="px-1 py-1"><Inp v={r.last_name} onC={(v) => update(r._key, "last_name", v)} /></td>
                <td className="px-1 py-1"><Inp v={r.birth_date} onC={(v) => update(r._key, "birth_date", v)} /></td>
                <td className="px-2 py-1 text-center font-medium text-slate-700">
                  {calculateAge(r.birth_date)}
                </td>
                <td className="px-1 py-1">
                  <select
                    value={r.status || "กำลังศึกษา"}
                    onChange={(e) => update(r._key, "status", e.target.value)}
                    className="w-full rounded border border-slate-200 px-1 py-1"
                  >
                    <option>กำลังศึกษา</option>
                    <option>ย้ายเข้า</option>
                    <option>ย้ายออก</option>
                    <option>พักการเรียน</option>
                  </select>
                </td>
                <td className="px-1 py-1"><LevelSelect value={r.expected_activity_level} options={ACTIVITY_LEVELS} onChange={(v) => update(r._key, "expected_activity_level", v)} /></td>
                <td className="px-1 py-1"><LevelSelect value={r.expected_characteristic_level} options={QUALITY_LEVELS} onChange={(v) => update(r._key, "expected_characteristic_level", v)} /></td>
                <td className="px-1 py-1"><LevelSelect value={r.expected_competency_level} options={QUALITY_LEVELS} onChange={(v) => update(r._key, "expected_competency_level", v)} /></td>
                <td className="px-1 py-1 text-center">
                  <button onClick={() => removeRow(r._key)} className="text-rose-500">✕</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={15} className="px-4 py-8 text-center text-slate-400">
                  ยังไม่มีนักเรียน — กด “เพิ่มนักเรียน”
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LevelSelect({ value, options, onChange }: { value: string | undefined; options: string[]; onChange: (value: string) => void }) {
  return (
    <select value={value || options[0]} onChange={(e) => onChange(e.target.value)} className="w-full rounded border border-slate-200 px-1 py-1">
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  );
}

function calculateAge(value: string | undefined): string {
  const input = value?.trim();
  if (!input) return "-";

  let day: number;
  let month: number;
  let year: number;
  const thaiDate = input.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  const isoDate = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (thaiDate) {
    day = Number(thaiDate[1]);
    month = Number(thaiDate[2]);
    year = Number(thaiDate[3]);
  } else if (isoDate) {
    year = Number(isoDate[1]);
    month = Number(isoDate[2]);
    day = Number(isoDate[3]);
  } else {
    return "-";
  }

  if (year >= 2400) year -= 543;
  const birthDate = new Date(year, month - 1, day);
  if (
    Number.isNaN(birthDate.getTime()) ||
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) {
    return "-";
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
  ) {
    age -= 1;
  }

  return age >= 0 && age <= 120 ? String(age) : "-";
}

function Inp({
  v,
  onC,
  w = "w-full",
  type = "text",
}: {
  v: string | number | undefined;
  onC: (val: string) => void;
  w?: string;
  type?: string;
}) {
  return (
    <input
      type={type}
      value={v ?? ""}
      onChange={(e) => onC(e.target.value)}
      className={`${w} rounded border border-slate-200 px-1.5 py-1`}
    />
  );
}
