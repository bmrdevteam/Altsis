/**
 * 응답 대상 밖의 제출 사실. submissionStatus.js가 커서(파일 크기 기준선) 따로 둔다.
 */

import { compact } from "./compact.js";
import { count } from "../../core/counts.js";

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

/**
 * 양식 하나의 제출 셈을 공통 모양으로(계획 4단계). 응답 대상 = 제출 + 미제출이고, 합은 코드가 부분에서 센다.
 * 대상이 아닌 사람(작성자·관리자)이 낸 것은 대상 수에 넣지 않고 따로 센다(#1507: 제출 인원이 8명 중 9명으로 엇갈림).
 */
export const submissionCounts = (row = {}) => {
  const form = `「${row.form || "양식"}」`;
  const out = [
    count({
      what: `${form} 응답 대상`,
      parts: [
        { label: "제출", n: row.submittedCount || 0 },
        { label: "미제출", n: row.missingCount || 0 },
      ],
      ...(row.noTargets ? { basis: "응답자로 정해진 사람이 없어 미응답자도 없음" } : {}),
    }),
  ];
  if (row.outsideCount) out.push(count({ what: `${form} 응답 대상이 아닌데 낸 사람(작성자·관리자)`, n: row.outsideCount, names: row.outsideNames || [] }));
  return out;
};

/** 앞의 것만 읽었으면 전체 수를 함께 준다. 줄인 목록을 전부로 세지 않게 한다. */
export const cutNote = (shown, total) =>
  total > shown
    ? { total, note: `활동 ${total}개 가운데 앞 ${shown}개의 현황만 담았습니다. 나머지는 활동 이름으로 다시 읽으세요.` }
    : {};
