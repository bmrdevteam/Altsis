/**
 * Read-only school search. SQL guards stay in executeSearchSkill.
 * The model sees the result table the code built (explain:false), never the SQL or an internal error.
 * 2026-12-12: 전에는 검색 안의 설명 모델이 결과를 글로 줄이고 에이전트가 그 글을 다시 설명했다(모델 두 번).
 * 이제 설명 호출 없이 표를 넘기고 답은 에이전트가 한 번 쓴다.
 */

import { z } from "zod";
import { executeSearchSkill } from "../../../services/alterSearch.js";
import { logger } from "../../../log/logger.js";
import { asUsage } from "../../core/usage.js";
import { resolveAlterContext } from "../../policy/access.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { clip } from "../lib/compact.js";
import { withQuotedNames } from "../../core/quotedName.js";
import { searchResultLinks } from "../../../services/alterSearchLinks.js";
import { namedBoardAddresses } from "../lib/namedBoards.js";
import { withMustSay } from "../../core/counts.js";

const SAFE_FAILURE = "검색에 실패했습니다. 질문을 조금 더 구체적으로 적어 주세요.";

/** 학사 검색이 읽는 자료. 이 밖의 자료(예: 출결)를 물으면 실패가 아니라 "없는 자료"라고 알린다(#768). */
export const SEARCH_SCOPE = "학생·교사 명단(학년·반·담임), 수업, 수강, 수강 평가, 양식, 일정, 보드·글";

/**
 * 출결(출석·결석·지각·조퇴)은 Altsis 학사 자료에 없다. 학교가 학생 기록 양식에 출결 칸을 두었을 때만 학생별로 있다.
 * 2026-12-12 #768: 출결 요청마다 "질문을 조금 더 구체적으로"만 돌아와 Alter가 권한·자료 없음·오류를 가르지 못했다.
 */
const ATTENDANCE = /출결|결석|지각|조퇴|결과(?=\s*(?:처리|일수|현황))|출석\s*(?:률|율|현황|일수|부|기록|상황)/;
export const isAttendanceQuestion = (text) => ATTENDANCE.test(String(text || ""));
export const ATTENDANCE_NOT_IN_SEARCH = `학사 검색이 읽는 자료(${SEARCH_SCOPE})에는 출결(출석·결석·지각·조퇴) 기록이 없습니다. 권한 문제나 오류가 아니라 없는 자료입니다. 학교가 학생 기록 양식에 출결 항목을 두었다면 학생 한 명씩 get_student_records(item: "출결")로 볼 수 있습니다. 출결은 Alter가 적지 못하고, 교사가 「수업 › 담당 수업 › 수업 이름 › 사용자 › 출석부」에서 적고 봅니다. 출결 숫자를 지어내지 마세요.`;
/** 검색 모델이 질문에 맞는 표를 고르지 못했을 때. 권한 거부·오류와 가른다. */
export const NOT_IN_SEARCH = `학사 검색이 읽는 자료(${SEARCH_SCOPE})에서 이 질문에 맞는 표를 찾지 못했습니다. 권한 문제나 오류가 아닙니다. 이 범위의 자료를 묻는 질문이면 대상(수업·학년·학생 이름)과 기간을 넣어 다시 부르고, 범위 밖이면 그 자료가 학사 검색에 없다고 답하세요.`;
/** 검색 도중 모델 호출·조회가 실패했을 때. */
export const SEARCH_ERROR = "검색 도중 오류가 나서 읽지 못했습니다(권한·자료 문제는 아님). 같은 질문을 한 번 더 부를 수 있고, 또 실패하면 지금은 읽을 수 없다고 답하세요.";

const publicSummary = (text, { table = false } = {}) => {
  const raw = String(text || "").trim();
  if (!raw) return "조건에 맞는 행이 없습니다.";
  // 코드가 만든 결과 표에는 SQL이 없다. 칸 값(글 제목 등)에 update 같은 낱말이 있어도 결과를 버리지 않는다.
  if (table) return raw;
  if (/sql|select\b|insert\b|update\b|delete\b|drop\b/i.test(raw)) return SAFE_FAILURE;
  return raw;
};

const denied = () => ({
  summary: "권한이 없습니다.",
  error: "권한이 없습니다.",
  rowCount: 0,
  readOnly: true,
});

const failed = () => ({
  summary: SAFE_FAILURE,
  error: SAFE_FAILURE,
  rowCount: 0,
  readOnly: true,
});

const linksOf = (links) => (links.length ? { links } : {});

/** 말한 보드의 주소(#1189)를 검색 결과에 더한다. 검색이 보드 행을 못 잡거나 실패해도 주소는 남는다. */
const withNamed = (out, named) => {
  if (!named) return out;
  const links = [...named.links, ...(out.links || [])].filter((link, i, all) => all.findIndex((one) => one.path === link.path) === i);
  return { ...out, links, ...withMustSay([...(named.mustSay || []), ...(out.mustSay || [])]) };
};

export default defineTool({
  name: "search_school_data", mcp: "off", studentData: true,
  label: "학사 자료 찾기",
  // 모든 턴에 실리는 글이라 짧게 둔다. 범위 전체는 실패·빈 결과 문장이 알린다.
  description: "권한 있는 학사 데이터(학교·명단·수업·수강·평가·양식·일정·보드 글)를 찾습니다. 출결 기록은 없습니다.",
  input: z.object({
    question: z.string(),
  }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "인원·수강·성적 같은 학사 데이터는 search_school_data만 사용하세요(출결 기록은 학사 데이터에 없습니다). 제출·미제출은 get_form_submission_status, 결재는 get_pending_approvals, 일정은 get_my_calendar·get_calendar, 내 수업은 get_my_courses입니다.",
  ],
  include: notInEvent,
  async handler(ctx, rawArgs = {}) {
    try {
      await resolveAlterContext(ctx?.academyId, ctx?.user, ctx?.seasonId, {
        runner: "event",
        loaded: ctx || {},
      });
    } catch (err) {
      logger.error(`alter search_school_data denied: ${err.code || err.message}`);
      return denied();
    }
    const question = withQuotedNames(clip(rawArgs.question, 500), ctx?.userMessage ?? ctx?.message); // 따옴표 글자를 잃지 않게(#1242)
    if (!question) return failed();
    // 출결을 물었는데 검색이 실패하거나 행이 없으면 실패 문장 대신 출결 자료가 없다는 사실을 준다(#768).
    // 학교가 양식·글로 출결을 남겼을 수 있으니 검색은 먼저 해 본다.
    const attendance = isAttendanceQuestion(question);
    const noAttendance = (usage) => ({
      summary: ATTENDANCE_NOT_IN_SEARCH,
      rowCount: 0,
      readOnly: true,
      noData: true,
      ...(usage ? { usage } : {}),
    });
    const injected = ctx.runReadOnlySearch || ctx.deps?.runReadOnlySearch;
    if (ctx.scriptedDemo && typeof injected !== "function") {
      return { summary: "조건에 맞는 행이 없습니다.", rowCount: 0, readOnly: true };
    }
    const run = typeof injected === "function" ? injected : executeSearchSkill;
    const named = await namedBoardAddresses(ctx, ctx?.userMessage ?? question);
    try {
      const result = await run({
        academyId: ctx.academyId,
        user: ctx.user,
        academy: ctx.academy,
        season: ctx.season,
        school: ctx.school,
        registration: ctx.registration,
        context: ctx.screen || {},
        message: question,
        history: [],
        guidelines: "",
        omitSubmissionTables: true,
        explain: false,
      });
      const rowCount = Number(result?.draft?.rowCount);
      const usage = asUsage(result?.tokenUsage);
      if (attendance && !(rowCount > 0)) return noAttendance(usage);
      return withNamed({
        summary: publicSummary(result?.text, { table: result?.resultTable === true }),
        rowCount: Number.isFinite(rowCount) ? rowCount : 0,
        readOnly: true,
        ...withMustSay(result?.facts),
        ...linksOf(searchResultLinks(result?.draft || {})), // 보드·관리자 양식 바로가기(#1189)
        ...(usage ? { usage } : {}),
      }, named);
    } catch (err) {
      logger.error(`alter search_school_data: ${err.message}`);
      const usage = asUsage(err?.tokenUsage);
      // 검색 모델이 맞는 표를 고르지 못한 것(400)과 호출·조회 오류를 가른다. 모델이 원인을 말할 수 있게(#768).
      if (attendance) return noAttendance(usage);
      const notFound = Number(err?.status) === 400;
      const out = notFound
        ? { summary: NOT_IN_SEARCH, rowCount: 0, readOnly: true, noData: true }
        : { summary: SEARCH_ERROR, error: SEARCH_ERROR, rowCount: 0, readOnly: true };
      return withNamed(usage ? { ...out, usage } : out, named);
    }
  },
});
