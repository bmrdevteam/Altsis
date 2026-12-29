/**
 * 반·학년별 인원과 함께 적은 전체 인원이 맞는가. 읽지 못하면 말하지 않는다.
 * 「1반 24명, 2반 23명, 3반 25명 해서 74명」을 「총 74명이 맞습니다」라고 하고 끝까지 남겼다(2026-12-28 full1·full2 ch-03c).
 */
import { wrongPaidHours } from "../../core/paidHours.js";

const PART = /(?<![\d~])\d{1,2}\s*(?:반|학년|모둠|조)\s*:?\s*(\d{1,4})\s*명?(?!\s*(?:\d|반|학년|교시|월|일|시|점|개|권|원|층))/g;
const TOTAL = /(?:해서|합쳐서?|모두|총|합계|전교생|전체)\s*:?\s*(\d{1,4})\s*명/;
/** 「전교생 148명 (1학년 47, …)」의 148: 나눠 적은 첫 인원 바로 앞 괄호 앞의 수. */
const BEFORE_LIST = /(\d{1,4})\s*\p{L}\s*\(\s*$/u;

/** 이보다 멀면 다른 것을 센 수다(「1반 3명, 2반 4명 결석, 전체 50명」). */
const NEAR = 0.15;

/** @returns {{ said: number, real: number }|null} 한 줄 안에서만 견준다. */
export const wrongPeopleSum = (text) => {
  for (const line of String(text || "").split("\n")) {
    const found = [...line.matchAll(PART)];
    const parts = found.map((m) => Number(m[1]));
    const said = Number((line.match(TOTAL) || line.slice(0, found[0]?.index || 0).match(BEFORE_LIST))?.[1] || 0);
    const real = parts.reduce((a, b) => a + b, 0);
    if (parts.length > 1 && said && said !== real && Math.abs(said - real) <= real * NEAR) return { said, real };
  }
  return null;
};

export const peopleSumNote = (message) => {
  const wrong = wrongPeopleSum(message);
  return wrong
    ? `이번 말에 적힌 인원이 맞지 않습니다: 나눠 적은 인원을 더하면 ${wrong.real}명인데 전체를 ${wrong.said}명으로 적었습니다. 되묻지 말고 문서에는 ${wrong.real}명으로 쓰고, 두 수가 어긋난 것을 답에 알려 확인을 부탁하세요.`
    : "";
};

/** 고칠 앞 문서에 남은 어긋남. 되돌림만으로는 「어느 쪽으로 고칠까요」로 되물어 한 턴을 잃었다. */
export const docSlipsNote = (message, doc) => {
  const people = wrongPeopleSum(doc);
  const found = [...wrongPaidHours({ request: message, after: doc }), ...(people ? [`나눠 적은 인원을 더하면 ${people.real}명인데 전체를 ${people.said}명으로 적음(인원이 적힌 줄 모두)`] : [])];
  return found.length ? `앞 문서에 맞지 않는 값이 있습니다: ${found.join("; ")}. 되묻지 말고 이번에 함께 고친 뒤 무엇을 고쳤는지 답에 알리세요.` : "";
};
