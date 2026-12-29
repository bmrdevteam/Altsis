import * as official from "../../src/services/docForm/official.js";
import { applyEdits, blankSlots, slotEdits } from "../../src/services/docForm/index.js";
import { hangulAmount, officialBody, wrongWeekdays } from "../../src/services/docForm/official.js";
import { settleSamples } from "../../src/services/docForm/samples.js";
import { shownWork, workedOut, wrongPoints, wrongSums } from "../../src/services/docForm/sums.js";
import { fillDocResponseSlotsInOrder, mergeDocResponseTemplate, resolveDocResponseSlots } from "../../src/services/formResponseSlots.js";
import { readDocResponseSlotValues } from "../../src/services/docResponseRefine.js";
import { loadWritingRules, pickRules, ruleScore } from "../../src/services/schoolWritingRules.js";
import { PROPOSAL_TEMPLATE } from "../../src/alter/eval/live/worlds/proposalForm.js";

const td = (inner, attrs = "") => `<td${attrs}>${inner ? `<p>${inner}</p>` : "<p></p>"}</td>`;
const table = (...rows) => `<table><tbody>${rows.map((cells) => `<tr>${cells.join("")}</tr>`).join("")}</tbody></table>`;
const names = (src) => resolveDocResponseSlots(src).map((slot) => slot.name || slot.label);

/** 넣은 고침 밖의 글자가 그대로인지: 태그와 글을 순서대로 지워 양식이 부분열로 남는지 본다. */
const keepsTemplate = (template, slots, out) => {
  let at = 0;
  let pos = 0;
  for (const slot of [...slots].sort((a, b) => a.start - b.start)) {
    const piece = template.slice(pos, slot.start);
    const hit = out.indexOf(piece, at);
    if (hit < 0) return false;
    at = hit + piece.length;
    pos = slot.end;
  }
  return out.endsWith(template.slice(pos));
};

const BODY = `1. 관련: 교육과정운영계획(2026. 3. 2.)
2. 과학 실험 재료를 아래와 같이 구입하고자 합니다.
  가. 구입 내용
| 품명 | 단가 | 개수 | 금액 |
| --- | --- | --- | --- |
| 비커 | 4,500 | 10 | 45,000 |
  나. 예산 항목: 과학 교과활동`;

describe("실제 품의서 양식", () => {
  const slots = resolveDocResponseSlots(PROPOSAL_TEMPLATE);

  test("쓸 자리에 이름이 붙고, 머리 장식과 결재 줄의 빈 칸은 자리가 아니다", () => {
    expect(names(PROPOSAL_TEMPLATE)).toEqual(["경유", "제목", "본문", "담당자", "부장", "교감", "시행 번호", "시행일", "공개"]);
    expect(slots.filter((slot) => !slot.optional).map((slot) => slot.name)).toEqual(["제목", "본문"]);
  });

  test("본문은 단락과 진짜 표로 들어가고, 자리 밖은 한 글자도 바뀌지 않는다", () => {
    const values = slots.map((slot) => ({ 제목: "과학 실험 재료 구입", 본문: officialBody(BODY) })[slot.name] || null);
    const out = fillDocResponseSlotsInOrder(PROPOSAL_TEMPLATE, values, slots);
    expect(out).toContain('<span style="font-size: 14px;">과학 실험 재료 구입</span>');
    expect(out).toContain("<p>1. 관련: 교육과정운영계획(2026. 3. 2.)</p><p>2. 과학");
    expect(out).toContain("<p>&nbsp;&nbsp;가. 구입 내용</p><table>");
    expect(out).toContain("과학 교과활동&nbsp; 끝.</p></td></tr></tbody></table>");
    expect(out).not.toContain("| 비커");
    const [title, body] = ["(제목 작성)", "<p>(본문작성)</p>"].map((mark) => PROPOSAL_TEMPLATE.split(mark));
    expect(out.startsWith(title[0])).toBe(true);
    expect(out.endsWith(body[1])).toBe(true);
  });

  test("채운 문서에서 자리 값을 다시 읽는다(표도 글로)", () => {
    const values = slots.map((slot) => ({ 제목: "과학 실험 재료 구입", 본문: BODY, 담당자: "김하늘" })[slot.name] || null);
    const read = readDocResponseSlotValues(PROPOSAL_TEMPLATE, fillDocResponseSlotsInOrder(PROPOSAL_TEMPLATE, values, slots));
    expect(read[1]).toBe("과학 실험 재료 구입");
    expect(read[2]).toContain("| 비커 | 4,500 | 10 | 45,000 |");
    expect(read[3]).toBe("김하늘");
  });

  test("견본 이름은 쓴 사람과 결재자로, 견본 날짜는 오늘로 바뀐다. 고정 결재자는 그대로다", () => {
    const { text, left } = settleSamples(PROPOSAL_TEMPLATE, PROPOSAL_TEMPLATE, {
      writer: "김하늘",
      approvers: [{ label: "부장", name: "이바다" }, { label: "교감/연구소장", name: "정나무" }],
      today: "2026-12-26",
    });
    expect(text).not.toContain("홍길동");
    expect(["김하늘", "이바다", "정나무", "박교장", "(2026.12.26.)"].filter((word) => !text.includes(word))).toEqual([]);
    expect(left).toEqual([]);
    expect(settleSamples(PROPOSAL_TEMPLATE, PROPOSAL_TEMPLATE, { writer: "김하늘" }).left).toEqual(["부장", "교감"]);
  });

  test("번호·이름 어느 쪽으로 가리켜도 그 자리에 들어간다", () => {
    const out = mergeDocResponseTemplate(PROPOSAL_TEMPLATE, "<<<SLOT 2>>>\n가 제목\n<<<END_SLOT>>>\n<<<SLOT 3. 본문>>>\n나 본문\n<<<END_SLOT>>>");
    expect(readDocResponseSlotValues(PROPOSAL_TEMPLATE, out).slice(0, 3)).toEqual(["", "가 제목", "나 본문"]);
  });
});

describe("표로 된 양식", () => {
  const items = table(
    ["품명", "수량", "금액"].map((name) => td(name)),
    [td(""), td(""), td("")],
    [td(""), td(""), td("")],
    [td("합계", ' colspan="2"'), td("")]
  );

  test("품목표의 빈 줄은 한 자리로 묶고, 품목이 많으면 줄을 늘린다", () => {
    const [rows, total] = blankSlots(items);
    expect([rows.kind, rows.count, rows.columns]).toEqual(["rows", 2, ["품명", "수량", "금액"]]);
    expect(total.name).toContain("합계");
    const out = applyEdits(items, slotEdits(items, rows, "공책 | 1 | 100\n연필 | 2 | 200\n자 | 3 | 300"));
    expect(out.match(/<tr>/g)).toHaveLength(5);
    expect(out.indexOf("자")).toBeLessThan(out.indexOf("합계"));
  });

  test("고르는 칸·날짜·목적 줄을 자리로 읽고 고른 보기만 표시한다", () => {
    const src = `${table([td("구분"), td("□ 교구 □ 소모품")], [td("기안일"), td("20  년   월   일")])}<p>1. 목적:</p><p>2. 기간:</p>`;
    const slots = blankSlots(src);
    expect(slots.map((slot) => [slot.kind, slot.name]).sort()).toEqual([["check", "구분"], ["date", "기안일"], ["label", "기간"], ["label", "목적"]].sort());
    const out = applyEdits(src, slots.flatMap((slot) => slotEdits(src, slot, { 구분: "소모품", 기안일: "2026-12-26", 목적: "실험", 기간: "3월" }[slot.name])));
    expect(out).toContain("□ 교구 ☑ 소모품");
    expect(out).toContain("2026년 12월 26일");
    expect(out).toContain("<p>1. 목적: 실험</p><p>2. 기간: 3월</p>");
    expect(keepsTemplate(src, slots.filter((slot) => slot.kind !== "check"), out.replace("☑", "□"))).toBe(true);
  });

  test("결재 도장 칸은 채울 자리가 아니다", () => {
    expect(blankSlots(table([td("담당"), td("부장"), td("교장")], [td(""), td(""), td("")]))).toEqual([]);
  });
});

describe("공문 표기와 셈", () => {
  test("끝 표시는 두 칸 띄우고, 표로 끝나면 다음 줄에 쓴다", () => {
    expect(officialBody("구입하고자 합니다. 끝.")).toBe("구입하고자 합니다.  끝.");
    expect(officialBody("구입하고자 합니다.")).toBe("구입하고자 합니다.  끝.");
    expect(officialBody("| 품명 | 금액 |\n| 공책 | 100 |")).toBe("| 품명 | 금액 |\n| 공책 | 100 |\n  끝.");
  });

  test("한글 금액은 숫자에서 만든다", () => {
    expect(hangulAmount(1234500)).toBe("일백이십삼만사천오백");
    expect(hangulAmount(100000000)).toBe("일억");
    expect(officialBody("금145,000원(금십사만원)")).toBe("금145,000원(금일십사만오천원)  끝.");
  });

  test("틀린 곱셈·합계·요일을 찾고, 맞으면 조용하다", () => {
    expect(wrongSums("| 품명 | 단가 | 개수 | 금액 |\n| 삽 | 3,000 | 10 | 30,000 |\n| 합계 | | 10 | 30,000원 |")).toEqual([]);
    expect(wrongSums("| 품명 | 단가 | 수량 | 금액 |\n| 삽 | 3,000 | 10 | 35,000 |\n| 합계 | | | 30,000 |")).toHaveLength(2);
    expect(wrongWeekdays("2026. 3. 2.(월) 14:00")).toEqual([]);
    expect(wrongWeekdays("2026. 3. 2.(화)")).toEqual(["2026. 3. 2.(화)는 (월)"]);
  });
});

describe("학교 작성 규칙", () => {
  const manual = { title: "공문서 작성법", content: `공문 기안 작성\n제목 관련 본문 붙임 끝 항목 표시 예시\n${"일반 원칙 줄입니다.\n".repeat(200)}물건 구입 기안 예시: 회람자 지정\n${"밴드 글 주의 사항입니다.\n".repeat(400)}` };

  test("규칙 자료만 고르고, 긴 자료에서는 이번 문서와 가까운 부분을 담는다", async () => {
    expect(ruleScore({ title: "졸업 요건", content: "졸업장은 공문으로 신청" })).toBe(0);
    const text = pickRules(manual.content, "실험 물건 구입 품의", 3000);
    expect(text.length).toBeLessThanOrEqual(3010);
    expect(text).toContain("회람자 지정");
    const rules = await loadWritingRules({ academyId: "a", schoolId: "s", userId: "u", about: "구입", find: async () => [{ title: "급식", content: "결재" }, manual] });
    expect(rules.title).toBe("공문서 작성법");
  });

  test("찾다가 실패해도 쓰기를 막지 않는다", async () => {
    expect(await loadWritingRules({ academyId: "a", schoolId: "s", userId: "u", find: async () => { throw new Error("x"); } })).toBeNull();
  });
});

describe("모르는 값뿐인 표 열", () => {
  const { withoutUnknownColumns } = official;
  test("말하지 않은 규격 열은 빼고, 아는 값이 하나라도 있으면 둔다", () => {
    expect(withoutUnknownColumns("가. 내역\n| 품명 | 규격 | 금액 |\n|---|---|---|\n| 비커 | 정보 없음 | 45,000원 |\n| 합계 | | 45,000원 |\n끝")).toBe("가. 내역\n| 품명 | 금액 |\n| --- | --- |\n| 비커 | 45,000원 |\n| 합계 | 45,000원 |\n끝");
    const kept = "| 품명 | 규격 |\n|---|---|\n| 비커 | 250ml |\n| 용지 | - |";
    expect(withoutUnknownColumns(kept)).toBe(kept);
  });
});

describe("forms 측정(2026-12-26)에서 카드와 답이 어긋난 곳", () => {
  const { numberRelated, officialBody: body, withoutUnknownColumns: drop } = official;
  test("「(추후 안내)」뿐인 열도 빼고, 뺀 열의 이름을 알려 준다", () => {
    const names = [];
    expect(drop("| 품명 | 규격 | 금액 | 구입처 |\n|---|---|---|---|\n| 간식 | (추후 안내) | 134,000원 | (미정) |\n| 합계 | | 134,000원 | |", names)).toBe("| 품명 | 금액 |\n| --- | --- |\n| 간식 | 134,000원 |\n| 합계 | 134,000원 |");
    expect(names).toEqual(["규격", "구입처"]);
  });
  test("번호가 빠진 「관련」을 1.로 하고 뒤 번호를 잇는다", () => {
    expect(body("관련: 교육과정운영계획\n1. 구입하고자 합니다.\n   가. 내역\n2. 총액은 금100원")).toBe("1. 관련: 교육과정운영계획\n2. 구입하고자 합니다.\n   가. 내역\n3. 총액은 금100원  끝.");
    for (const kept of ["1. 관련: 계획\n2. 구입", "인사말입니다.\n1. 관련: 계획", "관련: 계획\n가. 구입", "관련 부서와 협의함\n1. 구입"]) expect(numberRelated(kept)).toBe(kept);
  });
});

describe("맞게 쓴 기안에 붙던 경고(2026-12-26 forms 두 번째 측정)", () => {
  it("붙임이 없다고 쓴 줄은 두지 않고, 있는 붙임은 둔다", () => {
    expect(officialBody("1. 관련: 계획\n2. 신청합니다.\n\n붙임  없음.  끝.")).not.toContain("붙임");
    expect(officialBody("1. 관련: 계획\n2. 신청합니다.\n\n붙임  없음.  끝.")).toMatch(/신청합니다\.\s*끝\.$/);
    expect(officialBody("2. 제작합니다.\n붙임  견적서 1부.")).toContain("붙임  견적서 1부.  끝.");
  });

  const table = "| 구분 | A | B |\n|---|---|---|\n| 버스 | 1,800,000원 | 1,700,000원 |\n| 숙박 | 4,400,000원 | 4,800,000원 |\n| 합계 | 6,200,000원 | 6,500,000원 |";
  const said = [2, 900000, 40, 55000, 850000, 60000];

  it("말한 단가와 수량에서 셈한 금액·합계·차이는 근거 있는 수다", () => {
    expect(workedOut(table, said)).toEqual(expect.arrayContaining([1800000, 1700000, 4400000, 4800000, 6200000, 6500000, 300000]));
  });

  it("지어낸 금액과 그것이 든 합계는 인정하지 않는다", () => {
    const made = workedOut(table.replace("1,700,000", "1,730,000").replace("6,500,000", "6,530,000"), said);
    expect(made).not.toContain(1730000);
    expect(made).not.toContain(6530000);
    expect(made).toContain(6200000);
  });
});

describe("배점 표의 합계(2026-12-26 teacher)", () => {
  const table = (first) => `| 영역 | 적용 | 추론 | 서술형 | 영역별 합계 |\n|---|---|---|---|---|\n| 저항 | 1, 2 (${first}점) | 3 (5점) | 7 (10점) | ${first + 15}점 |\n| 전력 | 6 (5점) | | | 5점 |\n| 유도 | | | 8 (10점) | 10점 |\n| **유형별 합계** | **15점 (3문항)** | **5점** | **20점** | **40점 (6문항)** |`;
  it("맞으면 지나가고, 칸과 다르면 어디가 다른지 알린다", () => {
    expect(wrongPoints(table(10))).toEqual([]);
    expect(wrongPoints(table(15))).toEqual(["「적용」 합계는 15점이 아니라 20점", "「영역별합계」 합계는 40점이 아니라 45점"]);
  });
  it("구간으로 적은 채점 기준표는 보지 않는다", () => {
    expect(wrongPoints("| 요소 | 우수 | 보통 | 합계 |\n|---|---|---|---|\n| 내용 | 13~15점 | 9~12점 | 15점 |")).toEqual([]);
  });
});

test("셈 풀이를 옆에 적은 금액과 수량도 읽는다(2026-12-26 forms 8차)", () => {
  const table = "| 구분 | A여행사 |\n|---|---|\n| 버스 | 1,800,000원 (900,000원×2대) |\n| 숙박 | 4,400,000원 (55,000원×40명×2박) |\n| 합계 | 6,200,000원 |";
  expect(workedOut(table, [900000, 2, 55000, 40])).toEqual(expect.arrayContaining([1800000, 4400000, 6200000]));
  expect(wrongSums(`| 품명 | 금액 |\n|---|---|\n| 버스 | 1,800,000원 (900,000원×2대) |\n| 합계 | 1,900,000원 |`)).toHaveLength(1);
  expect(shownWork("| 식대 | 13식(2명×5회 + 1명×3회) |", [3, 5])).toEqual([13]);
  expect(shownWork("14식(2명×5회 + 1명×3회), 240,000원(20,000원×12시간)", [20000])).toEqual([]);
  const other = "| 항목 | A여행사 |\n|---|---|\n| 버스 | 900,000원 × 2대 = 1,800,000원 |\n| 식비 | 36,000원 × 40명 = 1,440,000원 |\n| 합계 | 3,240,000원 |";
  expect(workedOut(other, [900000, 2, 36000, 40])).toEqual(expect.arrayContaining([1800000, 1440000, 3240000]));
  expect(workedOut("| 구분 | 단가 | 수량 | 금액 |\n|---|---|---|---|\n| 식대 | 9,000원 | 15식 | 135,000원 |\n| 다과 | 9,000원 | 17식 | 153,000원 |", [9000, 3, 5])).toEqual(expect.arrayContaining([15]));
  expect(workedOut("| 다과 | 9,000원 | 17식 | 153,000원 |\n|---|---|---|---|\n| 다과 | 9,000원 | 17식 | 153,000원 |", [9000, 3, 5])).not.toContain(17);
  expect(workedOut("| 구분 | 단가 | 수량 | 금액 |\n|---|---|---|---|\n| 식대 | 9,000원 | 3명 × 5회 = 15식 | 135,000원 |", [9000, 3, 5])).toContain(15);
  expect(workedOut("| 항목 | A | B |\n|---|---|---|\n| 버스 | 1,800,000원 | 1,700,000원 |", [900000, 850000, 2])).toContain(100000);
});
