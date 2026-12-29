/**
 * 보드에 넣거나 뺄 사람 찾기(manage_board). 넣기는 수업 수강생 전원(course), 이번 학기 한 학년·반 학생 전원
 * (grade), 이번 학기 등록자 이름(people, 학기 없는 학교는 소속 계정)으로, 빼기는 그 보드 명단에서 찾는다.
 */

import { quoteWith } from "../../core/particle.js";
import { ambiguousCandidates, candidatePool } from "./candidates.js";
import { loadCourseRoster } from "./courseRoster.js";
import { findRecipient } from "./directRecipients.js";
import { loadGradeRoster } from "./gradeRoster.js";
import { findSchoolMember } from "./schoolMembers.js";

const seasonOf = (ctx) => String(ctx.seasonId || ctx.season?._id || "");

/** 넣을 사람: 수업 수강생 전원(course), 학년·반 학생 전원(grade), 이번 학기 등록자 이름. 이미 있는 사람은 건너뛴다. */
export const resolveAdds = async (ctx, board, data, listKey) => {
  const find = ctx.deps?.findRecipient || findRecipient;
  const already = new Set((board?.[listKey]?.users || []).map((row) => String(row.userId)));
  const found = [];
  const skipped = [];
  let course = null;
  let more = false;
  let group = "";
  const rosters = [];
  if (data.course) {
    const roster = await (ctx.deps?.loadCourseRoster || loadCourseRoster)(ctx, data.course);
    if (roster.error) return { error: roster.error };
    course = roster.course;
    rosters.push(roster);
  }
  if (data.grade) {
    const roster = await (ctx.deps?.loadGradeRoster || loadGradeRoster)(ctx, data.grade);
    if (roster.error) return { error: roster.error };
    group = roster.label;
    rosters.push(roster);
  }
  for (const roster of rosters) {
    more = more || roster.more;
    for (const row of roster.rows) {
      if (String(row.user) === String(ctx.user?._id)) continue;
      if (already.has(String(row.userId))) skipped.push(row.userName);
      else found.push(row);
    }
  }
  for (const query of data.people || []) {
    const hit = ctx.place ? await findSchoolMember(ctx, query) : await find({ academyId: ctx.academyId, seasonId: seasonOf(ctx), senderId: ctx.user?._id, query });
    if (!hit.match) {
      if (hit.candidates?.length) {
        const labels = hit.candidates.map((row) => row.label);
        return {
          error: ambiguousCandidates(query, labels, { who: "사람", ask: "사용자에게 누구인지 묻고 아이디로 다시 부르세요.", more: hit.more }),
          candidatePool: candidatePool(query, labels, { more: hit.more }),
        };
      }
      return { error: `${quoteWith(query, "을/를")} ${ctx.place ? "이 학교 구성원" : "이번 학기 등록자"}에서 찾지 못했습니다. 이름을 확인해 달라고 하세요.` };
    }
    if (already.has(String(hit.match.userId))) skipped.push(hit.match.userName);
    else if (!found.some((row) => row.userId === hit.match.userId)) found.push(hit.match);
  }
  return { found, skipped, course, group, more };
};

/** 뺄 사람: 그 보드 명단에 있는 사람. */
export const resolveRemoves = (board, people, listKey) => {
  const rows = board?.[listKey]?.users || [];
  const found = [];
  for (const query of people) {
    const text = String(query).trim();
    const exact = rows.filter((row) => row.userId === text || row.userName === text);
    const pool = exact.length ? exact : rows.filter((row) => String(row.userName || "").includes(text));
    if (pool.length !== 1) {
      const where = listKey === "writers" ? "글쓴이" : "구성원";
      return {
        error: pool.length
          ? `이 보드 ${where} 중 ${ambiguousCandidates(text, pool.map((row) => `${row.userName}(${row.userId})`), { who: "사람", ask: "누구인지 사용자에게 묻고 아이디로 다시 부르세요." })}`
          : `${quoteWith(text, "은/는")} 이 보드 ${where}에 없습니다.`,
      };
    }
    // 명단 줄은 몽구스 하위 문서라 펼치면({...row}) userId·userName이 빠진다. 카드와 저장이 같은 값을 보게 평범한 값으로 옮긴다(#1317).
    const hit = pool[0];
    if (!found.some((row) => row.userId === hit.userId)) found.push({ user: hit.user, userId: hit.userId, userName: hit.userName });
  }
  return { found, skipped: [] };
};
