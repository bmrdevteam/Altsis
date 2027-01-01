/**
 * 활동 이름을 말하지 않은 「안 낸 학생 찾아 줘」의 답. 내가 볼 수 있는 활동 가운데 마감이 있고 안 낸 사람이 있는 것을 모은다.
 * 이름이 없다고 되물으니 모델도 이름을 되묻고 끝냈다(#3223 154~160묶음에서 여덟 번 가운데 일곱 번). 마감이 없는 활동은
 * 신청서처럼 낼 사람만 내는 것일 수 있어 세지 않는다.
 */
import { asPlainMember } from "./daySources.js";
import { projectFormStatus, readableFormPairs, summarizeRows } from "./submissionStatus.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const PAST_DAYS = 45;
const READ = 12;
const SHOWN = 6;

const closeAt = ({ form }) => new Date(form?.settings?.closeAt || Number.NaN).getTime();

/** @returns {Promise<object|null>} 마감이 가까운 활동이 하나도 없으면 null */
export const loadMissingActivities = async (ctx, { now = ctx.now ? new Date(ctx.now) : new Date(), pairsOf = readableFormPairs, project = projectFormStatus } = {}) => {
  const near = async (user) => {
    const { visible } = await pairsOf({ academyId: ctx.academyId, user, schoolId: ctx.school?._id });
    return visible.filter((pair) => closeAt(pair) >= now.getTime() - PAST_DAYS * DAY_MS).sort((a, b) => Math.abs(closeAt(a) - now) - Math.abs(closeAt(b) - now)).slice(0, READ);
  };
  const statusOf = (pairs) => Promise.all(pairs.map(({ form, board }) => project(ctx.academyId, form, board, ctx)));
  const late = (list) => list.filter((row) => row.missingCount > 0);
  const own = await near(asPlainMember(ctx.user));
  const mine = await statusOf(own);
  // 내 활동에 안 낸 사람이 없으면 학교 관리자는 관리자로 볼 수 있는 활동까지 본다. 받을 사람이 없는 팀 보드 활동 3개에 가려
  // 17명이 안 낸 활동을 두고 「안 낸 학생은 없습니다」라고 했다(#2847 171묶음).
  const seen = new Set(own.map(({ form }) => String(form._id)));
  const rest = late(mine).length ? [] : (await near(ctx.user)).filter(({ form }) => !seen.has(String(form._id)));
  const all = [...mine, ...(await statusOf(rest))];
  if (!all.length) return null;
  const rows = late(all);
  const wider = rows.length && rest.length ? " 직접 맡은 활동에는 안 낸 사람이 없어, 관리자로 볼 수 있는 학교의 다른 활동에서 찾았습니다. 이 사실도 말하세요." : "";
  const unasked = all.filter((row) => !row.total).length;
  const found = summarizeRows(rows.slice(0, SHOWN));
  const lead = rows.length
    ? `활동 이름을 말하지 않아, 마감이 있는 활동 가운데 안 낸 사람이 있는 ${rows.length}개를 모았습니다${rows.length > SHOWN ? `(마감이 가까운 ${SHOWN}개만 보임)` : ""}. 어느 활동인지 되묻지 말고 활동마다 이름과 안 낸 사람을 답하세요.${wider}`
    : `마감이 있는 활동 ${all.length}개를 보았고, 안 낸 사람은 없습니다.${unasked ? ` 이 가운데 ${unasked}개는 낼 사람이 정해지지 않은 활동입니다.` : ""} 마감이 ${PAST_DAYS}일 넘게 지난 활동과 마감이 없는 활동은 보지 않았습니다.`;
  return { ...found, summary: `${lead} ${rows.length ? found.summary : ""}`.trim() };
};
