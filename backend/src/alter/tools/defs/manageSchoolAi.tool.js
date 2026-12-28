/**
 * 학교 AI 권한·스킬 자료(관리자, #1159 P1-5): 학교 관리 「AI」 탭에서 하는 일을 확인 카드로 한다.
 *  - 교사·학생 역할마다 Alter를 쓸 수 있는지(기본값)
 *  - 사람별 예외(허용·비허용, 예외가 기본값보다 앞선다)
 *  - 스킬(챗봇·수업·평가…)마다 연결할 학교 공식 라이브러리 항목
 *
 * 저장은 AI 탭과 같은 컨트롤러(controllers/schools.js updateAiConfig)를 같은 사용자로 부른다.
 * 라우트 미들웨어(isAdManager + requireSchoolManagerParam + requireAcademyAlter)는
 * hasAnySchoolManagerRole·isSchoolManager·academyAlterOn으로 카드 전과 저장 전에 다시 본다.
 * 예외로 지정할 사람은 화면처럼 이번 학기 등록에서 코드가 정한다. 같은 이름이 둘 이상이면 묻는다.
 * 연결할 항목은 화면처럼 학교 공식 항목 가운데 그 스킬 태그가 있거나 태그가 없는 것만이다.
 * 학교 AI 설정이 아직 비어 있으면 Alter 권한은 학기 AI 권한을 따른다. 처음 저장하면 학교 설정이 앞서게 되므로 카드에 적는다.
 * 저장한 뒤 요청한 관리자 본인이 Alter를 못 쓰게 되면 카드에 적는다.
 */

import { schoolTabPath } from "../lib/screenPaths.js";
import { listParam, saidField, say, sayAs, sayDone, sayField, sayJoin, sayParts, sayValueAs } from "../../core/say.js";
import { createHash } from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { findAiPermissionException, hasSchoolAiPermissionAuthority } from "../../../services/aiPermission.js";
import { defineTool } from "../defineTool.js";
import { readPreread } from "../lib/readPreread.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { SCHOOL_AI_SKILL_LABELS, skillWordOf } from "../lib/aiSkillLabels.js";
import { loadAiSchool as loadSchool, schoolAiGate } from "../lib/schoolAiAccess.js";
import { loadSchoolMembers } from "../lib/schoolMembers.js";
import { loadSeasonRegistrations } from "../lib/seasonSetup.js";
import { nearNames } from "../lib/targets.js";

const MAX_ITEMS_PER_SKILL = 20;
const MAX_PEOPLE = 50;
const SHOW_NAMES = 8;
const NOT_MANAGER = "학교 AI 권한과 스킬 자료는 그 학교 관리자만 바꿀 수 있습니다.";
const ALTER_OFF = "이 학원은 Alter가 꺼져 있어 학교 AI 설정을 바꿀 수 없습니다.";

const SKILL_LABELS = SCHOOL_AI_SKILL_LABELS;
const SKILL_IDS = Object.keys(SKILL_LABELS);
// 구성원(member)은 학기에 등록되지 않은 사람. 활성 학기가 없는 학교에서만 쓴다(services/schoolRole.js).
const ROLE_LABELS = { teacher: "교사", student: "학생", member: "구성원" };

const input = z
  .object({
    action: z
      .enum(["show", "set_role", "set_people", "remove_people", "link", "unlink"])
      .describe("show 지금 설정 보기, set_role 역할 기본 허용, set_people 사람별 예외(허용·비허용), remove_people 예외 지우기, link 스킬에 라이브러리 항목 연결, unlink 연결 빼기"),
    audience: z.enum(["teacher", "student", "member"]).optional().describe("set_role 역할(teacher 교사, student 학생, member 미등록 구성원)"),
    allowed: z.boolean().optional().describe("set_role·set_people에서 허용(true)·비허용(false)"),
    people: z.array(z.string().trim().min(1).max(40)).max(MAX_PEOPLE).optional().describe("set_people·remove_people 대상 이름이나 아이디(이번 학기 등록에서 찾음)"),
    skill: z
      .enum(SKILL_IDS)
      .optional()
      .describe("link·unlink 스킬: chat 챗봇, syllabus-draft 수업, evaluation-draft 평가, archive-draft 기록, document-draft 문서, document-review 문서 점검, form-response-draft 응답, activity-draft 활동, form-draft 양식, deck-draft 발표, sheet-draft 시트, site-draft 홈페이지, search 검색"),
    items: z.array(z.string().trim().min(1).max(120)).max(MAX_ITEMS_PER_SKILL).optional().describe("link·unlink 라이브러리 항목 제목"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const pinOf = (parts) => createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 12);
const allowText = (value) => (value ? "허용" : "비허용");
const allowTo = (value) => (value ? "허용으로" : "비허용으로");
/** 앞말에 맞는 조사를 붙인다(「교사는」「이학생(lee01, 학생)을」). */
const withParticle = (word, pair) => `${word}${particle(word, pair)}`;
const namesText = (rows) =>
  rows.length > SHOW_NAMES ? `${rows.slice(0, SHOW_NAMES).map((row) => row.userName).join(", ")} 외 ${rows.length - SHOW_NAMES}명` : rows.map((row) => row.userName).join(", ");
const namesParam = (rows) => listParam(rows.slice(0, SHOW_NAMES).map((row) => row.userName), rows.length);
const whoLine = (row) => `${row.userName}(${[row.userId, ROLE_LABELS[row.role] || row.role].filter(Boolean).join(", ")})`;

const cleanPermission = (permission = {}) => ({
  teacher: Boolean(permission?.teacher),
  student: Boolean(permission?.student),
  member: Boolean(permission?.member),
  exceptions: (Array.isArray(permission?.exceptions) ? permission.exceptions : []).map((ex) => ({
    user: String(ex?.user || ""),
    userId: String(ex?.userId || ""),
    userName: String(ex?.userName || ""),
    isAllowed: Boolean(ex?.isAllowed),
  })),
});
const linkedIds = (school, skill) => (school?.aiConfig?.skills?.[skill]?.libraryItemIds || []).map(String);

/** 학교 공식 라이브러리 항목(화면의 「적용할 라이브러리 항목」 후보). */
const loadOfficialItems = async (ctx, schoolId) => {
  if (ctx.deps?.loadOfficialItems) return ctx.deps.loadOfficialItems(schoolId);
  const { listLibraryItems } = await import("../../../services/aiLibrary.js");
  return listLibraryItems({ academyId: ctx.academyId, schoolId, userId: ctx.user?._id, visibility: "school" });
};

const forSkill = (items, skill) => items.filter((item) => !(item.skillTags || []).length || (item.skillTags || []).map(String).includes(skill));

/** 요청한 관리자 본인이 이 설정에서 Alter를 쓸 수 있는지(policy/access.js와 같은 판정, 관리자는 교사 역할). */
const selfAllowed = (user, permission) => {
  const exception = findAiPermissionException(permission.exceptions, user);
  return exception ? Boolean(exception.isAllowed) : Boolean(permission.teacher);
};

const permissionText = (permission) => {
  const base = `역할 기본값: 교사 ${allowText(permission.teacher)}, 학생 ${allowText(permission.student)}, 구성원(학기 없는 학교) ${allowText(permission.member)}.`;
  const group = (allowed) => permission.exceptions.filter((ex) => ex.isAllowed === allowed);
  const part = (rows, word) => (rows.length ? ` 예외 ${word} ${rows.length}명: ${namesText(rows)}.` : "");
  const exceptions = permission.exceptions.length ? `${part(group(true), "허용")}${part(group(false), "비허용")}` : " 사람별 예외는 없습니다.";
  return `${base}${exceptions}`;
};

const skillsText = (school, items) => {
  const byId = new Map(items.map((item) => [idText(item), item]));
  const rows = SKILL_IDS.map((skill) => {
    const titles = linkedIds(school, skill).map((id) => byId.get(id)?.title).filter(Boolean);
    return titles.length ? `${SKILL_LABELS[skill]}: ${titles.join(", ")}` : "";
  }).filter(Boolean);
  return rows.length ? `스킬별 연결 항목: ${rows.join(" / ")}.` : "스킬에 연결한 라이브러리 항목이 없습니다.";
};

/** 이름·아이디를 이번 학기 등록으로 바꾼다. 같은 이름이 여럿이거나 없으면 오류. */
const resolvePeople = (registrations, people = [], where = "이번 학기 등록") => {
  const picked = new Map();
  for (const said of people) {
    const key = squash(said);
    const byId = registrations.filter((row) => squash(row.userId) === key);
    const hits = byId.length ? byId : registrations.filter((row) => squash(row.userName) === key);
    const unique = [...new Map(hits.map((row) => [String(row.user), row])).values()];
    if (!unique.length) {
      const near = nearNames(registrations.map((row) => row.userName), said);
      return { error: `${where}에 「${said}」 사람이 없습니다.${near.length ? ` 비슷한 이름: ${near.join(", ")}.` : ""} ${where}에 있는 사람만 AI 예외로 지정할 수 있습니다(학교 AI 탭과 같음).` };
    }
    if (unique.length > 1) return { error: `「${said}」 이름이 여럿입니다: ${unique.slice(0, 8).map(whoLine).join(", ")}. 누구인지 사용자에게 물으세요(아이디로 다시 부르면 됩니다).` };
    picked.set(String(unique[0].user), unique[0]);
  }
  if (!picked.size) return { error: "누구를 예외로 지정할지 people(이름·아이디)을 넣어 다시 부르세요." };
  return { rows: [...picked.values()] };
};

/** 항목 제목을 그 스킬 후보로 바꾼다. 정확히 같은 제목이 먼저, 없으면 제목 일부. */
const resolveItems = (candidates, items = [], skill) => {
  const picked = new Map();
  for (const said of items) {
    const key = squash(said);
    const exact = candidates.filter((item) => squash(item.title) === key);
    const hits = exact.length ? exact : candidates.filter((item) => squash(item.title).includes(key));
    if (!hits.length) {
      const list = candidates.length ? ` ${SKILL_LABELS[skill]} 스킬에 연결할 수 있는 학교 공식 항목: ${candidates.slice(0, 12).map((item) => `「${item.title}」`).join(", ")}.` : ` ${SKILL_LABELS[skill]} 스킬에 연결할 학교 공식 항목이 없습니다. Alter 라이브러리에서 학교 공식 지침·학습정보로 먼저 등록해야 합니다.`;
      return { error: `「${said}」 항목을 찾지 못했습니다.${list}` };
    }
    if (hits.length > 1) return { error: `「${said}」에 맞는 항목이 여럿입니다: ${hits.slice(0, 8).map((item) => `「${item.title}」`).join(", ")}. 어느 것인지 사용자에게 물으세요.` };
    picked.set(idText(hits[0]), hits[0]);
  }
  if (!picked.size) return { error: "연결할 항목 제목을 items에 넣어 다시 부르세요." };
  return { rows: [...picked.values()] };
};

/** 카드·저장·저장 뒤 확인이 같이 쓰는 판정. 바꿀 것이 없으면 same. */
const plan = async (ctx, data) => {
  const gate = await schoolAiGate(ctx, { notManager: NOT_MANAGER, alterOff: ALTER_OFF });
  if (gate.error) return { error: gate.error };
  const { school } = gate;
  const schoolName = String(school.schoolName || "이 학교");
  const permission = cleanPermission(school.aiConfig?.permission);
  const authority = hasSchoolAiPermissionAuthority(school);
  const items = await loadOfficialItems(ctx, idText(school));
  const pin = pinOf([permission, Object.fromEntries(SKILL_IDS.map((skill) => [skill, linkedIds(school, skill)]))]);
  const base = { school, permission, pin };
  const followsSeason = authority ? "" : " 지금은 학교 AI 설정이 비어 있어 Alter 권한은 학기 AI 권한을 따릅니다.";
  if (data.action === "show") {
    return { ...base, same: true, summary: `${schoolName} AI 설정. ${permissionText(permission)} ${skillsText(school, items)}${followsSeason}` };
  }

  if (data.action === "link" || data.action === "unlink") {
    if (!data.skill) return { error: "어느 스킬인지 skill을 넣어 다시 부르세요." };
    const label = SKILL_LABELS[data.skill];
    const current = linkedIds(school, data.skill);
    const candidates = data.action === "link" ? forSkill(items, data.skill) : items.filter((item) => current.includes(idText(item)));
    const resolved = resolveItems(candidates, data.items, data.skill);
    if (resolved.error) return { error: resolved.error };
    const ids = resolved.rows.map(idText);
    const next = data.action === "link" ? [...new Set([...current, ...ids])] : current.filter((id) => !ids.includes(id));
    const titles = resolved.rows.map((item) => `「${item.title}」`).join(", ");
    if (next.length === current.length && next.every((id, i) => id === current[i])) {
      return { ...base, same: true, summary: `${label} 스킬에 ${titles} 항목은 이미 ${data.action === "link" ? "연결돼" : "빠져"} 있습니다.` };
    }
    if (next.length > MAX_ITEMS_PER_SKILL) return { error: `한 스킬에는 항목을 ${MAX_ITEMS_PER_SKILL}개까지 연결합니다(지금 ${current.length}개). 몇 개를 뺀 뒤 더해 달라고 하세요.` };
    const byId = new Map(items.map((item) => [idText(item), item]));
    const after = next.map((id) => byId.get(id)?.title).filter(Boolean);
    const verb = data.action === "link" ? { now: "연결합니다", done: "연결했습니다" } : { now: "연결에서 뺍니다", done: "연결에서 뺐습니다" };
    const titlesParam = listParam(resolved.rows.slice(0, 3).map((item) => item.title), resolved.rows.length);
    return {
      ...base,
      body: { skills: { [data.skill]: { instructions: String(school.aiConfig?.skills?.[data.skill]?.instructions || ""), libraryItemIds: next } } },
      expect: { skill: data.skill, libraryItemIds: next },
      title: "학교 AI 스킬 자료 바꾸기",
      summary: sayAs(`${label} 스킬에 ${titles} 항목을 ${verb.now}.`, data.action === "link" ? "say.summary.skillItemsLink" : "say.summary.skillItemsUnlink", { ...skillWordOf(data.skill, label), titles: titlesParam }).text,
      did: sayDone(`${label} 스킬에 ${titles} 항목을 ${verb.done}.`, data.action === "link" ? "say.done.skillItemsLinked" : "say.done.skillItemsUnlinked", { ...skillWordOf(data.skill, label), titles: titlesParam }),
      card: {
        fields: [
          { label: "학교", value: schoolName },
          { label: "스킬", value: label },
          sayField("바뀜", sayValueAs(`${titles} ${verb.now}`, data.action === "link" ? "say.value.skillItemsLink" : "say.value.skillItemsUnlink", { titles: titlesParam })),
          saidField({ label: "바뀐 뒤", value: after.length ? after.join(", ") : "연결 항목 없음" }),
        ],
        note: say("say.note.skillLibraryLinked", skillWordOf(data.skill, label)).text,
      },
    };
  }

  const next = { ...permission, exceptions: [...permission.exceptions] };
  let what = "";
  let did = "";
  if (data.action === "set_role") {
    if (!data.audience || typeof data.allowed !== "boolean") return { error: "set_role에는 audience(teacher·student·member)와 allowed(true·false)를 넣어 다시 부르세요." };
    const label = ROLE_LABELS[data.audience];
    if (permission[data.audience] === data.allowed && authority) return { ...base, same: true, summary: `${withParticle(label, "은/는")} 이미 기본 ${allowText(data.allowed)}입니다. ${permissionText(permission)}` };
    next[data.audience] = data.allowed;
    const kept = permission.exceptions.filter((ex) => ex.isAllowed !== data.allowed).length;
    what = sayParts(`${label} 역할 기본값을 ${allowText(permission[data.audience])} → ${allowTo(data.allowed)} 바꿉니다.${kept ? ` 반대로 지정한 예외 ${kept}명은 그대로입니다.` : ""}`, [[`say.summary.aiRoleDefault.${data.allowed ? "allowed" : "blocked"}`, { roleSay: `say.word.role.${data.audience}` }], kept && ["say.note.permExceptions", { n: kept }]]);
    did = sayDone(`${label} 역할 기본값을 ${allowTo(data.allowed)} 바꿨습니다.`, `say.done.aiRoleDefault.${data.allowed ? "allowed" : "blocked"}`, { roleSay: `say.word.role.${data.audience}` });
  } else {
    const seasonId = idText(ctx.season?._id || ctx.seasonId);
    if (!seasonId && !ctx.place) return { error: "예외로 지정할 사람은 이번 학기 등록에서 찾습니다. 학기를 고른 화면에서 다시 요청해 달라고 하세요." };
    const resolved = resolvePeople((await (ctx.place ? loadSchoolMembers(ctx) : loadSeasonRegistrations(ctx, seasonId))) || [], data.people, ctx.place ? "이 학교 구성원" : undefined);
    if (resolved.error) return { error: resolved.error };
    const has = (row) => next.exceptions.findIndex((ex) => (ex.user && ex.user === String(row.user)) || (ex.userId && ex.userId === String(row.userId)));
    const changed = [];
    const skipped = [];
    if (data.action === "remove_people") {
      for (const row of resolved.rows) {
        const at = has(row);
        if (at < 0) skipped.push(row);
        else {
          next.exceptions.splice(at, 1);
          changed.push(row);
        }
      }
      if (!changed.length) return { ...base, same: true, summary: `${withParticle(namesText(skipped), "은/는")} AI 예외에 없습니다. ${permissionText(permission)}` };
      what = sayParts(`${namesText(changed)}의 AI 예외를 지웁니다(역할 기본값을 따름).${skipped.length ? ` 예외에 없던 ${withParticle(namesText(skipped), "은/는")} 그대로.` : ""}`, [["say.summary.aiExceptionRemove", { names: namesParam(changed) }], skipped.length && ["say.note.aiExceptionSkipped", { names: namesParam(skipped) }]]);
      did = sayDone(`${namesText(changed)}의 AI 예외를 지웠습니다.`, "say.done.aiExceptionRemoved", { names: namesParam(changed) });
    } else {
      if (typeof data.allowed !== "boolean") return { error: "set_people에는 allowed(true 허용·false 비허용)를 넣어 다시 부르세요." };
      for (const row of resolved.rows) {
        const at = has(row);
        if (at >= 0 && next.exceptions[at].isAllowed === data.allowed) {
          skipped.push(row);
          continue;
        }
        const entry = { user: String(row.user || ""), userId: String(row.userId || ""), userName: String(row.userName || ""), isAllowed: data.allowed };
        if (at >= 0) next.exceptions[at] = entry;
        else next.exceptions.push(entry);
        changed.push(row);
      }
      if (!changed.length) return { ...base, same: true, summary: `${withParticle(namesText(skipped), "은/는")} 이미 AI 예외 ${allowText(data.allowed)}입니다.` };
      what = sayParts(`${withParticle(changed.map(whoLine).join(", "), "을/를")} AI 예외 ${allowTo(data.allowed)} 지정합니다.${skipped.length ? ` 이미 ${allowText(data.allowed)}인 ${withParticle(namesText(skipped), "은/는")} 그대로.` : ""}`, [[`say.summary.aiException.${data.allowed ? "allowed" : "blocked"}`, { names: namesParam(changed) }], skipped.length && ["say.note.aiExceptionSkipped", { names: namesParam(skipped) }]]);
      did = sayDone(`${withParticle(namesText(changed), "을/를")} AI 예외 ${allowTo(data.allowed)} 지정했습니다.`, `say.done.aiException.${data.allowed ? "allowed" : "blocked"}`, { names: namesParam(changed) });
    }
  }
  const notes = [];
  if (!authority) notes.push("지금은 학교 AI 설정이 비어 있어 Alter 권한이 학기 AI 권한을 따릅니다. 이 카드로 저장하면 학기 AI 권한 대신 이 학교 설정을 따릅니다.");
  if (selfAllowed(ctx.user, permission) && !selfAllowed(ctx.user, next)) notes.push("이대로 저장하면 요청한 관리자 본인도 Alter를 쓸 수 없게 됩니다.");
  if (data.action === "set_role" && data.audience === "student" && data.allowed) notes.push("학생은 학원 플랜에서 학생 모드를 켰을 때만 Alter 대화를 쓸 수 있습니다.");
  notes.push("학교 관리 > 「AI」 탭의 권한 설정과 같은 곳에 저장합니다. 사람별 예외는 역할 기본값보다 앞섭니다.");
  return {
    ...base,
    body: { permission: next },
    expect: { permission: next },
    title: "학교 AI 권한 바꾸기",
    summary: what,
    did,
    card: {
      fields: [
        { label: "학교", value: schoolName },
        saidField({ label: "바뀜", value: what }),
        { label: "바뀐 뒤", value: permissionText(next) },
      ],
      note: sayJoin(notes, " "),
    },
  };
};

const schoolsApi = async (ctx) => ctx.deps?.schoolControllers || (await import("../../../controllers/schools.js"));

export default defineTool({
  name: "manage_school_ai", mcp: "off",
  label: "학교 AI 설정",
  activity: "학교 AI 설정을 준비하는 중",
  description:
    "학교 AI 탭: 설정 보기(show), 역할별 Alter 허용(set_role), 사람별 예외 허용·비허용(set_people)·지우기(remove_people), 스킬별 공식 라이브러리 항목 연결(link)·빼기(unlink). 학교 관리자만.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "school",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: ["학교 AI 탭: manage_school_ai."],
  include: (deps = {}) => wantsBoardWork(deps, "schoolAi"),
  preread: readPreread({ plan, read: { action: "show" }, heading: "학교 AI 지금 설정" }),
  async verify(ctx, data, done = {}) {
    if (!done.expect) return null;
    const school = await loadSchool(ctx);
    if (done.expect.permission) {
      const saved = cleanPermission(school?.aiConfig?.permission);
      return JSON.stringify(saved) === JSON.stringify(done.expect.permission) ? { ok: true } : { ok: false, note: "학교 AI 권한이 요청대로 바뀌지 않았습니다." };
    }
    const saved = linkedIds(school, done.expect.skill);
    return JSON.stringify(saved) === JSON.stringify(done.expect.libraryItemIds) ? { ok: true } : { ok: false, note: "스킬 연결 항목이 요청대로 바뀌지 않았습니다." };
  },
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    if (result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, title: result.title, input: data, pin: result.pin, card: result.card };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("INVALID_INPUT", 400, result.error);
    if (result.same) return { summary: result.summary };
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학교 AI 설정이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await schoolsApi(ctx);
    await callController(api.updateAiConfig, {
      user: ctx.user,
      params: { _id: idText(result.school) },
      body: result.body,
      label: "학교 AI 설정 저장",
      forbidden: NOT_MANAGER,
    });
    return {
      summary: result.did,
      expect: result.expect,
      links: [{ kind: "page", title: "학교 관리 「AI」 탭", path: schoolTabPath(result.school, "AI") }],
      refresh: "school",
    };
  },
});
