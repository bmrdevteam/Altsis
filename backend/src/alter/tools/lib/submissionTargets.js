/**
 * 응답 대상 밖의 제출 사실. submissionStatus.js가 커서(파일 크기 기준선) 따로 둔다.
 */

import { compact } from "./compact.js";

/**
 * 응답 대상 밖에서 낸 응답(작성자·관리자가 직접 낸 것)과 대상이 없다는 사실. 대상이 0명이면 화면도 미제출을 세지
 * 않는데, Alter는 이 사실을 받지 못해 "미응답자 정보 없음"이라고 답하거나 항목을 빠뜨렸다(#1246 Muse 재검증).
 */
export const outsideTargets = (ids, others, capNames) => {
  const names = capNames([...others.values()]);
  return compact({
    noTargets: ids.length ? undefined : true,
    outsideCount: others.size || undefined,
    outsideNames: names.length ? names : undefined,
  });
};

/** 제출 현황 한 줄의 대상 설명. 대상이 없으면 미응답자도 없다고 사실로 준다. */
export const targetFacts = (status = {}) => {
  const outside = status.outsideCount
    ? ` 응답 대상이 아닌 ${status.outsideCount}명(작성자·관리자)이 직접 냈습니다${status.outsideNames?.length ? `: ${status.outsideNames.join(", ")}` : ""}.`
    : "";
  if (status.noTargets) {
    return `응답 대상 0명: 이 활동에는 응답자로 정해진 사람이 없습니다(보드 멤버가 모두 작성자·관리자이거나 멤버가 없음). 그래서 미응답자는 없습니다.${outside}`;
  }
  return outside.trim();
};
