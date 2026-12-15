/**
 * 학교 사용자 명단 읽기(#1159 P0-2, 학교 관리자): 이 학교 소속 계정의 이름·아이디·등급(아카데미 관리자/학교 관리자/구성원)과
 * 한 학기의 역할(교사·학생·미등록)·학년·반.
 *
 * 전에는 「우리 학교 관리자 누구야?」「이번 학기에 등록 안 된 선생님 있어?」에 등급과 미등록을 읽을 도구가 없어
 * 학사 검색(등록 표만, 등급 없음)이나 화면 글자로만 답했다. 등급 바꾸기·소속 학교 바꾸기(P0-3) 전에 대상을 정하는 읽기다.
 * 연락처·이메일·구글 연결·비밀번호는 내지 않는다. 사람 이름 명단이라 채팅에만 싣는다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { canReadSchoolUsers, seesOtherSchools } from "../../policy/schoolUserAccess.js";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { loadSchoolSeasons, loadSeasonRegistrations, pickSeason, seasonLabel } from "../lib/seasonSetup.js";
import {
  SCHOOL_USERS_DEFAULT,
  SCHOOL_USERS_LIMIT,
  loadSchoolUserRows,
  sameNames,
  schoolUserRows,
  userCounts,
  userLine,
} from "../lib/schoolUsers.js";
import { targetAsk } from "../lib/targets.js";

const NOT_MANAGER = "학교 사용자 명단과 등급은 이 학교의 학교 관리자만 볼 수 있습니다. 이 계정으로는 명단을 읽지 않았습니다.";
const usersPath = (schoolId) => `/admin/schools/${encodeURIComponent(String(schoolId))}#사용자`;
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
  name: "search_school_users",
  label: "학교 사용자",
  activity: "학교 사용자 명단 읽는 중",
  description:
    "이 학교 소속 사용자의 이름·아이디·등급(아카데미 관리자/학교 관리자/구성원)과 한 학기의 역할(교사·학생·미등록)·학년·반·담임·부담임(학생, homeroom·subHomeroom)을 읽습니다. 이름·등급·역할로 거를 수 있습니다. 학교 관리자만. 연락처·이메일·비밀번호는 없습니다.",
  input: z
    .object({
      query: z.string().trim().max(40).optional().describe("이름 또는 아이디 일부. 비우면 학교 사용자 전체"),
      level: z.enum(["admin", "manager", "member"]).optional().describe("등급으로 거르기: admin 아카데미 관리자, manager 학교 관리자, member 구성원"),
      seasonRole: z.enum(["teacher", "student", "none"]).optional().describe("학기 역할로 거르기: teacher 교사, student 학생, none 그 학기 미등록"),
      semester: z.string().trim().max(60).optional().describe("역할·학년·반을 볼 학기 이름, 「지난 학기」, 또는 id. 비우면 지금 학기"),
      limit: z.number().int().min(1).max(SCHOOL_USERS_LIMIT).optional().describe(`최대 몇 명(기본 ${SCHOOL_USERS_DEFAULT})`),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "학교 사용자 명단·등급(아카데미 관리자/학교 관리자/구성원)·누가 학교 관리자인지·학기 미등록 사용자: search_school_users(학교 관리자만). counts와 users에 있는 것만 말하고, 연락처·비밀번호는 이 도구에 없으니 지어내지 마세요. 등급·소속 학교·비밀번호 바꾸기는 Alter가 하지 않습니다(관리자 메뉴 「사용자」). 이 도구는 지금 학교 하나의 명단이라, 학원에 속한 학교 목록은 search_school_data(학교 표)로 보세요.",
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
      const rows = schoolUserRows(users, registrations || [], {
        schoolId,
        otherSchools: seesOtherSchools(ctx.user),
        query: args.query,
        level: args.level,
        role: args.seasonRole,
      });
      const where = season.label ? `${season.label} 기준` : season.id ? "지금 학기 기준" : "학기 정보 없음";
      const filtered = Boolean(args.query || args.level || args.seasonRole);
      if (!rows.length) {
        return {
          summary: filtered ? `조건에 맞는 학교 사용자가 없습니다(${where}).` : "이 학교에 소속된 사용자가 없습니다.",
          season: season.label || null,
          total: 0,
          users: [],
        };
      }
      const limit = Math.min(args.limit || SCHOOL_USERS_DEFAULT, SCHOOL_USERS_LIMIT);
      const shown = rows.slice(0, limit);
      const counts = userCounts(rows);
      const twins = sameNames(rows);
      const cut = rows.length > shown.length;
      // 조건으로 거른 수를 「학교 사용자 N명」이라 적어 학교 전체 인원처럼 읽혔다(#1159 피클 재확인).
      const all = filtered ? schoolUserRows(users, registrations || [], { schoolId, otherSchools: seesOtherSchools(ctx.user) }).length : rows.length;
      const head = filtered ? `조건에 맞는 사용자 ${rows.length}명 / 학교 전체 ${all}명` : `학교 사용자 ${rows.length}명`;
      const facts = [
        `${head}${partial ? " 이상" : ""}(${where}): ${countText(counts.level)}`,
        ...(season.id ? [`학기 역할: ${countText(counts.role)}`] : []),
        ...(twins.length ? [`같은 이름이 여럿: ${twins.join("; ")}. 아이디로 구분하세요.`] : []),
      ];
      return {
        summary: `${facts.join(". ")}.${cut ? ` 앞 ${shown.length}명만 users에 있습니다(등급·역할 순).` : ""}`,
        season: season.label || null,
        total: rows.length,
        count: shown.length,
        counts,
        ...(cut || partial ? { truncated: true } : {}),
        answerFacts: facts,
        users: shown.map(userLine),
        links: [{ kind: "page", title: "학교 관리 「사용자」 탭", path: usersPath(schoolId) }],
      };
    } catch (err) {
      logger.error(`alter search_school_users: ${err.message}`);
      return { summary: "학교 사용자 명단을 불러오지 못했습니다.", error: "학교 사용자 명단을 불러오지 못했습니다.", users: [] };
    }
  },
});
