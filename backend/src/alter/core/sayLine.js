/**
 * 읽기 도구의 결과 글은 그대로 두고, 생각 과정에 보이는 그 한 줄에만 종류와 값을 붙인다. No domain imports.
 *
 * 결과 글(summary)은 Alter·MCP가 읽는 글이라 글자를 바꾸지 않고 칸도 더하지 않는다. 화면은 그 글의 첫 문장이 짧은 사람 말일 때만
 * 한 줄로 보인다(core/stepText.js의 safeStepLine). 그 줄을 틀로 다시 만들어 **같은 글자일 때만** 종류를 기억해 두면
 * (core/say.js), 이벤트를 내보내는 자리(core/thinkingSteps.js의 withSaid)가 알아보고 다른 언어 화면용 칸을 붙인다.
 * 틀이 줄과 다르면 아무것도 붙지 않고 줄은 지금처럼 원문으로 보인다 — 종류의 글이 화면 줄과 다른 뜻이 될 수 없다.
 */
import { say, sayAs } from "./say.js";
import { safeStepLine } from "./stepText.js";

/**
 * @param {string} summary 도구 결과 글(받은 그대로 돌려준다)
 * @param {string} key sayingReads.js의 열쇠(틀 = 화면 줄)
 * @param {Record<string, string | number>} [params]
 * @returns {string} summary 그대로
 */
export const readLine = (summary, key, params = {}) => {
  say(key, params); // 틀로 만든 글을 기억한다. 화면 줄이 그 글과 같을 때만 withSaid가 찾는다.
  return summary;
};

/**
 * 조사가 갈리는 줄(「이/가」): 화면 줄이 틀과 글자가 달라도 그 종류다. 사전의 ko 글은 대표 문장이다.
 * head: 줄이 이 글로 시작할 때만 붙인다(다른 갈래의 줄에 붙지 않게).
 */
export const readLineAs = (summary, key, params = {}, head = "") => {
  const line = safeStepLine(summary);
  if (line && (!head || line.startsWith(head))) sayAs(line, key, params);
  return summary;
};

/** 화면 줄(display)을 도구가 따로 만들 때: 글은 받은 그대로, 종류만 붙인다. */
export const shownAs = (text, key, params = {}) => sayAs(text, key, params).text;
