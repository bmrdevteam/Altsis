/** 문서 템플릿에 스타일 입히기: 꾸밈 없는 글도, 이미 입은 글도 고른 스타일이 된다. 예시는 미리 보기에만 든다. */
import { LOOK_IDS } from "components/samples/looks";
import { previewDoc, styledDoc, wornOf } from "./docTemplate";
import { examplesOf } from "components/samples/examples/examples";

const PLAIN = ["## 회의 정보", "- 일시:\n- 장소:", "## 안건과 결정", "| 안건 | 논의 | 결정 |\n| --- | --- | --- |\n|  |  |  |", "## 다음에 볼 것", "- 하나\n- 둘", "그대로 두는 글"].join("\n\n");
const EXAMPLES = examplesOf("ko");

test("꾸밈 없는 글에 스타일을 입히면 그 스타일로 알아보고, 다른 스타일로 갈아입혀도 내용이 남는다", () => {
  expect(wornOf(PLAIN)).toBeNull();
  LOOK_IDS.forEach((look) => {
    const styled = styledDoc(PLAIN, "주간 회의록", look);
    expect(wornOf(styled)).toBe(look);
    ["주간 회의록", "회의 정보", "일시", "장소", "안건", "논의", "결정", "하나", "둘", "그대로 두는 글"].forEach((word) => expect(styled).toContain(word));
  });
  const again = styledDoc(styledDoc(PLAIN, "주간 회의록", "indigo"), "주간 회의록", "dancheong");
  expect(wornOf(again)).toBe("dancheong");
  expect(again).toContain("그대로 두는 글");
});

test("예시는 미리 보기에만 들어가고, 적용할 글에는 들어가지 않는다", () => {
  const facts = EXAMPLES.facts["장소"];
  expect(facts).toBeTruthy();
  expect(previewDoc(PLAIN, "주간 회의록", null, EXAMPLES)).toContain(`- 장소: ${facts}`);
  expect(previewDoc(PLAIN, "주간 회의록", "indigo", EXAMPLES)).toContain(facts);
  LOOK_IDS.forEach((look) => expect(styledDoc(PLAIN, "주간 회의록", look)).not.toContain(facts));
});

test("알아보지 못한 덩어리(코드, 그림, 꾸민 글, 번호 목록)는 그대로 둔다", () => {
  const kept = ["```\n첫 줄\n\n| 표가 아님 |\n```", "![그림](https://example.com/a.png)", "**굵은 글**과 `코드`", "1. 하나\n2. 둘", "| 칸 | 칸 |\n| --- | --- |\n| 하나 |"];
  const styled = styledDoc(kept.join("\n\n"), "제목", "ink");
  kept.forEach((block) => expect(styled).toContain(block));
  expect(previewDoc(kept.join("\n\n"), "제목", null, EXAMPLES)).toBe(kept.join("\n\n"));
});

test("빈 글도 그릴 수 있다", () => {
  expect(previewDoc("", "빈 문서", null, EXAMPLES)).toBe("");
  expect(styledDoc("", "빈 문서", "indigo")).toContain("빈 문서");
});

test("활동이 함께 든 템플릿이면 결재선 칸은 예시가 아니라 그 활동의 결재선이다", () => {
  const guide = ["| 업무 | 올리는 곳 | 결재선 |", "| --- | --- | --- |", "| 휴가 | 휴가 신청 |  |", "| 출장 | 출장 신청 |  |", "| 수리 | 수리 요청 |  |", "| 그 밖 | 없는 활동 |  |"].join("\n");
  const line = (...labels: string[]) => [{ type: "text" }, { type: "approval", approvalLine: { steps: labels.map((label) => ({ label })) } }];
  const activities = [
    { title: "출장 신청", fields: line("부장", "교감", "교장") },
    { title: "휴가 신청", fields: line("부장", "교감") },
    { title: "수리 요청", fields: [{ type: "text" }] },
  ];
  const shown = previewDoc(guide, "업무 안내", null, EXAMPLES, activities);
  expect(shown).toContain("| 휴가 | 휴가 신청 | 부장 → 교감 |");
  expect(shown).toContain("| 출장 | 출장 신청 | 부장 → 교감 → 교장 |");
  expect(shown).toContain("| 수리 | 수리 요청 |  |");
  expect(shown).toContain("| 그 밖 | 없는 활동 |  |");
});

test("이름과 값의 표는 표 그대로 두고 빈 칸에만 예시를 채우며, 스타일을 입히면 그 스타일의 이름 줄이 된다", () => {
  const cells = (label: string, value = "") => `<th colspan="1" style="background-color: rgb(1, 2, 3);"><p>${label}</p></th><td colspan="3"><p>${value}</p></td>`;
  const table = (...rows: string[]) => `<table style="width: 656px;"><colgroup><col></colgroup><tbody>${rows.map((row) => `<tr>${row}</tr>`).join("")}</tbody></table>`;
  const doc = table(cells("장소"), cells("참가", "☐ 합니다"));
  const place = EXAMPLES.facts["장소"];
  expect(previewDoc(doc, "안내", null, EXAMPLES)).toBe(table(cells("장소", place), cells("참가", "☐ 합니다")));
  expect(previewDoc(doc, "안내", "indigo", EXAMPLES)).toContain(place);
  expect(styledDoc(doc, "안내", "indigo")).not.toContain(place);
  // 짝이 아닌 칸이 섞인 표는 그대로 둔다
  const mixed = table(`${cells("장소")}<td><p>비고</p></td>`);
  expect(previewDoc(mixed, "안내", null, EXAMPLES)).toBe(mixed);
});
