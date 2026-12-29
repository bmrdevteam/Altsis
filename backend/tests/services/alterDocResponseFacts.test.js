/** 기안문 칸이 요구하는 날짜·금액이 요청에 있는가(services/alterDocResponseFacts.js). */
import { missingDocFacts, pageFactsAsk } from "../../src/services/alterDocResponseFacts.js";

const TABLE = `| 항목 | 내용 |
|---|---|
| 제목 | (작성) |
| 진료일 | (작성) |
| 금액 | (금액 작성) |
| 기안일 | (작성) |

1. 목적: (내용)
2. (일시 입력)
`;

describe("기안문 빠진 사실", () => {
  test("표의 항목 이름과 칸 이름으로 날짜·금액을 읽고, 기안일은 묻지 않는다", () => {
    expect(missingDocFacts([TABLE], "병원비 기안문 만들어줘")).toEqual(["진료일", "금액", "일시"]);
  });

  test("요청에 날짜·금액이 있으면 묻지 않는다", () => {
    expect(missingDocFacts([TABLE], "12월 18일 진료, 3만 원이에요")).toBeNull();
    expect(missingDocFacts([TABLE], "2026.12.18 병원, 30,000원")).toBeNull();
    expect(missingDocFacts([TABLE], "어제 병원 다녀옴")).toEqual(["금액"]);
  });

  test("HTML 표 칸도 앞 셀 이름으로 읽는다", () => {
    const html = "<table><tr><td>진료 기간</td><td>(작성)</td></tr><tr><td>청구 금액</td><td>(작성)</td></tr></table>";
    expect(missingDocFacts([html], "병원비")).toEqual(["진료 기간", "청구 금액"]);
  });

  test("날짜·금액을 요구하는 칸이 없으면 묻지 않는다", () => {
    expect(missingDocFacts(["1. 목적: (내용)\n2. 내용: (본문 작성)"], "병원비")).toBeNull();
    expect(missingDocFacts([], "병원비")).toBeNull();
  });
});

describe("다듬는 말에는 새 사실을 묻지 않는다(2026-12-26 스킬 측정)", () => {
  const page = (over) => ({ writeMode: "refine", fields: [{ fieldId: "d", type: "docResponse", template: TABLE }], ...over });
  test("이미 쓴 기안은 바로 다듬고, 빈 양식이 그대로 든 칸은 묻는다", () => {
    const written = TABLE.replace("(금액 작성)", "225000").replace("| 제목 | (작성) |", "| 제목 | 교재 삼 |");
    expect(pageFactsAsk(page({ currentResponses: { d: written } }), "공문 말투로 다듬어 줘")).toBeNull();
    expect(pageFactsAsk(page({ currentResponses: { d: TABLE } }), "공문 말투로 다듬어 줘")).not.toBeNull();
    expect(pageFactsAsk(page({ writeMode: "create", currentResponses: { d: written } }), "새로 써 줘")).not.toBeNull();
  });
});
