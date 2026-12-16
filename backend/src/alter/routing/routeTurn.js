/**
 * 이번 턴을 어디로 보낼지 코드가 정하는 것 한 곳(#870).
 * 전에는 채팅 러너(초안 스킬로 바로 넘기기), 칩 범위, 루프(보드 갈래·처음 요청), 평가 라우터가
 * 같은 말을 따로 판정했다. 이제 모두 routeTurn 하나를 부르고, 판정 규칙은 routing/rules/에만 둔다.
 * #871이 이 모양 그대로 모델 판정을 끼운다.
 *
 * 입력: { message, history?, pageContext?, chip?, alsoSays? }
 *  - alsoSays: 갈래를 고를 때만 더 볼 글(붙여 넣은 표의 머리줄). 스킬 판정과 처음 요청에는 넣지 않는다.
 * 결과:
 *  - skill: 규칙으로 바로 넘기는 스킬 id(칩이 다른 스킬로 잠겨 있으면 null). 없으면 null(모델이 고름).
 *  - intent: 칩을 보지 않은 규칙 판정. 칩 범위 검사가 쓴다.
 *  - families: 이번 턴에 싣는 업무 갈래(form·board·approval·schedule 등).
 *  - reads: 묻기만 하는 턴이라 쓰기 도구 대신 읽기 도구만 싣는 화면 갈래.
 *  - request: 되묻기 답이면 처음 요청까지 거슬러 붙인 요청.
 *  - flags: { writesFiling, showSaved } 같은 참·거짓 판정.
 *  - matchedRules: 맞은 규칙 이름(기록·평가용).
 */

import { boardWorkFamilies, dispatchSkillForMessage, matchDispatchIntent, pageReadFamilies, workDeps, writesFiling } from "./rules/intent.js";
import { asksToSeeSaved } from "./rules/afterSave.js";
import { taskRequest } from "./rules/taskRequest.js";

export const routeTurn = ({ message = "", history = [], pageContext = null, chip = null, alsoSays = "" } = {}) => {
  const text = String(message || "");
  const intent = matchDispatchIntent(text);
  const skill = dispatchSkillForMessage(text, chip);
  const familyText = alsoSays ? `${text}\n${alsoSays}` : text;
  const families = boardWorkFamilies({ message: familyText, history, pageContext });
  const reads = pageReadFamilies({ message: familyText, pageContext }).filter((family) => !families.includes(family));
  const request = taskRequest(text, history);
  const flags = {
    writesFiling: intent === "form-response-draft" && writesFiling(text),
    showSaved: asksToSeeSaved(request),
  };
  const matchedRules = [
    ...(intent ? [`intent:${intent}`] : []),
    ...families.map((family) => `family:${family}`),
    ...Object.entries(flags)
      .filter(([, on]) => on)
      .map(([name]) => `flag:${name}`),
  ];
  return { skill, intent, families, reads, request, flags, matchedRules };
};

/** createAgentTools에 넘길 표시: boardWork(갈래가 하나라도 맞는지, 일정 포함)와 work(맞은 갈래). */
export const workDepsOf = (route) => workDeps(route.families, route.reads || []);
