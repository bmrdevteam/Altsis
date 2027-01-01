/**
 * 학교 관리자 지정·해제(#1159 P0-3, 아카데미 관리자): 이 학교 소속 사용자의 학교 등급을 학교 관리자 ↔ 구성원으로 바꾼다.
 *
 * 전에는 「김교사를 학교 관리자로 바꿔 줘」에 쓸 도구가 없어 관리자 메뉴 「사용자」를 안내만 했다.
 * 저장은 화면과 같은 컨트롤러(controllers/users.js updateSchool)를 같은 사용자로 부르고,
 * 라우트 미들웨어(isAdmin)는 policy/schoolUserAccess.js canChangeSchoolLevel로 카드 전과 저장 전에 다시 본다.
 * 권한을 넓히는 일이라 이름은 정확히 같은 이름·아이디만 사람으로 바꾸고, 카드에 무엇을 할 수 있게 되는지 적는다.
 * 계정 등급(아카데미 관리자로 올리기)·소속 학교 넣고 빼기·비밀번호는 하지 않는다.
 */

import { schoolTabPath } from "../lib/screenPaths.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { listParam, say, sayDone, sayParts } from "../../core/say.js";
import { canChangeSchoolLevel, schoolLevelOf } from "../../policy/schoolUserAccess.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { loadSchoolUserRows } from "../lib/schoolUsers.js";

const PEOPLE_MAX = 20;
const NOT_ADMIN = say("say.turn.schoolLevelDenied").text;
const LEVEL_TEXT = { manager: "학교 관리자", member: "구성원" };
const ALREADY_TEXT = { manager: "이미 학교 관리자라", member: "이미 구성원이라" };

const input = z
  .object({
    level: z.enum(["manager", "member"]).describe("바꿀 학교 등급: manager 학교 관리자로 지정, member 구성원으로(학교 관리자 해제)"),
    people: z.array(z.string().trim().min(1).max(40)).min(1).max(PEOPLE_MAX).describe("이 학교 사용자의 이름 또는 아이디"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const who = (row) => `${row.userName}(${row.userId})`;
const listText = (items, max = 8) => (items.length > max ? `${items.slice(0, max).join(", ")} 외 ${items.length - max}명` : items.join(", "));
const usersApi = async (ctx) => ctx.deps?.userControllers || (await import("../../../controllers/users.js"));
const usersPath = (schoolId) => schoolTabPath(schoolId, "사용자");
const schoolOf = (ctx) => idText(ctx.school?._id || ctx.season?.school || "");

/** 이름·아이디를 사람 하나로. 아이디가 먼저고, 정확히 같은 것만 받는다(비슷한 이름으로 남을 관리자로 만들지 않게). */
const resolvePeople = (rows, names) => {
  const found = [];
  const missing = [];
  const many = [];
  const seen = new Set();
  for (const name of names) {
    const key = squash(name);
    const byId = rows.filter((row) => squash(row.userId) === key);
    const matches = byId.length ? byId : rows.filter((row) => squash(row.userName) === key);
    if (matches.length === 1) {
      if (!seen.has(idText(matches[0]))) found.push(matches[0]);
      seen.add(idText(matches[0]));
    } else if (!matches.length) missing.push(name);
    else many.push(`${name}(${matches.map((row) => row.userId).join(", ")})`);
  }
  return { found, missing, many };
};

const plan = async (ctx, data) => {
  if (!canChangeSchoolLevel(ctx.user)) return { error: NOT_ADMIN };
  const schoolId = schoolOf(ctx);
  if (!schoolId) return { error: "지금 학교를 알 수 없어 카드를 만들지 않았습니다. 학교를 고른 뒤 다시 요청해 주세요." };
  const { rows } = await loadSchoolUserRows(ctx, schoolId);
  const { found, missing, many } = resolvePeople(rows, data.people || []);
  const problems = [];
  if (many.length) problems.push(`같은 이름이 여럿입니다: ${many.join("; ")}. 어느 아이디인지 사용자에게 묻고 people에 아이디를 넣어 다시 부르세요.`);
  if (missing.length) problems.push(`이 학교 사용자 중에 이 이름·아이디가 없습니다: ${missing.join(", ")}. 이름을 다시 확인하세요(소속 학교 넣기·새 계정 만들기는 Alter가 하지 않습니다).`);
  if (problems.length) return { error: problems.join(" ") };

  const changes = [];
  const academyWide = [];
  const same = [];
  for (const row of found) {
    const now = schoolLevelOf(row, schoolId);
    if (now === "owner" || now === "admin") academyWide.push(who(row));
    else if (now === data.level) same.push(who(row));
    else changes.push({ row, from: now });
  }
  const notes = [
    ...(academyWide.length ? [`아카데미 관리자는 모든 학교를 관리하므로 학교 등급을 바꾸지 않습니다: ${listText(academyWide)}.`] : []),
    ...(same.length ? [`${ALREADY_TEXT[data.level]} 건너뜁니다: ${listText(same)}.`] : []),
  ];
  if (!changes.length) return { same: true, summary: `바꿀 사람이 없어 카드를 만들지 않았습니다. ${notes.join(" ")}`.trim() };
  const names = listText(changes.map(({ row }) => who(row)));
  const effect =
    data.level === "manager"
      ? "이 학교의 학기·등록·양식·보드를 관리하고 학교 사용자 명단을 볼 수 있게 됩니다."
      : "이 학교 관리 화면(학기·등록·양식·보드 관리)을 더 쓰지 못합니다. 학기 등록과 수업은 그대로입니다.";
  return {
    schoolId,
    changes,
    pin: changes.map(({ row, from }) => `${idText(row)}:${from}`).join(","),
    // 글자는 그대로다. 다른 언어 화면용 조각(누구를 무엇으로)을 붙인다(#2728).
    summary: sayParts(`${changes.length}명을 이 학교의 ${LEVEL_TEXT[data.level]}${data.level === "manager" ? "로 지정합니다" : "으로 바꿉니다(학교 관리자 해제)"}: ${names}. ${effect}${notes.length ? ` ${notes.join(" ")}` : ""}`, [
      [data.level === "manager" ? "say.summary.schoolManagerSet" : "say.summary.schoolManagerUnset", { n: changes.length, names: listParam(changes.slice(0, 8).map(({ row }) => who(row)), changes.length) }],
      [data.level === "manager" ? "say.note.schoolManagerCan" : "say.note.schoolManagerCannot"],
      academyWide.length && ["say.note.academyAdminsSkipped", { names: listParam(academyWide.slice(0, 8), academyWide.length) }],
      same.length && [data.level === "manager" ? "say.note.alreadyManagerSkipped" : "say.note.alreadyMemberSkipped", { names: listParam(same.slice(0, 8), same.length) }],
    ]),
  };
};

export default defineTool({
  name: "manage_school_user", mcp: "off",
  label: "학교 관리자 지정",
  activity: "학교 관리자 지정 카드 만드는 중",
  description:
    "아카데미 관리자가 이 학교 소속 사용자를 학교 관리자로 지정하거나 구성원으로 바꿉니다(학교 관리자 해제). 이름·아이디는 정확히 같은 것만. 계정 등급·소속 학교·비밀번호는 바꾸지 않습니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  // 저장 뒤 열린 학교 관리 「사용자」 탭이 목록을 다시 읽는다(pages/admin/schools/tab/users/User.tsx).
  refresh: "schoolUsers",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["admin"],
    costTier: "low",
  },
  promptHints: [
    "학교 관리자로 지정·해제(학교 등급 바꾸기): manage_school_user(아카데미 관리자만, 이름은 정확히 같은 것만, 대상이 헷갈리면 search_school_users로 먼저 확인). 아카데미 관리자로 올리기·소속 학교 넣고 빼기·비밀번호는 하지 않습니다(관리자 메뉴 「사용자」).",
  ],
  // 업무 갈래 정규식은 동결이라(skills.js) 갈래로 묶지 않는다. 아카데미 관리자의 채팅 턴에만 싣는다(runAlterAgent schoolLevelWriter).
  include: (deps = {}) => deps.schoolLevelWriter === true && chatOnly(deps) && wantsBoardWork(deps, "adminSetup"),
  // 명단을 읽는 학교 관리자에게는 이 일이 왜 안 되고 누구에게 맡기는지를 준다. 까닭을 모르면 그 계정에 없는 「관리자 메뉴」에서 직접 하라고 답했다.
  disabledHint: (deps = {}) =>
    deps.schoolUserReader === true && deps.schoolLevelWriter !== true && chatOnly(deps)
      ? `사용자를 매니저·학교 관리자로 바꾸거나 빼 달라고 하면 화면을 안내하지 말고 이렇게 답하세요: 「${NOT_ADMIN}」`
      : "",
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: result.error === NOT_ADMIN ? "FORBIDDEN" : "INVALID_INPUT", summary: result.error };
    if (result.same) return { read: true, summary: result.summary };
    // 해제 카드의 단추가 「학교 관리자 지정 진행」으로 보였다(#1159 피클 재확인). 이번 일의 이름을 준다.
    return { summary: result.summary, title: data.level === "manager" ? "학교 관리자 지정" : "학교 관리자 해제", input: data, pin: result.pin };
  },
  async commit(ctx, data, { pin } = {}) {
    if (!canChangeSchoolLevel(ctx.user)) throw new AlterError("FORBIDDEN", 403, NOT_ADMIN);
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("INVALID_INPUT", 400, result.error);
    if (result.same) return { summary: result.summary };
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학교 등급이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await usersApi(ctx);
    const done = [];
    const saved = [];
    const failed = [];
    for (const { row } of result.changes) {
      try {
        await callController(api.updateSchool, {
          user: ctx.user,
          label: "학교 등급 저장",
          forbidden: NOT_ADMIN,
          params: { _id: idText(row) },
          body: { sid: result.schoolId, schoolAuth: data.level },
        });
        done.push(who(row));
        saved.push(idText(row));
      } catch (err) {
        failed.push(`${who(row)}(${err.message})`);
      }
    }
    if (!done.length) throw new AlterError("TOOL_ERROR", 400, `저장하지 못했습니다: ${failed.join(", ")}`);
    return {
      summary: sayDone(`${done.length}명을 이 학교의 ${LEVEL_TEXT[data.level]}${data.level === "manager" ? "로 지정했습니다" : "으로 바꿨습니다"}: ${listText(done)}.${failed.length ? ` 못 한 ${failed.length}명: ${failed.join(", ")}.` : ""}`, `say.done.schoolLevel.${data.level}`, { n: done.length, list: listParam(done.slice(0, 5), done.length) }, failed.length > 0),
      links: [{ kind: "page", title: "학교 관리 「사용자」 탭", path: usersPath(result.schoolId) }],
      refresh: "schoolUsers",
      expect: { schoolId: result.schoolId, level: data.level, saved },
    };
  },
  // 저장 뒤 다시 읽기(#879): 학교 소속 계정을 다시 읽어 등급이 바뀌었는지 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.schoolId || !expect.saved?.length) return null;
    const { rows } = await loadSchoolUserRows(ctx, expect.schoolId);
    const byId = new Map(rows.map((row) => [idText(row), row]));
    const miss = expect.saved.filter((id) => {
      const row = byId.get(id);
      return !row || schoolLevelOf(row, expect.schoolId) !== expect.level;
    }).length;
    return miss ? { ok: false, note: `${miss}명의 학교 등급이 저장한 내용과 다릅니다.` } : { ok: true };
  },
});
