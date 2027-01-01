import { officialBody, withApprovalEnd, withLetterEnd, withoutUnknownColumns } from "../../../services/docForm/official.js";
import { slotQuestionNote } from "../lib/activitySlots.js";
import { noteActionLines, noteActions } from "../../core/noteActions.js";
import { wrongTableCounts } from "../../core/tableCounts.js";

const table = "| 학생 | 시간 | 기준 |\n|---|---|---|\n| 1 | 21 | 충족 |\n| 2 | 15 | 미달 |\n| 3 | 20 | 충족 |\n| 4 | 18 | 미달 |\n| 5 | 7 | 미달 |";

describe("표의 갈래를 센 수", () => {
  it("첫 문장의 수가 표와 다르면 짚는다", () => {
    expect(wrongTableCounts(`5명 중 3명이 기준(20시간)을 충족했고, 2명은 미달입니다.\n\n${table}`)).toEqual([{ kind: "충족", said: 3, real: 2 }, { kind: "미달", said: 2, real: 3 }]);
  });
  it("맞는 수, 일부만 말한 수, 순서가 거꾸로인 말은 두어 둔다", () => {
    expect(wrongTableCounts(`5명 중 2명이 충족, 3명은 미달입니다.\n\n${table}`)).toEqual([]);
    expect(wrongTableCounts(`충족 2명, 미달 3명입니다.\n\n${table}`)).toEqual([]);
    expect(wrongTableCounts(`미달 학생 2명은 5시간 넘게 모자랍니다.\n\n${table}`)).toEqual([]);
  });
});

describe("메모의 명사형", () => {
  it("동작이 드러나게 풀고, 있음·없음과 한 낱말은 두어 둔다", () => {
    expect(noteActions("- 가온: 아침에 문 닫음. 지각 없음\n- 나린: 연을 만듦, 성실").map((one) => one.means)).toEqual(["아침에 문 닫은", "연을 만든"]);
    expect(noteActionLines("내일 일정 알려 줘")).toBe("");
    // 풀이를 「…것」으로 끝맺으면 글의 말끝이 따라간다(teacher 12차)
    expect(noteActionLines("- 가온: 아침에 문 닫음")).toBe("- 「아침에 문 닫음」: 아침에 문 닫은 동작");
  });
});

describe("문서의 꼴", () => {
  it("이름 칸만 남게 되는 표에서는 열을 빼지 않는다", () => {
    const plan = "| 학년 | 수업 1 | 수업 2 |\n|---|---|---|\n| 1학년 | (추후 안내) | (추후 안내) |";
    const dropped = [];
    expect(withoutUnknownColumns(plan, dropped)).toBe(plan);
    expect(dropped).toEqual([]);
  });
  it("내부 결재에만, 없을 때만 끝 표시를 붙인다", () => {
    expect(withApprovalEnd("수신: 내부결재\n제목: 구입\n\n1. 구입합니다.")).toMatch(/구입합니다\. {2}끝\.$/);
    expect(withApprovalEnd("수신: 내부결재\n\n| 가 | 나 |\n|---|---|\n| 1 | 2 |")).toMatch(/\|\n {2}끝\.$/);
    for (const kept of ["수신: 내부결재\n1. 구입.  끝.", "# 안내문\n감사합니다."]) expect(withApprovalEnd(kept)).toBe(kept);
    expect(officialBody("1. 구입합니다.")).toBe("1. 구입합니다.  끝.");
  });
  it("예약 칸은 도구가 넣은 문항임을 알린다", () => {
    expect(slotQuestionNote({ label: "상담 시간" })).toContain("예약 칸");
    expect(slotQuestionNote(undefined)).toBe("");
  });
});

test("갈래 낱말이 먼저 다른 뜻으로 나와도 센 수를 견주고, 가정한 수는 두고 본다", () => {
  const rows = ["충족", "미달", "충족", "충족", "미달", "미달", "충족", "미달", "충족", "미달"].map((one, i) => `| 가상${i} | ${one} |`).join("\n");
  const table = `\n\n| 학생 | 기준 |\n|---|---|\n${rows}`;
  expect(wrongTableCounts(`기준 20시간 이상이면 충족으로 봤고, 10명 중 6명이 충족, 4명이 미달입니다.${table}`)).toHaveLength(2);
  expect(wrongTableCounts(`기준 20시간 이상이면 충족으로 봤고, 10명 중 5명이 충족, 5명이 미달입니다.${table}`)).toEqual([]);
  expect(wrongTableCounts(`5명이 충족, 5명이 미달입니다. 가상1을 충족으로 바꾸면 6명이 충족, 4명이 미달입니다.${table}`)).toEqual([]);
});

describe("모르는 값뿐인 열", () => {
  const table = "| 문항 | 난이도 | 성취기준 번호 | 예상 정답률 | 비고 |\n|---|---|---|---|---|\n| 1번 | 쉬움 | 정보 없음 | 정보 없음 | - |";
  test("넣어 달라고 한 칸은 비어 있어도 두고, 말하지 않은 칸만 뺀다", () => {
    const dropped = [];
    const out = withoutUnknownColumns(table, dropped, "성취기준 번호랑 예상 정답률도 넣어 줘. 번호는 아직 못 찾았어.");
    expect(out).toContain("| 문항 | 난이도 | 성취기준 번호 | 예상 정답률 |");
    expect(dropped).toEqual(["비고"]);
    expect(withoutUnknownColumns(table)).toContain("| 문항 | 난이도 |\n");
  });
});

test("바깥 기관에 보내는 공문은 기관장 줄 앞에서 「끝.」으로 맺는다", () => {
  const letter = "수신 솔내도서관장\n\n제목 로비 사용 협조 요청\n\n1. 협조하여 주시기 바랍니다.\n\n2. 회신해 주시기 바랍니다.\n\n**한들중학교장**\n\n전화: (선생님이 채움)";
  expect(withLetterEnd(letter)).toContain("2. 회신해 주시기 바랍니다.  끝.\n\n**한들중학교장**\n\n전화");
  const kept = [withLetterEnd(letter), "# 가정통신문\n\n안내드립니다.\n\n한들중학교장", "수신: 내부결재\n제목: 구입\n\n1. 구입합니다."];
  for (const one of kept) expect(withLetterEnd(one)).toBe(one);
});
