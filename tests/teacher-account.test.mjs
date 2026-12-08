import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const asUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const mocks = asUrl(`
 export const createClient = async () => globalThis.accountTest.actor;
 export const createAdminClient = () => globalThis.accountTest.admin;
 export const revalidatePath = () => {};
 export const requireAdmin = () => {};
 export const getActiveSchool = () => {};
 export const usernameToEmail = value => value.includes("@") ? value : value + "@grade.local";
`);
let source = ts.transpileModule(readFileSync(new URL("../src/app/(app)/teachers/actions.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
source = source.replace(/from "[^"]+"/g, `from "${mocks}"`);
const { updateTeacherAccount } = await import(asUrl(source));
const username = "1234567890123"; // synthetic fixture, never sent to a service
function setup(responses, authError = null, actorRole = "admin") {
  const updates = [], authUpdates = [];
  function query() {
    const next = () => { assert.ok(responses.length, "Unexpected database call"); return responses.shift(); };
    const q = {
      select: () => q, eq: () => q, neq: () => q,
      update: data => { updates.push(data); return q; },
      single: async () => next(), maybeSingle: async () => next(),
      then: resolve => resolve(next()),
    };
    return q;
  }
  globalThis.accountTest = {
    actor: { auth: { getUser: async () => ({ data: { user: { id: "admin" } } }) }, from: () => ({ select() { return this; }, eq() { return this; }, single: async () => ({ data: { id: "admin", role: actorRole } }) }) },
    admin: { from: query, auth: { admin: {
      getUserById: async id => ({ data: { user: { id, email: "old@grade.local" } } }),
      updateUserById: async (id, fields) => { authUpdates.push({ id, fields }); return { error: authError }; },
    } } },
  };
  return { updates, authUpdates };
}
let calls = setup([]);
assert.equal((await updateTeacherAccount("teacher-id", username, "short")).ok, false);
assert.equal(calls.authUpdates.length, 0);
assert.equal((await updateTeacherAccount("teacher-id", "invalid name", "different-password")).ok, false);
assert.equal((await updateTeacherAccount("teacher-id", "invalid@email", "different-password")).ok, false);
setup([], null, "teacher");
assert.equal((await updateTeacherAccount("teacher-id", username, username)).ok, false, "Teachers cannot modify accounts");
const target = { data: { id: "teacher-id", username: "old", role: "teacher" } };
calls = setup([target, { data: { id: "other-teacher" } }]);
assert.equal((await updateTeacherAccount("teacher-id", username, username)).ok, false);
assert.equal(calls.updates.length, 0, "Duplicate accounts remain untouched");
calls = setup([{ data: { ...target.data, role: "admin" } }]);
assert.equal((await updateTeacherAccount("teacher-id", username, username)).ok, false, "Admin accounts are excluded");
calls = setup([target, { data: null }, { data: { id: "teacher-id" } }]);
assert.equal((await updateTeacherAccount("teacher-id", username, username)).ok, true);
assert.deepEqual(calls.updates, [{ username }], "Only username changes; no foreign keys or teaching data change");
assert.deepEqual(calls.authUpdates, [{ id: "teacher-id", fields: { email: username + "@grade.local", password: username, email_confirm: true } }]);
calls = setup([target, { data: null }, { data: { id: "teacher-id" } }]);
assert.equal((await updateTeacherAccount("teacher-id", "teacher.school", "independent-password")).ok, true);
assert.deepEqual(calls.updates, [{ username: "teacher.school" }]);
assert.equal(calls.authUpdates[0].fields.password, "independent-password");
calls = setup([target, { data: null }, { data: { id: "teacher-id" } }]);
assert.equal((await updateTeacherAccount("teacher-id", "teacher@example.test", "independent-password")).ok, true);
assert.equal(calls.authUpdates[0].fields.email, "teacher@example.test");
calls = setup([target, { data: null }, { data: { id: "teacher-id" } }, { error: null }], { message: "Auth rejected update" });
assert.equal((await updateTeacherAccount("teacher-id", username, username)).ok, false);
assert.deepEqual(calls.updates, [{ username }, { username: "old" }], "Auth failure restores previous username");
delete globalThis.accountTest;
console.log("Teacher account tests passed: access, teacher scope, duplicates, unchanged UUID/data and failure rollback");
