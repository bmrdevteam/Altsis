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

import { asksTableOnly } from "../core/tableAsk.js";
import { asksOnly, boardWorkFamilies, dispatchSkillForMessage, matchDispatchIntent, pageReadFamilies, workDeps, writesFiling } from "./rules/intent.js";
import { givesInline, givesNotes } from "./rules/givenNotes.js";
import { asksToSeeSaved } from "./rules/afterSave.js";
import { requestPart } from "./rules/requestText.js";
import { taskRequest } from "./rules/taskRequest.js";
import { usesSavedTemplate } from "./rules/templateAsk.js";

/**
 * 학교 기록(평가 표·학생 기록)을 스스로 읽어 쓰는 초안 스킬. 점수나 메모를 이번 말에 적어 준 부탁까지 규칙으로 넘기면 적어 준 학생을 버리고
 * 「평가를 만들지 못했습니다. (다른 학생 넷)…」으로 끝났다(#3223, 세 번 가운데 세 번). 자료를 준 말은 대화를 읽는 모델이 정한다.
 * 그 칩을 골랐거나 그 화면에 있으면 거기에 넣을 초안이라 그대로 넘긴다.
 */
const READS_RECORDS = { "evaluation-draft": "syllabusId", "archive-draft": "archiveLabel" };
const bringsOwn = (skill, { text, pageContext, chip }) =>
  Boolean(READS_RECORDS[skill]) && chip?.id !== skill && !pageContext?.[READS_RECORDS[skill]] && (givesInline(text) || givesNotes(text));

export const routeTurn = ({ message = "", history = [], pageContext = null, chip = null, alsoSays = "" } = {}) => {
  const text = String(message || "");
  // 저장된 템플릿으로 쓰자는 말은 초안 스킬로 바로 넘기지 않고 템플릿 도구가 맡는다(#2778). 응답 화면은 그 양식에 쓰는 말이라 그대로 둔다.
  const byTemplate = pageContext?.pageType !== "form-response" && usesSavedTemplate(requestPart(text));
  const intent = byTemplate ? null : matchDispatchIntent(text);
  const ruled = byTemplate ? null : dispatchSkillForMessage(text, chip);
  const skill = bringsOwn(ruled, { text, pageContext, chip }) ? null : ruled;
  const familyText = alsoSays ? `${text}\n${alsoSays}` : text;
  const families = boardWorkFamilies({ message: familyText, history, pageContext });
  const reads = pageReadFamilies({ message: familyText, pageContext }).filter((family) => !families.includes(family));
  const askedOnly = askedOnlyFamilies({ text, families, history });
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
  return { skill, intent, families, reads, askedOnly, request, flags, matchedRules, tableOnly: asksTableOnly(message) };
};

/**
 * 묻기만 하는 말(「내일 일정 알려 줘」)이 연 갈래 가운데 쓰기 도구 없이 읽기로만 싣는 갈래.
 * 일정 갈래의 쓰기 도구(만들기·고치기·지우기·리마인더 고치기, 약 4천4백 자)가 일정을 묻기만 하는 턴의
 * 모델 호출마다 실렸다(2026-12-18 비용 측정: 남의 일정 묻기 3.79 Alt). 일정 읽기 도구는 갈래 밖에 늘 실린다.
 * 앞 사용자 말에서 이미 연 갈래는 그대로 둔다(묻다가 일을 시키는 흐름). 놓쳐도 open_work로 연다(agent/turnTools.js).
 * families(규칙 판정·라우터 비교에 쓰는 갈래)는 바꾸지 않고, 도구를 실을 때(workDepsOf)만 읽기로 돌린다.
 * 보드·관리 갈래는 한 도구가 보기와 고치기를 같이 해서(manage_ai_library list 등) 넣지 않았다.
 */
const READ_WHEN_ASKED = new Set(["schedule"]);
const askedOnlyFamilies = ({ text, families, history }) => {
  const asked = families.filter((family) => READ_WHEN_ASKED.has(family));
  if (!asked.length || !asksOnly(text)) return [];
  const earlier = boardWorkFamilies({ message: "", history, pageContext: null });
  return asked.filter((family) => !earlier.includes(family));
};

/** createAgentTools에 넘길 표시: boardWork(갈래가 하나라도 맞는지, 일정 포함)와 work(맞은 갈래). */
export const workDepsOf = (route) => {
  const asked = route.askedOnly || [];
  const work = workDeps(
    route.families.filter((family) => !asked.includes(family)),
    [...(route.reads || []), ...asked]
  );
  return route.tableOnly ? { ...work, tableOnly: true } : work;
};
