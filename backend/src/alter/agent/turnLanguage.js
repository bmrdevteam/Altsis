/**
 * 이번 턴에 답할 언어(#2735). 판단은 core/answerLanguage.js 하나이고, 여기서는 그 판단에 넘길 턴의 사실만 모은다:
 * 화면에 있는 이름(문장에서 뺀다), 화면 언어(학원이 언어 전환을 켰을 때만 안다), 앞선 사용자 말.
 * 턴 안내(turnNotes)·스킬 줄(runners/skill)·답 끝 문장(postProcess)이 모두 이 함수를 부른다.
 */
import { answerLanguage, languageLine } from "../core/answerLanguage.js";
import { requestLanguage } from "../core/docContracts.js";
import { screenOf } from "../core/screenContext.js";
import { resolveLocale } from "../../utils/locale.js";

/** 화면 언어. 학원 스위치가 꺼져 있으면 화면은 늘 한국어라 이 사람이 고른 언어가 아니다 — 모르는 것으로 둔다. */
export const screenLocaleOf = (ctx = {}) => (ctx.academy?.i18nEnabled === true ? resolveLocale({ user: ctx.user, academy: ctx.academy }) : null);

const screenNames = (pageContext) => {
  const screen = screenOf(pageContext);
  return [screen.label, ...screen.items.map((item) => item.title)].filter(Boolean);
};

/**
 * @param {{ ctx?: object, input?: { message?: string, history?: { role?: string, content?: string }[] } }} turn
 * @returns {"ko"|"en"|"ja"}
 */
export const turnLanguage = ({ ctx = {}, input = {} } = {}) =>
  answerLanguage({
    message: input.message,
    names: screenNames(ctx.pageContext),
    screenLocale: screenLocaleOf(ctx),
    earlier: (Array.isArray(input.history) ? input.history : []).filter((row) => row?.role === "user").map((row) => String(row?.content || "")),
  });

/** 모델에 넘기는 이번 턴의 언어 한 줄(한국어 답·한국어 문서면 ""). 문서 언어는 「영어로 써 줘」처럼 말로 정한 것이 앞선다. */
export const turnLanguageLine = (turn = {}) => languageLine({ reply: turnLanguage(turn), doc: requestLanguage(turn.input?.message) });
