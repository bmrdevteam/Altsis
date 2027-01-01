/**
 * 학교 사용자 명단 읽기(#1159 P0-2, 학교 관리자): 이 학교 소속 계정의 이름·아이디·등급(아카데미 관리자/학교 관리자/구성원)과
 * 한 학기의 역할(교사·학생·학부모·미등록)·학년·반.
 *
 * 전에는 「우리 학교 관리자 누구야?」「이번 학기에 등록 안 된 선생님 있어?」에 등급과 미등록을 읽을 도구가 없어
 * 학사 검색(등록 표만, 등급 없음)이나 화면 글자로만 답했다. 등급 바꾸기·소속 학교 바꾸기(P0-3) 전에 대상을 정하는 읽기다.
 * 연락처·이메일·구글 연결·비밀번호는 내지 않는다. 사람 이름 명단이라 채팅에만 싣는다.
 */

import { schoolTabPath } from "../lib/screenPaths.js";
import { readParts } from "../../core/sayLine.js";
import { userHeadPieces, userSeasonPiece } from "../lib/readParts.js";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { particle } from "../../core/particle.js";
import { canReadSchoolUsers, seesOtherSchools } from "../../policy/schoolUserAccess.js";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { loadSchoolSeasons, loadSeasonRegistrations, pickSeason, seasonLabel } from "../lib/seasonSetup.js";
import {
  SCHOOL_USERS_DEFAULT,
  SCHOOL_USERS_LIMIT,
  SEASON_ROLES,
  loadSchoolUserRows,
  nameCondition,
  sameNames,
  scopeLabel,
  schoolUserRows,
  studentCounts,
  academyAdminFact,
  levelLeftFact,
  levelSaid,
  LEVEL_LABEL,
  userCounts,
  userLine,
} from "../lib/schoolUsers.js";
import { targetAsk } from "../lib/targets.js";
import { count, stated, withMustSay } from "../../core/counts.js";

const NOT_MANAGER = "학교 사용자 명단과 등급은 이 학교의 학교 관리자만 볼 수 있습니다. 이 계정으로는 명단을 읽지 않았습니다.";
const usersPath = (schoolId) => schoolTabPath(schoolId, "사용자");
const LEVEL_IDS = Object.fromEntries(Object.entries(LEVEL_LABEL).map(([id, label]) => [label, id]));
const countText = (counts) =>
  Object.entries(counts)
    .map(([label, n]) => `${label} ${n}명`)
    .join(", ");

/** 고른 학기: 비우면 지금 학기(ids만으로도 등록을 읽는다), 말하면 이 학교 학기 중에서 고른다. */
const seasonFor = async (ctx, schoolId, semester) => {
  const currentId = String(ctx.season?._id || ctx.seasonId || "");
  if (!semester) return currentId ? { id: currentId, label: seasonLabel(ctx.season) } : { id: "", label: "" };
  const seasons = (await loadSchoolSeasons(ctx)).filter((season) => String(season.school) === String(schoolId));
  const picked = pickSeason(seasons, semester, currentId);
  if (picked.error) return { error: picked.error, ask: targetAsk(ctx, picked) };
  return { id: String(picked.row._id), label: seasonLabel(picked.row) };
};

export default defineTool({
  name: "search_school_users", mcp: "off", studentData: true,
  label: "학교 사용자",
  activity: "학교 사용자 명단 읽는 중",
  description:
    "이 학교 소속 사용자의 이름·아이디·등급(아카데미 관리자/학교 관리자/구성원)과 한 학기의 역할(교사·학생·학부모·미등록)·학년·반·담임·부담임(학생, homeroom·subHomeroom)을 읽습니다. 이름·등급·역할로 거를 수 있습니다(「이름에 X가 들어가지 않은·빼고」는 exclude). 학교 관리자만. 연락처·이메일·비밀번호는 없습니다.",
  input: z
    .object({
      query: z.string().trim().max(40).optional().describe("이름 또는 아이디 일부가 들어간 사람만. 비우면 학교 사용자 전체"),
      exclude: z.string().trim().max(40).optional().describe("이름에 이 글자가 들어간 사람은 뺍니다(「X가 들어가지 않은·없는·빼고」)"),
      level: z.enum(["admin", "manager", "member"]).optional().describe("등급으로 거르기: admin 아카데미 관리자, manager 학교 관리자, member 구성원"),
      seasonRole: z.enum(SEASON_ROLES).optional().describe("학기 역할로 거르기(none: 그 학기 미등록)"),
      grade: z.string().trim().max(10).optional().describe("학생의 학년으로 거르기(예: 2). 주면 학생만 봅니다"),
      semester: z.string().trim().max(60).optional().describe("역할·학년·반을 볼 학기 이름, 「지난 학기」, 또는 id. 비우면 지금 학기"),
      limit: z.number().int().min(1).max(SCHOOL_USERS_LIMIT).optional().describe(`최대 몇 명(기본 ${SCHOOL_USERS_DEFAULT})`),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "학교 사용자 명단·등급(아카데미 관리자/학교 관리자/구성원)·누가 학교 관리자인지·학기 미등록 사용자: search_school_users(학교 관리자만). 「X가 들어가지 않은·없는·빼고」는 query가 아니라 exclude. 인원은 결과 첫 문장의 범위 수(예: 교사 N명 중 …)로 말하고, 학년·반별 인원은 결과의 「학년별」「반별」 수를 그대로 쓰고 학교 전체 계정 수를 교사·학생 수로 옮기지 마세요. counts와 users에 있는 것만 말하고, 연락처·비밀번호는 이 도구에 없으니 지어내지 마세요. 등급·소속 학교·비밀번호는 아카데미 관리자만 바꿉니다(관리자 메뉴 「사용자」). 이 도구는 지금 학교 하나의 명단이라, 학원에 속한 학교 목록은 search_school_data(학교 표)로 보세요.",
  ],
  // 업무 갈래 정규식은 동결이라(skills.js) 갈래로 묶지 않는다. 이 학교 관리자의 채팅 턴에만 싣는다(runAlterAgent schoolUserReader).
  // 학기 역할 인자는 seasonRole이다. "role"은 신원 인자라 모델 인자에서 지워진다(core/safety.js IDENTITY_ARG_KEYS).
  include: (deps = {}) => deps.schoolUserReader === true && chatOnly(deps),
  async handler(ctx, args = {}) {
    const schoolId = ctx.school?._id || ctx.season?.school;
    if (!canReadSchoolUsers(ctx.user, schoolId)) return { summary: NOT_MANAGER, error: NOT_MANAGER, users: [] };
    try {
      const season = await seasonFor(ctx, schoolId, args.semester);
      if (season.error) return { summary: season.error, error: season.error, users: [], ...(season.ask ? { ask: season.ask } : {}) };
      const [{ rows: users, partial }, registrations] = await Promise.all([
        loadSchoolUserRows(ctx, schoolId),
        season.id ? loadSeasonRegistrations(ctx, season.id) : [],
      ]);
      const pick = { schoolId, otherSchools: seesOtherSchools(ctx.user) };
      // 학년을 말하면 학생만 본다(학년은 학생 등록에만 있다).
      const level = levelSaid(args.level, ctx.taskRequest || ctx.userMessage);
      const levelTail = args.level && !level ? ` 말에 등급이 없어 등급 조건(${LEVEL_LABEL[args.level]})은 빼고 셌습니다.` : "";
      const scopeArgs = { level, role: args.grade ? "student" : args.seasonRole, ...(args.grade ? { grade: args.grade } : {}) };
      const rows = schoolUserRows(users, registrations || [], { ...pick, ...scopeArgs, query: args.query, exclude: args.exclude });
      // 이름 조건 전의 범위(등급·역할로만 거른 사람)와 학교 전체(#1460: 「조건에 맞는 4명 / 학교 전체 49명」을 교사 수로 읽었다).
      const pool = schoolUserRows(users, registrations || [], { ...pick, ...scopeArgs });
      const all = schoolUserRows(users, registrations || [], pick).length;
      const where = season.label ? `${season.label} 기준` : season.id ? "지금 학기 기준" : "학기 정보 없음";
      const scope = scopeLabel({ ...scopeArgs, season: season.label });
      const named = Boolean(args.query || args.exclude);
      const cond = named ? `${nameCondition(args)} 사람` : "";
      const filtered = named || Boolean(args.level || scopeArgs.role);
      // 이름 조건에서 빠진 범위 사람: 부정 조건을 긍정으로 불렀어도 나머지를 코드가 적어 뒤집어 세지 않게 한다(#1460).
      const hit = new Set(rows.map((row) => `${row.id}\u0000${row.name}`));
      const missed = named ? pool.filter((row) => !hit.has(`${row.id}\u0000${row.name}`)) : [];
      const missedFact = missed.length
        ? `${scope} 중 이 이름 조건에 맞지 않는 나머지 ${missed.length}명${missed.length <= 12 ? `: ${missed.map((row) => row.name).join(", ")}` : ""}`
        : "";
      // 학교 전체 계정 수는 요약에만 싣는다. 답이 지킬 수(mustSay)에 넣으면 답에 꼭 넣으라고 돌려보내 범위 수처럼 말하게 된다(#1460 재검증).
      // 나머지 수는 꼭 말할 것이 아니다(묻지 않은 쪽). 말하면 맞아야 한다(optional 「나머지」). 꼭 말하게 하면 맞는 답도 한 번 다시 썼다(기준선 7회차).
      const missedCount = missed.length ? count({ what: `${scope} 중 이 이름 조건에 맞지 않는 나머지`, n: missed.length, names: missed.length <= 12 ? missed.map((row) => row.name) : [], optional: "나머지" }) : null;
      const levelFact = levelLeftFact(users, registrations || [], { pick, level: scopeArgs.level, role: scopeArgs.role, query: args.query, exclude: args.exclude, season: season.label, cond });
      const adminFact = named ? "" : academyAdminFact(users, registrations || [], { pick, level: scopeArgs.level, role: scopeArgs.role });
      const allNote = scope !== "학교 사용자" ? `학교에 속한 계정 전체(모든 역할)는 ${all}명으로, ${scope} 수와 다릅니다` : "";
      if (!rows.length) {
        const empty = named
          ? `${scope} ${pool.length}명 중 ${cond}${particle(cond, "은/는")} 없습니다(${where})`
          : filtered
            ? `${adminFact ? "따로 지정한 학교 관리자는" : "조건에 맞는 학교 사용자가"} 없습니다(${where})`
            : "이 학교에 소속된 사용자가 없습니다";
        const facts = [empty, missedFact, levelFact, adminFact].filter(Boolean);
        const mustSay = [named ? count({ what: cond, n: 0, of: { what: scope, n: pool.length }, basis: where }) : null, missedCount, levelFact ? stated(levelFact) : null, adminFact ? stated(adminFact) : null];
        const emptyPieces = named ? [null] : filtered ? [[adminFact ? "read.users.noManager" : "read.users.noneMatch"], userSeasonPiece(season.label, season.id)] : [["read.users.noneAtAll"]];
        return { summary: readParts(`${[...facts, ...(allNote ? [allNote] : [])].join(". ")}.${levelTail}`, empty, emptyPieces), season: season.label || null, total: 0, users: [], ...withMustSay(mustSay) };
      }
      const limit = Math.min(args.limit || SCHOOL_USERS_DEFAULT, SCHOOL_USERS_LIMIT);
      const shown = rows.slice(0, limit);
      const counts = userCounts(rows);
      const students = studentCounts(rows);
      const partText = (list) => list.map((part) => `${part.label} ${part.n}명`).join(", ");
      const twins = sameNames(rows);
      const cut = rows.length > shown.length;
      const head = named ? `${scope} ${pool.length}명 중 ${cond} ${rows.length}명` : filtered ? `${scope} ${rows.length}명` : `학교 사용자 ${rows.length}명`;
      const headPieces = userHeadPieces({ named, ...scopeArgs, season: season.label, seasonId: season.id, n: rows.length, partial, levels: counts.level, levelIds: LEVEL_IDS });
      const facts = [
        `${head}${partial ? " 이상" : ""}(${where}): ${countText(counts.level)}`,
        ...(season.id ? [`학기 역할: ${countText(counts.role)}`] : []),
        ...(students.grade.length > 1 ? [`학생 학년별: ${partText(students.grade)}`] : []),
        ...(students.group.length > 1 ? [`학생 반별: ${partText(students.group)}`] : []),
        ...(missedFact ? [missedFact] : []),
        ...(levelFact ? [levelFact] : []),
        ...(adminFact ? [adminFact] : []),
        ...(twins.length ? [`같은 이름이 여럿: ${twins.join("; ")}. 아이디로 구분하세요.`] : []),
      ];
      // 답이 지킬 수(core/counts): 범위 중 조건에 맞는 수. 등급별·역할별·학년별·반별 수는 답이 말하면 맞아야 할 나눈 수다.
      const levels = Object.entries(counts.level).map(([label, n]) => ({ label: label || "등급 없음", n }));
      const roles = season.id ? Object.entries(counts.role).map(([label, n]) => ({ label: label || "역할 없음", n })) : [];
      const onlyStudents = rows.every((row) => row.role === "student");
      const mustSay = [
        count({
          what: named ? cond : filtered ? scope : "학교 사용자",
          ...(named ? { of: { what: scope, n: pool.length } } : {}),
          n: rows.length,
          basis: where,
          basisRequired: Boolean(args.semester),
          more: Boolean(partial),
          breakdowns: [levels, roles, ...(onlyStudents ? [students.grade, students.group] : [])],
        }),
        missedCount,
        levelFact ? stated(levelFact) : null,
        twins.length ? stated("같은 이름이 여럿", twins.join("; ")) : null,
      ];
      return {
        summary: readParts(`${[...facts, ...(filtered && allNote ? [allNote] : [])].join(". ")}.${levelTail}${cut ? ` 앞 ${shown.length}명만 users에 있습니다(등급·역할 순).` : ""}`, facts[0], headPieces),
        season: season.label || null,
        total: rows.length,
        count: shown.length,
        counts,
        ...(cut || partial ? { truncated: true } : {}),
        ...withMustSay(mustSay),
        users: shown.map(userLine),
        links: [{ kind: "page", title: "학교 관리 「사용자」 탭", path: usersPath(schoolId) }],
      };
    } catch (err) {
      logger.error(`alter search_school_users: ${err.message}`);
      return { summary: "학교 사용자 명단을 불러오지 못했습니다.", error: "학교 사용자 명단을 불러오지 못했습니다.", users: [] };
    }
  },
});
