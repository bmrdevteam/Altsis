import { tellMade, withTold } from "../docTells.js";

const told = ["대상은 선착순으로 정합니다", "비용은 운영비로 냅니다", "담당은 총무부입니다", "우산을 챙겨 오세요", "점심은 각자 먹습니다"];

describe("정해 넣은 내용을 알리는 줄", () => {
  test("셋까지는 그대로 적는다", () => {
    const out = withTold("만들었습니다.", told.slice(0, 3));
    expect(out).toContain("「담당은 총무부입니다」");
    expect(out).not.toContain("곳 더");
  });
  test("더 있으면 몇 곳인지 밝힌다", () => {
    const out = withTold("만들었습니다.", told);
    expect(out).toContain("문서에 2곳 더 있으니");
    expect(out).not.toContain("우산을");
  });
  test("답이 이미 말한 줄은 세지 않는다", () => {
    expect(withTold("우산을 챙겨 오세요. 점심은 각자 먹습니다.", told)).not.toContain("곳 더");
  });
});

test("앞에서 낸 금액에 이름만 붙인 줄은 정해 넣은 내용이 아니다(2026-12-29 ch-34a)", async () => {
  const content = "4. 계약 금액: 연 금1,140,000원(금일백일십사만원)\n5. 선정 까닭: 비용은 운영비로 집행합니다 총무부가 맡습니다";
  const generate = async () => ({ text: "1=2\n2=2" });
  const told = await tellMade({ content, request: "거기로 하자. 품의서 써 줘", known: "나래오피스가 연 1,140,000원으로 가장 저렴합니다", generate });
  expect(told.join()).not.toContain("1,140,000");
  expect(told.join()).toContain("총무부");
});

test("표의 머리글과 이름만 적은 빈 줄은 정해 넣은 내용이 아니다(2026-12-29 ch-01c·08d)", async () => {
  const content = "| 구분 | 담당 | 팀장 | 교감 | 교장 |\n|---|---|---|---|---|\n| 도우미 명단 확정 준비 | - | - |  |  |\n| 비용 집행 부서 | 총무부 결정 사항 | - | | |";
  const generate = async ({ messages }) => ({ text: messages[0].content.includes("팀장") || messages[0].content.includes("도우미") ? "1=0" : "1=2" });
  expect((await tellMade({ content, request: "회의록 써 줘", generate })).join()).toContain("총무부");
});
