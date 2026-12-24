/**
 * 응답을 볼 수 있는 활동 하나 고르기: id, 이름, 또는 지금 화면의 활동.
 * 범위는 제출 현황과 같다(내가 맡거나 관리하는 수업 보드, 기록 전체를 이미 보는 교사 보드).
 * read_form_responses·grade_responses가 함께 쓴다.
 */

import { shownAs } from "../../core/sayLine.js";
import { AltSheetRow } from "../../../models/index.js";
import { submittedSheetRowFilter } from "../../../utils/sheetRowQuery.js";
import { quoteWith } from "../../core/particle.js";
import { pickSubmissionMatches, readableFormPairs } from "./submissionStatus.js";
import { originalAmongCopies } from "./copyTitles.js";
import { adminFormNoResponses } from "./adminForms.js";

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

const COUNT_SCAN = 8;
const label = (pair) => `「${pair.board?.name || "보드"}/${pair.form?.title}」${pair.form?.isDraft ? "(비공개)" : ""}`;

/** 활동마다 제출된 응답 수를 센다. 못 세면 null. */
const countSubmitted = async (ctx, pairs) => {
  const count =
    ctx.deps?.countSubmittedRows ||
    ((form) => AltSheetRow(ctx.academyId).countDocuments({ form: form._id, ...submittedSheetRowFilter() }));
  try {
    return await Promise.all(pairs.map(async (pair) => ({ pair, n: Number(await count(pair.form)) || 0 })));
  } catch {
    return null;
  }
};

/**
 * 이름이 맞는 활동이 여럿일 때, 응답 수로 좁힌다.
 * 복사본처럼 이름이 비슷한 활동이 있으면 "어느 것인지 물으세요"만 돌려줘 모델이 "활동이 없다"고 지어냈다
 * (2026-12-12 햇살중 실측: 「광합성 퀴즈」와 「광합성 퀴즈 (복사)」 둘 다 비공개·응답 0).
 * 응답이 있는 것이 하나면 그것을 고르고, 하나도 없으면 그 사실을 준다. 여럿이면 응답 수를 붙여 묻게 한다.
 */
const narrowByResponses = async (ctx, name, pairs) => {
  const seen = new Set();
  const unique = pairs.filter((pair) => {
    const id = idText(pair.form?._id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const lead = shownAs(`${quoteWith(name.slice(0, 40), "이/가")} 들어간 활동이 ${unique.length}개입니다`, "read.activitiesMatch", { query: name.slice(0, 40), n: unique.length });
  const counted = unique.length <= COUNT_SCAN ? await countSubmitted(ctx, unique) : null;
  if (!counted) {
    const names = unique.slice(0, 6).map((pair) => `「${pair.board?.name}/${pair.form?.title}」`);
    return { error: `${lead}: ${names.join(", ")}. 사용자에게 어느 것인지 물으세요.` };
  }
  const answered = counted.filter((row) => row.n > 0);
  if (answered.length === 1) {
    const others = counted.length - 1;
    return { pair: answered[0].pair, note: `${lead}. 제출 응답이 있는 것은 ${label(answered[0].pair)} 하나라 그것을 읽었습니다(나머지 ${others}개는 응답 0).` };
  }
  // 응답이 하나도 없고 맞은 것이 원본과 그 복사본뿐이면 원본을 고른다. 되묻지 않고 원본의 기준을 읽는다
  // (2026-12-12 재측정 quiz-grading-setup). 응답이 있는 것이 여럿이면 어느 것을 쓰는지 사용자가 정한다.
  const split = answered.length ? null : originalAmongCopies(counted, (row) => row.pair.form?.title);
  if (split) {
    const copies = split.copies.map((row) => `${label(row.pair)} 응답 ${row.n}개`).join(", ");
    return {
      pair: split.original.pair,
      note: `${lead}. 이름이 맞는 원본을 읽었습니다: ${label(split.original.pair)} 응답 ${split.original.n}개. 복사본: ${copies}.`,
    };
  }
  if (!answered.length) {
    const hidden = counted.some((row) => row.pair.form?.isDraft);
    return {
      none: `${lead}(${counted.map((row) => label(row.pair)).join(", ")}). 모두 아직 제출된 응답이 없습니다.${hidden ? " 비공개 활동은 학생에게 아직 보이지 않습니다." : ""} 어느 것인지 되묻지 말고 이 사실을 그대로 전하세요.`,
      // 응답이 없어도 활동 자체(채점 기준 등)는 읽을 수 있다.
      pairs: counted.map((row) => row.pair),
    };
  }
  return {
    error: `${lead}. 응답이 있는 것: ${answered.map((row) => `${label(row.pair)} ${row.n}개`).join(", ")}. 사용자에게 어느 것인지 물으세요.`,
  };
};

/** 이 파일을 쓰는 도구는 error를 그대로 답으로 쓴다. */
const adminPick = (admin) => (admin ? { error: admin.summary, code: admin.code } : null);

const NO_ACTIVITY = "어느 활동의 응답인지 activity에 활동 이름을 넣어 다시 부르세요.";

export const pickReadableForm = async (ctx, activity) => {
  const name = String(activity || "").trim();
  const pageForm = idText(ctx.pageContext?.formId);
  // 이름도 화면 활동도 없으면 모든 보드를 읽기 전에 되묻는다. 관리자 양식 화면이면 그 양식은 응답을 받지 않는다고 준다(#1184).
  if (!name && !pageForm) return adminPick(await adminFormNoResponses(ctx, "")) || { error: NO_ACTIVITY };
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
  if (picked.kind === "many" || picked.kind === "board") return narrowByResponses(ctx, name, picked.pairs);
  if (pickSubmissionMatches(hiddenClass, name).kind !== "none") {
    return { error: "그 활동은 다른 선생님 수업에 있어 응답을 볼 수 없습니다. 담당 선생님께 부탁하도록 안내하세요." };
  }
  const admin = adminPick(await adminFormNoResponses(ctx, name));
  if (admin) return admin;
  // 볼 수 있는 활동이 몇 개 안 되면 이름을 함께 준다. 모델이 비슷한 이름을 골라 다시 부르거나 그대로 전할 수 있게.
  const known = visible.length && visible.length <= 12 ? ` 볼 수 있는 활동: ${visible.slice(0, 12).map(label).join(", ")}. 이 중 하나로 보이면 그 이름으로 다시 부르세요.` : "";
  return {
    code: "NOT_FOUND",
    visible,
    error: `${quoteWith(name.slice(0, 40), "이/가")} 들어간, 내가 응답을 볼 수 있는 활동이 없습니다. 맡거나 관리하는 수업 보드와 기록 전체를 보는 교사 보드의 활동만 볼 수 있습니다.${known}`,
  };
};

