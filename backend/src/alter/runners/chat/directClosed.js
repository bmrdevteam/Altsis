/**
 * 1:1 메시지 읽기를 끈 학원에서 「안 읽은 1:1 메시지 정리해 줘」는 모델 없이(Alt 0) 꺼져 있다는 것과 켜는 곳을 답한다.
 * 에이전트는 읽지도 못할 메시지를 찾다가 학사 자료까지 뒤져 21.4 Alt를 쓰고서야 꺼져 있다고 답했다(#3223 136묶음).
 */
import { say } from "../../core/say.js";
import { asksDirectRead } from "../../routing/directRead.js";

/** @returns {{ text: string, links: object[], toolNames: string[] } | null} 읽기를 켠 학원, 학생, 다른 말이면 null */
export const directClosed = ({ prepared, skillGate }) => {
  const { ctx = {}, input = {} } = prepared;
  if (!asksDirectRead(input.message) || input.writeTurn || input.files?.length || skillGate?.actor?.student === true) return null;
  if (!ctx.academy || ctx.academy.alterDmReadEnabled === true) return null;
  return { text: say("say.turn.directClosed").text, links: [], toolNames: [] };
};
