/**
 * 사용자가 말 안에 「- 가온: 월요일만 가능」처럼 줄마다 이름과 내용을 적어 준 것.
 *
 * 두 곳이 쓴다. 쓸 재료를 이미 받은 턴은 학교 자료의 현황부터 읽지 않고(tools/lib/schoolVocabulary.js),
 * 받은 이름을 표에서 빠뜨린 답은 한 번 돌려보낸다(agent/finalChecks.js). 이름이나 업무 낱말을 외우지 않고 줄의 꼴만 본다.
 * 순수 함수다.
 */
const ITEM_LINE = /^\s*(?:[-*•]|\d+[.)])\s+([^:：|]{1,20}?)\s*[:：]\s*(\S.*)$/;
// 「- 가온: 85」처럼 값만 있는 줄은 쓸 재료(관찰·사정)가 아니다.
const MATERIAL_MIN_CHARS = 10;
const ROSTER_MIN = 3;

/** @returns {{ name: string, body: string }[]} */
export const givenItems = (message) =>
  String(message || "")
    .split("\n")
    .flatMap((line) => {
      const hit = line.match(ITEM_LINE);
      return hit ? [{ name: hit[1].trim(), body: hit[2].trim() }] : [];
    });

/** 글로 쓸 재료를 둘 이상 적어 주었는가. */
export const givesMaterial = (message) => givenItems(message).filter((item) => item.body.length >= MATERIAL_MIN_CHARS).length >= 2;

/**
 * 적어 준 이름으로 만든 표가 일부 이름을 빠뜨렸으면 그 이름들. 반 넘게 옮긴 표만 그 이름들의 표로 본다.
 * 답의 글에서 「다온은 표에 없습니다」라고만 한 것도 빠진 것이다(2026-12-26 실무 측정: 상담 시간표에서 한 가정이 빠지고 한 가정이 두 칸).
 */
export const namesLeftOutOfTable = (message, answer) => {
  const names = [...new Set(givenItems(message).map((item) => item.name))];
  if (names.length < ROSTER_MIN) return [];
  const table = String(answer || "").split("\n").filter((line) => line.trim().startsWith("|")).join("\n");
  const missing = names.filter((name) => !table.includes(name));
  return missing.length * 2 < names.length ? missing : [];
};

export const leftOutNote = (names) =>
  `사용자가 적어 준 것 가운데 ${names.join("·")} 항목이 답의 표에 없습니다. 모두 넣어 표를 다시 쓰고, 같은 이름이 두 칸에 들어가거나 조건을 어긴 칸이 없는지 하나씩 맞춰 보세요. 조건 때문에 넣을 수 없는 항목이면 어느 조건이 부딪히는지 답에 쓰세요.`;
