/**
 * 이번 말에 답하기 전에 꼭 볼 도구. 모델이 부르지 않고 답하면 runAgentLoop의 mustRead가 한 번 되돌린다.
 *
 * 저가 모델은 턴 앞 사실에 "이 도구를 보세요"라고 적어도 다른 도구 몇 개로 답을 지어 끝냈다
 * (2026-12-12 햇살중 실측: "채점 좀 도와줘"에 채점 도구를 부르지 않고 "글 초안을 만들어 드릴까요?"로 끝남).
 * 그래서 "이 말에 답하려면 이 사실이 있어야 한다"가 분명한 경우만 여기 규칙으로 둔다.
 * 규칙은 말에서 고르고, 그 도구가 이번 턴에 실려 있을 때만 건다(권한·갈래가 없으면 걸지 않는다).
 */

import { evaluationTermReads } from "../tools/lib/schoolVocabulary.js";

const RULES = [
  {
    // 채점해 달라는 말. 채점할 평가 활동이 있는지, 학생 답이 있는지는 채점 도구만 안다.
    // 도구가 없다고 답하면서 할 수 있는 다음 일(평가 활동으로 바꾸기)을 함께 준다.
    test: (text) => /채점/.test(text) && !/(예약|어디|화면)/.test(text),
    tool: "grade_responses",
    why: "채점 요청이라 채점할 평가 활동과 학생 답이 있는지 봐야 합니다",
  },
  {
    // 활동 결과를 바탕으로 무엇을 해 달라는 말. 어느 활동인지·응답이 몇 개인지는 응답 도구만 안다.
    // 2026-12-12 햇살중 실측: "광합성 퀴즈 결과 바탕으로 세특 채워 줘"에 응답을 읽지 않고 "어느 보드?"를 되물음.
    test: (text) =>
      /(퀴즈|설문|과제|활동|쪽지\s*시험|형성\s*평가)[^.?!\n]{0,10}(결과|응답|답안|제출)/.test(text) &&
      !/(어디|화면|설정|공개|보이게|숨겨)/.test(text),
    tool: "read_form_responses",
    why: "활동 결과를 쓰라는 말이라 그 활동의 응답을 먼저 봐야 합니다",
  },
];

/**
 * @param {{ message?: string, season?: unknown, toolNames?: Iterable<string>, student?: boolean }} input
 * @returns {{ tool: string, why: string }[]}
 */
export const requiredReads = ({ message, season, toolNames = [], student = false } = {}) => {
  if (student) return [];
  const loaded = new Set(toolNames);
  const text = String(message || "");
  const reads = [
    ...(loaded.has("get_course_evaluations") ? evaluationTermReads(text, season) : []),
    ...RULES.filter((rule) => loaded.has(rule.tool) && rule.test(text)).map(({ tool, why }) => ({ tool, why })),
  ];
  return reads.slice(0, 3);
};
