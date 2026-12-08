"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getActiveSchool } from "@/lib/school-context";
import { usernameToEmail } from "@/lib/username";

async function assertAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("ไม่ได้เข้าสู่ระบบ");
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!data || !["platform_owner", "school_admin", "admin"].includes(data.role)) throw new Error("ต้องเป็นผู้ดูแลระบบ");
  return data;
}

async function assertCanManageUser(userId: string) {
  const actor = await assertAdmin();
  if (actor.role === "platform_owner" || actor.role === "admin") return actor;
  const supabase = await createClient();
  const activeSchool = await getActiveSchool(actor);
  const { data: target } = await supabase.from("school_memberships").select("role").eq("school_id", activeSchool?.id ?? -1).eq("user_id", userId).maybeSingle();
  if (!target || target.role === "school_admin") throw new Error("ไม่มีสิทธิ์จัดการบัญชีนี้");
  return actor;
}

export type ActionResult = { ok: boolean; error?: string };

export async function createTeacher(formData: FormData): Promise<ActionResult> {
  try {
    const profile = await requireAdmin();
    const activeSchool = await getActiveSchool(profile);
    if (!activeSchool) return { ok: false, error: "กรุณาเลือกโรงเรียนก่อนเพิ่มครู" };
    const account = String(formData.get("account") || "").trim().toLowerCase();
    const initialPassword = String(formData.get("initial_password") || "");
    const full_name = String(formData.get("full_name") || "").trim();
    const position = String(formData.get("position") || "").trim();
    const role = String(formData.get("role") || "teacher");

    if (!account) return { ok: false, error: "กรุณากรอกอีเมลหรือ username" };
    const isEmail = account.includes("@");
    if (!isEmail && !/^[a-z0-9._-]+$/.test(account)) {
      return { ok: false, error: "username ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดกลาง และขีดล่าง" };
    }
    if (!isEmail && initialPassword.length < 6) {
      return { ok: false, error: "บัญชี username ต้องกำหนดรหัสผ่านเริ่มต้นอย่างน้อย 6 ตัวอักษร" };
    }

    const admin = createAdminClient();
    const authEmail = usernameToEmail(account);
    const { data: created, error: createErr } = isEmail
      ? await admin.auth.admin.inviteUserByEmail(authEmail, {
          redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "https://shcoolmis.vercel.app"}/auth/callback?next=/set-password`,
          data: { full_name },
        })
      : await admin.auth.admin.createUser({
          email: authEmail,
          password: initialPassword,
          email_confirm: true,
          user_metadata: { full_name },
        });
    if (createErr || !created.user) {
      const msg = createErr?.message || "";
      if (msg.includes("registered")) return { ok: false, error: "ชื่อผู้ใช้นี้มีอยู่แล้ว" };
      return { ok: false, error: "สร้างบัญชีไม่สำเร็จ: " + msg };
    }

    const { error: profErr } = await admin.from("profiles").insert({
      id: created.user.id,
      school_id: activeSchool.id,
      username: account,
      full_name,
      position,
      role: role === "school_admin" ? "school_admin" : "teacher",
    });
    if (profErr) {
      // ย้อนกลับหากบันทึกโปรไฟล์ไม่สำเร็จ
      await admin.auth.admin.deleteUser(created.user.id);
      return { ok: false, error: "บันทึกข้อมูลครูไม่สำเร็จ: " + profErr.message };
    }

    const { error: memberError } = await admin.from("school_memberships").insert({
      school_id: activeSchool.id,
      user_id: created.user.id,
      role: role === "school_admin" ? "school_admin" : "teacher",
      status: "active",
    });
    if (memberError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return { ok: false, error: "ผูกบัญชีกับโรงเรียนไม่สำเร็จ: " + memberError.message };
    }

    revalidatePath("/teachers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function resetPassword(userId: string, newPassword: string): Promise<ActionResult> {
  try {
    await assertCanManageUser(userId);
    if (newPassword.length < 6) return { ok: false, error: "รหัสผ่านอย่างน้อย 6 ตัวอักษร" };
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(userId, { password: newPassword });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// แก้บัญชีเดิมโดยคง UUID ที่เชื่อมกับห้องเรียนและข้อมูลครูไว้
export async function updateTeacherAccount(userId: string, account: string, password: string): Promise<ActionResult> {
  try {
    await assertCanManageUser(userId);
    const username = account.trim().toLowerCase();
    if (!username || username.length > 254 || (username.includes("@")
      ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)
      : !/^[a-z0-9._-]+$/.test(username))) {
      return { ok: false, error: "กรอกอีเมล หรือชื่อผู้ใช้ที่ใช้อักษร a-z ตัวเลข จุด ขีดกลาง หรือขีดล่าง" };
    }
    if (password.length < 6) return { ok: false, error: "รหัสผ่านอย่างน้อย 6 ตัวอักษร และไม่จำเป็นต้องเหมือนชื่อผู้ใช้" };
    const admin = createAdminClient();
    const { data: target, error: targetError } = await admin.from("profiles").select("id, username, role").eq("id", userId).single();
    if (targetError || !target || target.role !== "teacher") return { ok: false, error: "ใช้การเปลี่ยนบัญชีนี้ได้เฉพาะบัญชีครู" };
    const { data: duplicate, error: duplicateError } = await admin.from("profiles").select("id").eq("username", username).neq("id", userId).maybeSingle();
    if (duplicateError) return { ok: false, error: "ตรวจชื่อผู้ใช้ซ้ำไม่สำเร็จ กรุณาลองใหม่" };
    if (duplicate) return { ok: false, error: "ชื่อผู้ใช้นี้มีบัญชีอยู่แล้ว กรุณาใช้ชื่ออื่น โดยเก็บบัญชีเดิมไว้ได้" };
    const { data: authData, error: authReadError } = await admin.auth.admin.getUserById(userId);
    if (authReadError || !authData.user) return { ok: false, error: "ไม่พบบัญชีเข้าสู่ระบบของครู" };
    const previousEmail = authData.user.email;
    if (!previousEmail) return { ok: false, error: "บัญชีนี้ไม่มีอีเมลสำหรับเข้าสู่ระบบ กรุณาติดต่อผู้ดูแล" };

    // จองชื่อก่อน แล้วเปลี่ยน Auth หาก Auth ไม่สำเร็จคืนชื่อเดิม
    const { error: profileError } = await admin.from("profiles").update({ username }).eq("id", userId).eq("username", target.username).select("id").single();
    if (profileError) return { ok: false, error: "บันทึกชื่อผู้ใช้ไม่สำเร็จ กรุณารีเฟรชแล้วลองใหม่" };
    const { error: authError } = await admin.auth.admin.updateUserById(userId, {
      email: usernameToEmail(username), password, email_confirm: true,
    });
    if (authError) {
      const { error: rollbackError } = await admin.from("profiles").update({ username: target.username }).eq("id", userId).eq("username", username);
      revalidatePath("/teachers");
      return { ok: false, error: rollbackError
        ? "เปลี่ยนบัญชีไม่สำเร็จและคืนชื่อเดิมไม่สำเร็จ กรุณาติดต่อผู้ดูแล บัญชีเข้าสู่ระบบเดิมยังคงอยู่"
        : "เปลี่ยนบัญชีไม่สำเร็จ คืนชื่อผู้ใช้เดิมแล้ว: " + authError.message };
    }
    revalidatePath("/teachers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setActive(userId: string, isActive: boolean): Promise<ActionResult> {
  try {
    await assertCanManageUser(userId);
    const admin = createAdminClient();
    const { error } = await admin.from("profiles").update({ is_active: isActive }).eq("id", userId);
    if (error) return { ok: false, error: error.message };
    // ปิดการเข้าสู่ระบบด้วยการ ban ผู้ใช้
    await admin.auth.admin.updateUserById(userId, {
      ban_duration: isActive ? "none" : "876000h",
    });
    revalidatePath("/teachers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteTeacher(userId: string): Promise<ActionResult> {
  try {
    const actor = await assertCanManageUser(userId);
    if (userId === actor.id) return { ok: false, error: "ลบบัญชีตัวเองไม่ได้" };
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/teachers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

