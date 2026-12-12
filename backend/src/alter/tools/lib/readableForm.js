/**
 * 응답을 볼 수 있는 활동 하나 고르기: id, 이름, 또는 지금 화면의 활동.
 * 범위는 제출 현황과 같다(내가 맡거나 관리하는 수업 보드, 기록 전체를 이미 보는 교사 보드).
 * read_form_responses·grade_responses가 함께 쓴다.
 */

import { quoteWith } from "../../core/particle.js";
import { pickSubmissionMatches, readableFormPairs } from "./submissionStatus.js";

const idText = (value) => String(value?._id ?? value ?? "");

/** 내가 응답을 볼 수 있는 활동(visible)과 다른 선생님 수업이라 못 보는 활동(hiddenClass). */
export const loadReadablePairs = (ctx) => {
  const load = ctx.deps?.readableFormPairs || readableFormPairs;
  return load({
    academyId: ctx.academyId,
    user: ctx.user,
    schoolRole: ctx.registration?.role || null,
    schoolId: ctx.school?._id,
    includeDrafts: true,
  });
};

const NO_ACTIVITY = "어느 활동의 응답인지 activity에 활동 이름을 넣어 다시 부르세요.";

export const pickReadableForm = async (ctx, activity) => {
  const name = String(activity || "").trim();
  const pageForm = idText(ctx.pageContext?.formId);
  // 이름도 화면 활동도 없으면 모든 보드를 읽기 전에 되묻는다.
  if (!name && !pageForm) return { error: NO_ACTIVITY };
  const { visible, hiddenClass } = await loadReadablePairs(ctx);
  if (!name) {
    const hit = visible.find((pair) => idText(pair.form._id) === pageForm);
    return hit ? { pair: hit } : { error: NO_ACTIVITY };
  }
  if (/^[a-f0-9]{24}$/i.test(name)) {
    const byId = visible.find((pair) => idText(pair.form._id) === name);
    return byId ? { pair: byId } : { error: "그 활동을 찾지 못했거나 응답을 볼 권한이 없어졌습니다." };
  }
  const picked = pickSubmissionMatches(visible, name);
  if (picked.kind === "one" || (picked.kind === "board" && picked.pairs.length === 1)) return { pair: picked.pairs[0] };
  if (picked.kind === "many" || picked.kind === "board") {
    const names = picked.pairs.slice(0, 6).map((pair) => `「${pair.board?.name}/${pair.form?.title}」`);
    return { error: `${quoteWith(name.slice(0, 40), "이/가")} 들어간 활동이 여럿입니다: ${names.join(", ")}. 사용자에게 어느 것인지 물으세요.` };
  }
  if (pickSubmissionMatches(hiddenClass, name).kind !== "none") {
    return { error: "그 활동은 다른 선생님 수업에 있어 응답을 볼 수 없습니다. 담당 선생님께 부탁하도록 안내하세요." };
  }
  return {
    code: "NOT_FOUND",
    visible,
    error: `${quoteWith(name.slice(0, 40), "이/가")} 들어간, 내가 응답을 볼 수 있는 활동이 없습니다. 맡거나 관리하는 수업 보드와 기록 전체를 보는 교사 보드의 활동만 볼 수 있습니다.`,
  };
};

