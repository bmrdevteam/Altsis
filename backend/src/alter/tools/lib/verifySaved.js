/**
 * 저장 뒤 다시 읽기(#879). 쓰기 도구가 저장한 것을 저장소에서 다시 읽어 저장한 대로인지 본다.
 * 도구가 "저장했습니다"라고 말해도 실제로 남지 않았으면 사용자는 그 말을 믿고 움직인다.
 * 그래서 다시 읽어 맞지 않거나 읽지 못하면 답에 "확인되지 않았어요"를 붙이고 감사 기록에 남긴다.
 *
 * 도구의 verify(ctx, data, done)는 { ok: true } 또는 { ok: false, note }를 돌려준다.
 * note는 사용자에게 보일 짧은 사실이다(예: "일정이 목록에 없습니다").
 */

import { logger } from "../../../log/logger.js";

/** 다시 읽어 보니 저장한 대로가 아닐 때 답에 붙이는 문장. */
export const UNCONFIRMED_TEXT = "다시 읽어 보니 저장된 내용이 확인되지 않았어요. 화면에서 직접 확인해 주세요.";
/** 다시 읽기 자체가 실패했을 때. 저장은 됐을 수 있다. */
export const UNCHECKED_TEXT = "저장 뒤 다시 읽지 못해 결과를 확인하지 못했어요. 화면에서 직접 확인해 주세요.";

/**
 * @returns {Promise<{ check: "ok"|"failed"|"error"|"none", note?: string }>}
 */
export const checkSaved = async (tool, ctx, data, done) => {
  if (typeof tool?.verify !== "function") return { check: "none" };
  try {
    const out = await tool.verify(ctx, data, done || {});
    if (out?.ok === true) return { check: "ok" };
    if (out?.ok === false) {
      const note = String(out.note || "").replace(/\s+/g, " ").trim().slice(0, 120);
      return { check: "failed", ...(note ? { note } : {}) };
    }
    return { check: "none" };
  } catch (err) {
    logger.error(`alter write verify ${tool?.name}: ${err?.message}`);
    return { check: "error" };
  }
};

/** 다시 계획해 보면 "바꿀 것 없음(same)"이 나와야 하는 도구의 verify. skip(data)면 확인하지 않는다. */
export const replanCheck = (plan, note, skip = () => false) => async (ctx, data) => {
  if (skip(data)) return null;
  const again = await plan(ctx, data);
  if (again?.same) return { ok: true };
  return again?.error ? null : { ok: false, note };
};

/** 다시 읽은 결과를 답에 붙일 문장. 확인되면 덧붙이지 않는다. */
export const checkText = ({ check, note } = {}) => {
  if (check === "failed") return `\n\n${note ? `${note} ` : ""}${UNCONFIRMED_TEXT}`;
  if (check === "error") return `\n\n${UNCHECKED_TEXT}`;
  return "";
};

/** 여러 쓰기를 담은 카드의 결과: 하나라도 맞지 않으면 failed, 다음은 error, 모두 확인되면 ok. */
export const mergeChecks = (checks) => {
  const list = (checks || []).filter(Boolean);
  if (list.includes("failed")) return "failed";
  if (list.includes("error")) return "error";
  if (list.length && list.every((one) => one === "ok")) return "ok";
  return list.length ? "none" : "";
};
