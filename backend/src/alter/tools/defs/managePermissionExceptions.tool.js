/**
 * 학기 권한 예외(관리자, #1159 P1): 한 사람·한 학년만 수업 개설·수강신청·평가를 따로 열거나 닫는다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 학기 권한은 역할(교사·학생) 기본값(change_setting)과 사람별 예외로 된다. 예외는 기본값보다 앞서고,
 * 기본값을 바꿔도 예외로 지정한 사람은 그대로다(services/seasonPermissions.js applySeasonPermission).
 * 전에는 "3학년만 수강신청 열어 줘"에 쓸 도구가 없어 학기 전체 학생을 여는 카드가 되거나 화면 안내로 끝났다.
 * 저장은 학교 관리 > 학기 > 「권한」 탭과 같은 컨트롤러(controllers/seasons.js addPermissionException·removePermissionException·updatePermission)를
 * 같은 사용자로 부르고, 라우트 미들웨어(isAdManager + requireSeasonSchoolManager)는 policy/seasonAccess.js로 카드 전과 저장 전에 다시 본다.
 * 대상은 코드가 학기 등록에서 정한다(이름·아이디, 학년·반). 같은 이름이 둘 이상이면 묻는다.
 * only(그 사람들만): 허용 예외를 넣은 뒤 대상 역할의 기본값을 닫는다. 기본값이 닫히는 사람 수를 카드에 적는다.
 * all(remove만): 대상은 지금 예외 목록 그대로다. 「모두 풀어 줘」에 모델이 앞 카드의 「사랑01~08 외 6명」을 보고 이름을
 * 지어 넣어 14명 중 10명만 지우고 예외 없는 다른 학생을 건너뜀으로 적었다(#1705). 목록에 있는 것을 코드가 고른다.
 */

import { createHash } from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { canManageSeason, canManageSeasons } from "../../policy/seasonAccess.js";
import { SEASON_PERMISSION_LABELS, getSeasonPermissionField } from "../../../services/seasonPermissions.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { gradeGroupLabel, inGradeGroup, splitGradeGroup } from "../lib/gradeRoster.js";
import { loadSchoolSeasons, loadSeasonRegistrations, pickSeason, seasonAdminPath, seasonLabel } from "../lib/seasonSetup.js";
import { nearNames, targetError } from "../lib/targets.js";
import { replanCheck } from "../lib/verifySaved.js";
import { listParam, say, sayAs, sayDone, sayField, sayJoin, sayParts, sayValue, sayValueAs, sayWord } from "../../core/say.js";

const MAX_TARGETS = 200;
const SHOW_NAMES = 8;
const ROLE_LABEL = { teacher: "교사", student: "학생" };
const ACTION_LABEL = { allow: "허용", block: "막음" };
const VERB = { allow: ["허용합니다", "허용했습니다", "허용돼 있습니다"], block: ["막습니다", "막았습니다", "막혀 있습니다"] };

const input = z
  .object({
    permission: z.enum(["syllabus", "enrollment", "evaluation"]).describe("syllabus 수업 개설, enrollment 수강신청, evaluation 평가"),
    action: z
      .enum(["list", "allow", "block", "remove"])
      .describe("list 보기, allow 허용, block 막음, remove 예외 지우기(기본값으로)"),
    people: z.array(z.string().trim().min(1).max(40)).max(100).optional().describe("이름이나 아이디"),
    grades: z.array(z.string().trim().min(1).max(20)).max(10).optional().describe("학년·반(예: 3학년, 2학년 1반)"),
    only: z.boolean().optional().describe("allow에서 그 사람들만: 대상 역할 기본값을 닫음"),
    all: z.boolean().optional().describe("remove에서 지금 예외 전부(「모두 풀어 줘」, people·grades 없이)"),
    semester: z.string().trim().max(60).optional().describe("학기 이름이나 「다음 학기」. 비우면 지금 학기"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const pinOf = (parts) => createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 12);
const onOff = (value) => (value ? "열림" : "닫힘");
const namesText = (rows) =>
  rows.length > SHOW_NAMES
    ? `${rows.slice(0, SHOW_NAMES).map((row) => row.userName).join(", ")} 외 ${rows.length - SHOW_NAMES}명`
    : rows.map((row) => row.userName).join(", ");
const namesParam = (rows) => listParam(rows.slice(0, SHOW_NAMES).map((row) => row.userName), rows.length);
const whoLine = (row) =>
  `${row.userName}(${row.userId}, ${ROLE_LABEL[row.role] || row.role}${row.role === "student" ? ` ${gradeGroupLabel(row.grade, row.group)}`.trimEnd() : ""})`;

/** 말한 이름·아이디와 학년·반을 학기 등록으로 바꾼다. 같은 이름이 여럿이거나 없으면 오류. */
const resolveTargets = (registrations, data) => {
  const picked = new Map();
  for (const said of data.people || []) {
    const key = squash(said);
    const byId = registrations.filter((row) => squash(row.userId) === key);
    const hits = byId.length ? byId : registrations.filter((row) => squash(row.userName) === key);
    if (!hits.length) {
      const near = nearNames(registrations.map((row) => row.userName), said);
      return { error: `이 학기 등록에 「${said}」 사람이 없습니다.${near.length ? ` 비슷한 이름: ${near.join(", ")}.` : ""} 학기에 등록된 사람만 예외로 지정할 수 있습니다.` };
    }
    if (hits.length > 1) return { error: `「${said}」 이름이 여럿입니다: ${hits.slice(0, 8).map(whoLine).join(", ")}. 누구인지 사용자에게 물으세요(아이디로 다시 부르면 됩니다).` };
    picked.set(idText(hits[0]), hits[0]);
  }
  for (const said of data.grades || []) {
    const { grade, classroom } = splitGradeGroup(said);
    if (!grade) return { error: `「${said}」에서 학년을 읽지 못했습니다(예: 3학년, 2학년 1반).` };
    const rows = registrations.filter((row) => row.role === "student" && inGradeGroup(row, grade, classroom));
    if (!rows.length) return { error: `이 학기에 ${gradeGroupLabel(grade, classroom)} 학생이 없습니다. 학년·반을 확인해 달라고 하세요.` };
    for (const row of rows) picked.set(idText(row), row);
  }
  const targets = [...picked.values()].sort((a, b) => String(a.userName).localeCompare(String(b.userName)));
  if (!targets.length) return { error: "누구를 예외로 지정할지 people(이름·아이디)이나 grades(학년·반)를 넣어 다시 부르세요. 지금 예외를 모두 지우려면 remove + all입니다." };
  if (targets.length > MAX_TARGETS) return { error: `대상이 ${targets.length}명으로 너무 많습니다(${MAX_TARGETS}명까지). 이만큼이면 학기 기본값(change_setting)을 바꾸는 편이 맞는지 사용자에게 물으세요.` };
  return { targets };
};

const listText = (label, setting) => {
  const exceptions = setting.exceptions || [];
  const base = `${label} 권한 기본값: 교사 ${onOff(setting.teacher)}, 학생 ${onOff(setting.student)}.`;
  if (!exceptions.length) return `${base} 예외로 따로 지정한 사람은 없습니다.`;
  const group = (allowed) => exceptions.filter((ex) => Boolean(ex.isAllowed) === allowed);
  const part = (rows, word) => (rows.length ? ` 예외 ${word} ${rows.length}명: ${namesText(rows)}.` : "");
  return `${base}${part(group(true), "허용")}${part(group(false), "막음")}`;
};

/** all: 지금 예외 목록을 대상 줄로 바꾼다(_id는 예외의 학기 등록, 저장이 그 등록으로 지운다). */
const exceptionTargets = (setting) =>
  (setting.exceptions || [])
    .map((ex) => ({ _id: ex.registration, userId: ex.userId, userName: ex.userName, role: ex.role }))
    .sort((a, b) => String(a.userName).localeCompare(String(b.userName)));

/** 카드·저장·저장 뒤 확인이 같이 쓰는 판정. 바꿀 것이 없으면 same. */
const plan = async (ctx, data) => {
  if (!canManageSeasons(ctx.user)) return { error: "학기 권한 예외는 학교 관리자만 바꿀 수 있습니다." };
  const seasons = (await loadSchoolSeasons(ctx)).filter((season) => canManageSeason(ctx.user, season));
  const picked = pickSeason(seasons, data.semester || "", String(ctx.season?._id || ctx.seasonId || ""));
  if (picked.error) return targetError(ctx, picked);
  const season = picked.row;
  const field = getSeasonPermissionField(data.permission);
  const setting = season[field] || { teacher: false, student: false, exceptions: [] };
  const label = SEASON_PERMISSION_LABELS[data.permission];
  const where = `${seasonLabel(season)} ${label}`;
  if (data.action === "list") return { same: true, summary: `${seasonLabel(season)} ${listText(label, setting)}` };
  if (data.only && data.action !== "allow") return { error: "only(그 사람들만)는 allow와 함께만 씁니다." };
  if (data.all && data.action !== "remove") return { error: "all(지금 예외 전부)은 remove와 함께만 씁니다." };
  if (data.all && (data.people?.length || data.grades?.length)) return { error: "all은 people·grades 없이 씁니다(지금 예외 전부를 지움)." };
  if (data.all && !(setting.exceptions || []).length) return { same: true, summary: `${where} 권한: 예외로 따로 지정한 사람이 없습니다. 바꿀 것이 없어 카드를 만들지 않았습니다.` };
  const registrations = data.all ? [] : await loadSeasonRegistrations(ctx, idText(season));
  const resolved = data.all ? { targets: exceptionTargets(setting) } : resolveTargets(registrations || [], data);
  if (resolved.error) return { error: resolved.error };
  const byUser = new Map((setting.exceptions || []).map((ex) => [String(ex.userId), ex]));
  const want = data.action === "allow";
  const changes = [];
  const skipped = [];
  for (const row of resolved.targets) {
    const ex = byUser.get(String(row.userId));
    if (data.action === "remove") (ex ? changes : skipped).push(row);
    else if (ex && Boolean(ex.isAllowed) === want) skipped.push(row);
    else changes.push(row);
  }
  const roles = [...new Set(resolved.targets.map((row) => row.role))].filter((role) => role in ROLE_LABEL);
  const closing = data.only ? roles.filter((role) => setting[role]) : [];
  const targetIds = new Set(resolved.targets.map(idText));
  const closedOthers = closing.length
    ? registrations.filter((row) => closing.includes(row.role) && !targetIds.has(idText(row)) && !byUser.has(String(row.userId)))
    : [];
  const keptAllowed = data.only ? (setting.exceptions || []).filter((ex) => ex.isAllowed && roles.includes(ex.role) && !targetIds.has(String(ex.registration))) : [];
  if (!changes.length && !closing.length) {
    const word = data.action === "remove" ? "예외가 없습니다" : `이미 예외로 ${VERB[data.action][2]}`;
    return { same: true, summary: `${where} 권한: ${namesText(skipped)} 모두 ${word}. 바꿀 것이 없어 카드를 만들지 않았습니다.` };
  }
  const nowOf = (row) => {
    const ex = byUser.get(String(row.userId));
    return ex ? Boolean(ex.isAllowed) : Boolean(setting[row.role]);
  };
  const afterOf = (row) => (data.action === "remove" ? Boolean(setting[row.role]) : want);
  const moved = changes.filter((row) => nowOf(row) !== afterOf(row));
  const verb = data.action === "remove" ? "의 예외를 지웁니다" : `을 예외로 ${VERB[data.action][0]}`; // 「…을 예외를」 겹친 조사(#1159 37R)
  const fields = [
    sayField("대상", sayValueAs(`${changes.length}명: ${namesText(changes)}`, "say.value.peopleNamed", { n: changes.length, names: namesParam(changes) })),
    sayField("바뀜", sayWord(`say.word.exception.${data.action}`)),
    sayField("지금과 달라지는 사람", moved.length < changes.length ? sayValueAs(`${moved.length}명(나머지 ${changes.length - moved.length}명은 지금 값과 같고 기본값이 바뀌어도 그대로 둠)`, "say.value.peopleMovedRest", { n: moved.length, rest: changes.length - moved.length }) : sayValue("say.value.people", { n: moved.length })),
    ...closing.map((role) => sayField(say(role === "teacher" ? "say.label.teacherDefault" : "say.label.studentDefault"), sayValueAs(`열림 → 닫힘(대상 밖 ${ROLE_LABEL[role]} ${closedOthers.filter((row) => row.role === role).length}명이 닫힘)`, "say.value.defaultCloses", { roleSay: `say.word.role.${role}`, n: closedOthers.filter((row) => row.role === role).length }))),
    ...(skipped.length ? [sayField("건너뜀", sayValueAs(`${skipped.length}명: ${namesText(skipped)}(${data.action === "remove" ? "예외 없음" : "이미 같은 예외"})`, data.action === "remove" ? "say.value.skippedNoException" : "say.value.skippedSameException", { n: skipped.length, names: namesParam(skipped) }))] : []),
  ];
  const notes = [
    say("say.note.exceptionFirst").text,
    ...(keptAllowed.length ? [sayAs(`대상 밖인데 이미 예외로 허용된 ${keptAllowed.length}명(${namesText(keptAllowed)})은 그대로 열려 있습니다.`, "say.note.exceptionKeptOpen", { n: keptAllowed.length, names: namesParam(keptAllowed) }).text] : []),
    say("say.note.exceptionWhere").text,
  ];
  const pin = pinOf([
    idText(season),
    setting.teacher,
    setting.student,
    (setting.exceptions || []).map((ex) => [String(ex.userId), Boolean(ex.isAllowed)]).sort(),
    changes.map(idText),
  ]);
  return {
    season,
    changes,
    closing,
    title: sayAs(`${label} 권한 예외`, `say.title.permException.${data.permission}`).text,
    summary: sayParts(`${where} 권한: ${changes.length}명(${namesText(changes)})${verb}.${closing.length ? ` ${closing.map((role) => ROLE_LABEL[role]).join("·")} 기본값을 닫힘으로 바꿔 대상 밖 ${closedOthers.length}명은 닫힙니다.` : ""}${skipped.length ? ` 건너뜀 ${skipped.length}명.` : ""}`, [[`say.summary.permException.${data.action}`, { season: seasonLabel(season), permSay: `say.word.perm.${data.permission}`, n: changes.length, names: namesParam(changes) }], closing.length && ["say.note.defaultsClose", { rolesSays: closing.map((role) => `say.word.role.${role}`).join(","), n: closedOthers.length }], skipped.length && ["say.note.skippedCount", { n: skipped.length }]]),
    input: { ...data, semester: idText(season) },
    pin,
    card: { fields: fields.slice(0, 12), note: sayJoin(notes, " ") },
  };
};

const seasonsApi = async (ctx) => ctx.deps?.seasonControllers || (await import("../../../controllers/seasons.js"));

export default defineTool({
  name: "manage_permission_exceptions", mcp: "off",
  label: "학기 권한 예외",
  activity: "학기 권한 예외를 준비하는 중",
  description:
    "학기 권한(수업 개설·수강신청·평가)을 사람·학년·반별 예외로 열거나(allow) 닫거나(block) 지웁니다(remove). list는 기본값과 예외 읽기. 「3학년만 수강신청」은 allow + only.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "season",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "사람·학년별 학기 권한 예외(「3학년만 수강신청」은 only)는 manage_permission_exceptions, 교사·학생 전체 기본값은 change_setting.",
  ],
  include: (deps = {}) => wantsBoardWork(deps, "adminSetup"),
  verify: replanCheck(plan, "학기 권한 예외가 요청대로 바뀌지 않았습니다.", (data) => data.action === "list"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.ask ? { ask: result.ask } : {}) };
    if (result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, title: result.title, input: result.input, pin: result.pin, card: result.card };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("INVALID_INPUT", 400, result.error);
    if (result.same) return { summary: result.summary };
    if (!canManageSeason(ctx.user, result.season)) throw new AlterError("FORBIDDEN", 403, "이 학기를 바꿀 권한이 없어졌습니다.");
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학기 권한이나 예외가 바뀌었습니다. 다시 요청해 주세요.");
    const api = await seasonsApi(ctx);
    const params = { _id: idText(result.season), type: data.permission };
    const saveError = { label: "학기 권한 예외 저장", forbidden: "학기 권한은 학교 관리자만 바꿀 수 있습니다." };
    const done = [];
    const failed = [];
    for (const row of result.changes) {
      try {
        if (data.action === "remove") await callController(api.removePermissionException, { user: ctx.user, params, query: { registration: idText(row) }, ...saveError });
        else await callController(api.addPermissionException, { user: ctx.user, params, body: { registration: idText(row), isAllowed: data.action === "allow" }, ...saveError });
        done.push(row);
      } catch (err) {
        failed.push(`${row.userName}(${err?.message || "저장하지 못함"})`);
      }
    }
    // 기본값은 예외를 다 넣은 뒤에 닫는다: 예외로 지정한 등록은 기본값을 바꿔도 그대로라 대상이 같이 닫히지 않는다.
    const closed = [];
    if (result.closing.length && !failed.length) {
      for (const role of result.closing) {
        await callController(api.updatePermission, { user: ctx.user, params, body: { [role]: false }, ...saveError });
        closed.push(ROLE_LABEL[role]);
      }
    }
    if (!done.length && !closed.length) throw new AlterError("TOOL_ERROR", 400, `저장하지 못했습니다: ${failed.join(", ")}`);
    const label = SEASON_PERMISSION_LABELS[data.permission];
    const verb = data.action === "remove" ? "의 예외를 지웠습니다" : `을 예외로 ${VERB[data.action][1]}`;
    return {
      summary: sayDone(`${seasonLabel(result.season)} ${label} 권한: ${done.length}명(${namesText(done)})${verb}.${closed.length ? ` ${closed.join("·")} 기본값을 닫았습니다.` : ""}${failed.length ? ` 저장하지 못한 사람: ${failed.join(", ")}.${result.closing.length ? " 그래서 기본값은 바꾸지 않았습니다." : ""}` : ""}`, `say.done.permException.${data.action}`, { season: seasonLabel(result.season), permSay: `say.word.perm.${data.permission}`, n: done.length, names: namesParam(done) }, closed.length > 0 || failed.length > 0),
      links: [{ kind: "page", title: "학교 관리 「학기」 탭", path: seasonAdminPath(result.season.school) }],
      refresh: "season",
    };
  },
});
