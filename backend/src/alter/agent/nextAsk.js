/**
 * 추천 글(core/nextAsk.js)을 답과 함께 받는다. 모델을 따로 부르지 않는다: 턴 안내에 한 줄을 더하고, 답 글에서 표시를 떼고,
 * 보여도 되는 것만 남긴다. 하나라도 걸리면 추천이 없다("").
 *
 * 추천에는 저장·전송을 시키는 말을 두지 않는다. 추천은 사용자가 직접 한 말로 치지 않아(core/nextAsk.js) 그 말로는 확인 카드가
 * 나오지 않으므로, 보내 봐야 다시 말해 달라는 답을 받는다. 학생 이름도 두지 않는다: 보낸 추천은 새 요청으로 저장되고 검색어가 될 수 있다.
 */
import { sentenceLanguage } from "../core/answerLanguage.js";
import { cleanNextAsk, splitNextAsk } from "../core/nextAsk.js";
import { asksToAct } from "../tools/lib/externalGuard.js";
import { namesStudent } from "../tools/lib/outboundText.js";
import { screenLocaleOf, turnLanguage } from "./turnLanguage.js";

const LANGUAGE_NAME = { ko: "한국어", en: "영어", ja: "일본어" };

export const nextAskNote = (language) =>
  `답의 맨 끝 줄에 사용자가 이어서 보낼 만한 부탁 하나를 <next>부탁</next>으로 적으세요. Alter에게 시키는 ${LANGUAGE_NAME[language] || LANGUAGE_NAME.ko} 한 문장(40자 안)으로, 보여 줘·정리해 줘·써 줘 같은 읽기와 글쓰기만 적습니다. 저장·전송과 사람 이름은 빼고, 마땅한 것이 없으면 이 줄을 빼세요.`;

/**
 * @param {{ ctx?: object, input?: { message?: string, history?: object[] }, on?: boolean }} turn on: 사람이 보는 채팅인가
 * @returns {{ note: string, wrap: (generate: Function) => Function, take: (result: object) => Promise<string> }}
 */
export const createNextAsk = ({ ctx = {}, input = {}, on = true } = {}) => {
  // 입력 칸의 글이라 화면 언어를 따른다. 화면 언어를 모르면(언어 전환을 켜지 않은 학원) 이번 턴의 언어다.
  const language = screenLocaleOf(ctx) || turnLanguage({ ctx, input });
  let last = "";
  return {
    note: on ? nextAskNote(language) : "",
    /** 모델 글이 고리에 들어가기 전에 표시를 뗀다. 뒤 검사·다듬기·저장은 추천 줄을 보지 않는다. 마지막 호출의 것만 남는다. */
    wrap: (generate) => async (turn) => {
      const out = await generate(turn);
      if (!out) return out;
      const { text, ask } = splitNextAsk(out.text);
      last = on && !out.toolCalls?.length ? ask : "";
      return { ...out, text };
    },
    /** 이 답에 붙일 추천. 누를 카드나 고를 보기가 있으면 다음 할 일은 그것이라 추천하지 않는다. */
    take: async ({ text, confirmation, ask, scheduleProposal } = {}) => {
      const line = cleanNextAsk(last);
      if (!line || !String(text || "").trim() || confirmation || ask || scheduleProposal || asksToAct(line)) return "";
      const written = sentenceLanguage(line);
      if (written && written !== language) return "";
      return (await namesStudent(ctx, line)) ? "" : line;
    },
  };
};
