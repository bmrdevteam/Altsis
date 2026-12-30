/**
 * 세특·학생 기록·강의계획서 초안을 어디에 쓸지 코드가 정하지 못했을 때 할 일. 에이전트가 처음부터 다시 찾지 않게 한다.
 *
 * 「세특 초안 써 줘」처럼 짧은 첫 말에 수업이 없으면, 코드가 이미 읽은 수업 이름을 두고도 에이전트가 다시 찾아 6~9 Alt를 썼다(2026-12-30 측정).
 * - names: 고를 것이 여럿이면 고르는 카드로 끝낸다. 보기는 그대로 보내면 되는 온전한 부탁이라, 누르면 초안 스킬이 바로 한다.
 * - tell: 코드가 확인한 사실로 답이 되는 것(이미 다 쓰여 있음, 쓸 칸이 없음)은 그 글로 끝낸다.
 * - byDoc: 양식에 칸이 없어도 할 수 있는 일은 문서로 쓴다. 그 까닭을 답 앞에 적는다.
 * 앞 대화가 있거나 메모를 함께 준 긴 말은 읽어 봐야 하므로 예전처럼 에이전트에 넘긴다.
 */
import crypto from "crypto";
import { say } from "../../core/say.js";
import { kindsOf } from "../../core/sayLine.js";

const SHORT = 60;
const OPTIONS = 6;
const LABEL = 60;

/** 규칙이 바로 넘긴 첫 말인가. 앞 답(priorAnswer)은 그 길에서만 온다(runners/chat/run.js). */
const firstWord = (ctx, text) => ctx?.priorAnswer === "" && text.length <= SHORT && !ctx.decideForMe;

/**
 * @param {{ summary?: string, names?: string[], tell?: string, byDoc?: string }} loaded 문맥을 만들지 못한 까닭
 * @param {{ ctx: object, text: string, question: string, otherwise: string }} args question: 물음의 열쇠(core/sayingReads.js)
 * @returns {{ stop: string, ask?: object, told?: boolean, byDoc?: string }}
 */
export const placeStop = (loaded, { ctx, text, question, otherwise }) => {
  const stop = loaded?.summary || otherwise;
  if (!firstWord(ctx, text)) return { stop };
  const names = [...new Set(loaded?.names || [])];
  if (names.length > 1) {
    const asked = say(question);
    const facts = names.length > OPTIONS ? say("read.ask.placeCount", { n: names.length }) : null;
    return {
      stop,
      ask: {
        id: crypto.randomBytes(8).toString("hex"),
        question: asked.text,
        ...(facts ? { facts: facts.text } : {}),
        ...kindsOf({ question: asked.i18n, facts: facts?.i18n }),
        options: names.slice(0, OPTIONS).map((name) => ({ label: `${name} ${text}`.slice(0, LABEL) })),
        multiple: false,
        allowText: true,
        decideForMe: false,
      },
    };
  }
  if (loaded?.tell) return { stop: loaded.tell, told: true };
  return { stop, ...(loaded?.byDoc ? { byDoc: loaded.byDoc } : {}) };
};
