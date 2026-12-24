/**
 * 학기 사용자 등록(관리자): 학교 사용자를 학기에 교사·학생으로 등록, 등록된 학생의 학년·반 바꾸기, 다른 학기 등록 통째로 복사.
 *
 * 전에는 "김하늘 학생 이번 학기에 1학년 2반으로 넣어 줘"에 쓸 도구가 없어 학교 관리 화면을 안내만 했다.
 * 저장은 화면과 같은 컨트롤러(controllers/registrations.js create·update·copyFromSeason)를 같은 사용자로 부르고,
 * 라우트 미들웨어(그 학기 학교의 관리자)는 policy/seasonAccess.js로 카드 전과 저장 전에 다시 본다.
 * 이름은 정확히 같은 이름·아이디만 사람으로 바꾼다(비슷한 이름으로 다른 사람을 등록하지 않게). 동명이인은 아이디를 묻는다.
 * 등록은 이미 학교에 있는 계정만 학기에 넣는다. 새 계정 만들기·초대 메일은 하지 않는다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { listParam, sayDone, sayDoneFrom, sayParts } from "../../core/say.js";
import { canManageSeason, canManageSeasons } from "../../policy/seasonAccess.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { loadSchoolSeasons, loadSchoolUsers, loadSeasonRegistrations, pickSeason, seasonAdminPath, seasonLabel } from "../lib/seasonSetup.js";
import { fitUnit, unitText, usesUnit } from "../lib/gradeFormat.js";
import { targetError } from "../lib/targets.js";

const PEOPLE_MAX = 60;
const ROLE_LABEL = { student: "학생", teacher: "교사" };

const person = z
  .object({
    name: z.string().trim().min(1).max(40).describe("이름 또는 아이디"),
    grade: z.string().trim().max(20).optional().describe("학년(예: 1). 저장은 이 학기 표기(예: 1학년)에 맞춘다"),
    group: z.string().trim().max(20).optional().describe("반·그룹(예: 2). 저장은 이 학기 표기(예: 2반)에 맞춘다"),
  })
  .strict();

const input = z
  .object({
    action: z.enum(["add", "assign", "copy"]).describe("add 학교 사용자를 학기에 등록, assign 등록된 사람의 학년·반 바꾸기, copy 다른 학기 등록을 이 학기로 통째로 복사(이 학기 등록이 비었을 때만)"),
    semester: z.string().trim().max(60).optional().describe("등록할 학기 이름, 「다음 학기」, 또는 id. 비우면 지금 학기"),
    registerAs: z.enum(["student", "teacher"]).optional().describe("add: 등록 역할(기본 student)"),
    people: z.array(person).max(PEOPLE_MAX).optional().describe("add·assign: 사람과 학년·반"),
    fromSemester: z.string().trim().max(60).optional().describe("copy: 등록을 가져올 학기 이름·「지난 학기」·id"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const timeOf = (row) => {
  const time = row?.updatedAt ? new Date(row.updatedAt).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
};
const listText = (items, max = 8) => (items.length > max ? `${items.slice(0, max).join(", ")} 외 ${items.length - max}명` : items.join(", "));
const placeText = (row) => [unitText(row.grade, "학년"), unitText(row.group, "반")].filter(Boolean).join(" ");
/** 이 학기 등록의 학년·반 표기에 맞추는 함수(#1093). */
const fitterOf = (rows) => {
  const [gradeUnit, groupUnit] = [usesUnit(rows.map((row) => row.grade), "학년"), usesUnit(rows.map((row) => row.group), "반")];
  return { grade: (value) => fitUnit(value, "학년", gradeUnit), group: (value) => fitUnit(value, "반", groupUnit) };
};
const registrationsApi = async (ctx) => ctx.deps?.registrationControllers || (await import("../../../controllers/registrations.js"));

/** 이름·아이디를 사람 하나로. 정확히 같은 것만 받는다. */
const resolvePeople = (rows, people, nameOf, idOf) => {
  const found = [];
  const missing = [];
  const many = [];
  for (const one of people) {
    const key = squash(one.name);
    const byId = rows.filter((row) => squash(idOf(row)) === key);
    const byName = byId.length ? byId : rows.filter((row) => squash(nameOf(row)) === key);
    if (byName.length === 1) found.push({ row: byName[0], ask: one });
    else if (!byName.length) missing.push(one.name);
    else many.push(`${one.name}(${byName.map((row) => idOf(row)).join(", ")})`);
  }
  return { found, missing, many };
};

// 학교 사용자에서 못 찾은 이름은 「그 이름의 계정이 없다」는 사실이다. 「사용자를 찾지 못했다」로 옮기면 교사가 무엇을
// 먼저 해야 하는지(계정 만들기) 알 수 없었다(2026-12-12 재측정 registration-unknown).
const peopleProblem = ({ missing, many }, where, { accounts = false } = {}) => {
  const lines = [];
  if (many.length) lines.push(`같은 이름이 여럿입니다: ${many.join("; ")}. 어느 아이디인지 사용자에게 묻고 name에 아이디를 넣어 다시 부르세요.`);
  if (missing.length && accounts) {
    lines.push(
      `이 학교에 이 이름·아이디의 계정이 없습니다: ${missing.join(", ")}. 답에 그 이름의 계정이 학교에 없다고 말하고, 등록하려면 먼저 학교 관리자가 계정을 만들어야 한다고 알리세요(새 계정 만들기는 Alter가 하지 않습니다). 이름이 틀렸을 수 있으면 다시 확인해 달라고 하세요.`
    );
  } else if (missing.length) {
    lines.push(`${where}에서 찾지 못한 이름: ${missing.join(", ")}. 이름을 다시 확인하세요(새 계정 만들기는 Alter가 하지 않습니다).`);
  }
  return lines.join(" ");
};

const pickManaged = async (ctx, query) => {
  const seasons = (await loadSchoolSeasons(ctx)).filter((season) => canManageSeason(ctx.user, season));
  return { seasons, picked: pickSeason(seasons, query || "", idText(ctx.season?._id || ctx.seasonId || "")) };
};

const plan = async (ctx, data) => {
  if (!canManageSeasons(ctx.user)) return { error: "학기 등록은 학교 관리자만 바꿀 수 있습니다." };
  const { seasons, picked } = await pickManaged(ctx, data.semester);
  if (picked.error) return targetError(ctx, picked);
  const season = picked.row;
  const label = seasonLabel(season);
  const registrations = await loadSeasonRegistrations(ctx, season._id);

  if (data.action === "copy") {
    if (!data.fromSemester) return { error: "등록을 가져올 학기를 fromSemester에 넣어 다시 부르세요." };
    const from = pickSeason(seasons, data.fromSemester, idText(ctx.season?._id || ctx.seasonId || ""));
    if (from.error) return targetError(ctx, from);
    if (idText(from.row) === idText(season)) return { error: "가져올 학기와 넣을 학기가 같습니다." };
    if (registrations.length) {
      return { error: `${label}에는 이미 등록이 ${registrations.length}명 있어 통째로 복사하지 않습니다. 사람을 골라 add로 더하세요.` };
    }
    const source = await loadSeasonRegistrations(ctx, from.row._id);
    if (!source.length) return { same: true, summary: `${seasonLabel(from.row)}에 등록된 사람이 없어 복사할 것이 없습니다.` };
    const teachers = source.filter((row) => row.role === "teacher").length;
    return {
      season,
      body: { fromSeason: idText(from.row), toSeason: idText(season) },
      pin: `${idText(season)}:0:${source.length}`,
      summary: sayParts(`${seasonLabel(from.row)}의 등록 ${source.length}명(교사 ${teachers}명, 학생 ${source.length - teachers}명)을 학년·반·담임 그대로 ${label}에 복사합니다.${season.isActivated ? " 활성 학기라 바로 교사·학생에게 보입니다." : ""}`, [
        ["say.summary.registrationsCopy", { from: seasonLabel(from.row), n: source.length, teachers, students: source.length - teachers, season: label }],
        season.isActivated && ["say.note.activeSeasonVisible"],
      ]),
    };
  }

  const people = data.people || [];
  if (!people.length) return { error: "people에 사람(이름 또는 아이디)을 넣어 다시 부르세요." };

  if (data.action === "assign") {
    const resolved = resolvePeople(registrations, people, (row) => row.userName, (row) => row.userId);
    const problem = peopleProblem(resolved, `${label} 등록`);
    if (problem) return { error: problem };
    const changes = [];
    const fit = fitterOf(registrations);
    for (const { row, ask } of resolved.found) {
      if (ask.grade === undefined && ask.group === undefined) return { error: `${ask.name}의 학년(grade)이나 반(group)을 넣어 다시 부르세요.` };
      const grade = ask.grade !== undefined ? fit.grade(ask.grade) : row.grade ?? "";
      const group = ask.group !== undefined ? fit.group(ask.group) : row.group ?? "";
      if (String(grade) === String(row.grade ?? "") && String(group) === String(row.group ?? "")) continue;
      changes.push({ row, grade, group });
    }
    if (!changes.length) return { same: true, summary: "말한 학년·반이 지금과 같아 카드를 만들지 않았습니다." };
    const lines = changes.map(({ row, grade, group }) => `${row.userName} ${placeText(row) || "빈 칸"} → ${placeText({ grade, group }) || "빈 칸"}`);
    return {
      season,
      changes,
      pin: changes.map(({ row }) => `${idText(row)}:${timeOf(row)}`).join(","),
      summary: sayParts(`${label} 등록 ${changes.length}명의 학년·반을 바꿉니다: ${listText(lines)}. 역할·담임은 그대로입니다.`, [["say.summary.registrationsAssign", { season: label, n: changes.length, list: listParam(lines.slice(0, 8), lines.length) }], ["say.note.roleHomeroomKept"]]),
    };
  }

  const role = data.registerAs || "student";
  const users = await loadSchoolUsers(ctx, season.school);
  const resolved = resolvePeople(users, people, (row) => row.userName, (row) => row.userId);
  const problem = peopleProblem(resolved, "이 학교 사용자", { accounts: true });
  if (problem) return { error: problem };
  const already = new Set(registrations.map((row) => idText(row.user)));
  const fit = fitterOf(registrations.filter((row) => row.role === "student"));
  const adding = [];
  const skipped = [];
  const seen = new Set();
  for (const { row, ask } of resolved.found) {
    if (seen.has(idText(row))) continue;
    seen.add(idText(row));
    if (already.has(idText(row))) skipped.push(row.userName);
    else adding.push({ user: row, grade: role === "student" ? fit.grade(ask.grade) : "", group: role === "student" ? fit.group(ask.group) : "" });
  }
  if (!adding.length) return { same: true, summary: `말한 사람이 모두 ${label}에 이미 등록되어 있습니다. 학년·반을 바꾸려면 assign을 쓰세요.` };
  const lines = adding.map(({ user, grade, group }) => `${user.userName}${placeText({ grade, group }) ? `(${placeText({ grade, group })})` : ""}`);
  return {
    season,
    adding,
    role,
    pin: `${idText(season)}:${registrations.length}`,
    summary: sayParts(`${label}에 ${ROLE_LABEL[role]} ${adding.length}명을 등록합니다: ${listText(lines)}.${skipped.length ? ` 이미 등록된 ${skipped.length}명(${listText(skipped)})은 건너뜁니다.` : ""}${season.isActivated ? " 활성 학기라 바로 이 학기 화면이 보입니다." : ""} 새 계정을 만들거나 메일을 보내지는 않습니다.`, [
      ["say.summary.registrationsAdd", { season: label, roleSay: `say.word.role.${role}`, n: adding.length, list: listParam(lines.slice(0, 8), lines.length) }],
      skipped.length && ["say.note.registeredSkipped", { n: skipped.length, names: listParam(skipped.slice(0, 8), skipped.length) }],
      season.isActivated && ["say.note.activeSeasonShows"],
      ["say.note.noAccountNoMail"],
    ]),
  };
};

export default defineTool({
  name: "manage_registrations", mcp: "off",
  label: "학기 등록",
  activity: "학기 등록 카드 만드는 중",
  description:
    "학교 관리자의 학기 사용자 등록: 학교에 이미 있는 계정을 학기에 교사·학생으로 등록(학년·반 함께), 등록된 사람의 학년·반 바꾸기, 다른 학기 등록을 빈 학기로 통째로 복사. 새 계정 만들기·등록 지우기는 하지 않습니다.",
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
    requiredRoles: ["owner", "admin", "manager"],
    costTier: "low",
  },
  promptHints: ["학기에 사용자 등록, 학년·반 배정, 앞 학기 등록 복사: manage_registrations(이름은 정확히 같은 것만, 새 계정은 만들지 않음)."],
  include: (deps = {}) => wantsBoardWork(deps, "adminSetup"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.ask ? { ask: result.ask } : {}) };
    if (result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, input: { ...data, semester: idText(result.season) }, pin: result.pin };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("INVALID_INPUT", 400, result.error);
    if (result.same) return { summary: result.summary };
    const season = result.season;
    if (!canManageSeason(ctx.user, season)) throw new AlterError("FORBIDDEN", 403, "이 학기를 바꿀 권한이 없어졌습니다.");
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학기 등록이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await registrationsApi(ctx);
    const call = (fn, extra) =>
      callController(fn, { user: ctx.user, label: "학기 등록 저장", forbidden: "학기 등록은 학교 관리자만 바꿀 수 있습니다.", ...extra });
    const links = [{ kind: "page", title: "학교 관리 「학기」 탭", path: seasonAdminPath(season.school) }];
    if (data.action === "copy") {
      await call(api.copyFromSeason, { body: result.body });
      return { summary: sayDoneFrom(result.summary.replace(/복사합니다\./, "복사했습니다."), result.summary), links, refresh: "season", expect: { season: idText(season) } };
    }
    const done = [];
    const saved = [];
    const failed = [];
    if (data.action === "assign") {
      for (const { row, grade, group } of result.changes) {
        try {
          await call(api.update, {
            params: { _id: idText(row) },
            body: {
              role: row.role,
              grade,
              group,
              ...(row.teacher ? { teacher: idText(row.teacher) } : {}),
              ...(row.subTeacher ? { subTeacher: idText(row.subTeacher) } : {}),
            },
          });
          done.push(row.userName);
          saved.push({ id: idText(row), grade: String(grade), group: String(group) });
        } catch (err) {
          failed.push(`${row.userName}(${err.message})`);
        }
      }
    } else {
      for (const { user, grade, group } of result.adding) {
        try {
          await call(api.create, {
            body: { season: idText(season), user: idText(user), role: result.role, ...(grade ? { grade } : {}), ...(group ? { group } : {}) },
          });
          done.push(user.userName);
          saved.push({ user: idText(user) });
        } catch (err) {
          failed.push(`${user.userName}(${err.message})`);
        }
      }
    }
    if (!done.length) throw new AlterError("TOOL_ERROR", 400, `저장하지 못했습니다: ${failed.join(", ")}`);
    const verb = data.action === "assign" ? `${done.length}명의 학년·반을 바꿨습니다` : `${done.length}명을 등록했습니다`;
    return {
      summary: sayDone(`${seasonLabel(season)}에서 ${verb}: ${listText(done)}.${failed.length ? ` 못 한 ${failed.length}명: ${failed.join(", ")}.` : ""}`, data.action === "assign" ? "say.done.registrationsAssigned" : "say.done.registrationsAdded", { season: seasonLabel(season), n: done.length, list: listParam(done.slice(0, 5), done.length) }, failed.length > 0),
      links,
      refresh: "season",
      expect: { season: idText(season), saved },
    };
  },
  // 저장 뒤 다시 읽기(#879): 학기 등록을 다시 읽어 복사·등록·학년반이 들어갔는지 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.season) return null;
    const rows = await loadSeasonRegistrations(ctx, expect.season);
    if (data.action === "copy") return rows.length ? { ok: true } : { ok: false, note: "복사한 등록이 학기에 없습니다." };
    const byId = new Map(rows.map((row) => [idText(row), row]));
    const users = new Set(rows.map((row) => idText(row.user)));
    const miss = (expect.saved || []).filter((one) => {
      if (one.user) return !users.has(one.user);
      const row = byId.get(one.id);
      return !row || String(row.grade ?? "") !== one.grade || String(row.group ?? "") !== one.group;
    }).length;
    return miss ? { ok: false, note: `학기 등록 ${miss}명이 저장한 내용과 다릅니다.` } : { ok: true };
  },
});
