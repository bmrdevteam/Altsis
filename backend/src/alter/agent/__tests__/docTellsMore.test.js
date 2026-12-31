import { matchDocAnswer } from "../docAnswerCheck.js";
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
  test("넷이면 하나를 숨기지 않고 다 적는다", () => {
    const out = withTold("만들었습니다.", told.slice(0, 4));
    expect(out).toContain("우산을 챙겨 오세요");
    expect(out).not.toContain("곳 더");
  });
  test("이름표만 다르고 답이 이미 말한 줄은 다시 적지 않는다(#3223 84묶음)", () => {
    expect(withTold("발신은 햇살중학교 김교사로 했습니다.", ["발신: 햇살중학교 김교사"])).toBe("발신은 햇살중학교 김교사로 했습니다.");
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

test("한 턴에 만든 여러 문서의 지어낸 말을 모두 알린다(2026-12-29 ch-52a: 마지막 학생의 글만 봄)", async () => {
  const doc = (who, line) => ({ kind: "document", title: `${who} 학부모님께`, content: `# ${who}\n\n${line}` });
  const draft = { ...doc("산이", "계산을 천천히 하도록 가정에서 격려해 주시기 바랍니다."), earlier: [doc("별이", "차근차근 푸는 모습이 무척 인상적이었습니다."), { kind: "sheet", title: "표", content: "{}" }] };
  const seen = [];
  const generate = async ({ messages }) => {
    seen.push(messages[0].content);
    return { text: messages[0].content.includes("[후보]") ? "1=2" : "OK" };
  };
  const text = await matchDocAnswer({ text: "두 학생의 학부모님께 드리는 글을 각각 만들었습니다. 카드에서 확인하시고 고칠 곳이 있으면 편하게 말씀해 주세요. 바로 고쳐 드리겠습니다.", draft, request: "확인 문제 결과를 한 명씩 써 줘", generate });
  expect(text).toContain("《별이 학부모님께》 「");
  expect(text).toContain("인상적이었습니다");
  expect(text).toContain("격려해 주시기");
  expect(seen.find((one) => !one.includes("[후보]"))).toContain("[별이 학부모님께]");
});

test("로그인한 사람 본인의 소개와 서명은 정해 넣은 내용이라 하지 않는다", async () => {
  const content = "안녕하십니까. 2학년 과학을 맡고 있는 김하늘입니다.\n담당 부서와 뒷정리 책임: 김하늘\n시험용 햇살중학교 과학 담당 김하늘 드림\n김하늘 교사가 주말마다 보충 수업을 엽니다";
  const generate = async () => ({ text: "1=2\n2=2\n3=2\n4=2\n5=2" });
  const all = await tellMade({ content, request: "학부모님께 알릴 글 써 줘", generate });
  const told = await tellMade({ content, request: "학부모님께 알릴 글 써 줘", self: "김하늘", generate });
  expect(all.filter((one) => !told.includes(one))).toEqual(["2학년 과학을 맡고 있는 김하늘입니다.", "시험용 햇살중학교 과학 담당 김하늘 드림"]);
  expect(told).toEqual(expect.arrayContaining(["담당 부서와 뒷정리 책임: 김하늘", "김하늘 교사가 주말마다 보충 수업을 엽니다"]));
});

test("표의 줄은 막대와 줄바꿈 없이 한 줄로 알린다", () => {
  const text = withTold("만들었습니다.", ["전달<br>7점 | 7점 모둠원 모두 발표했다 | 3점 일부만 발표했다"]);
  expect(text).toContain("「전달 7점 / 7점 모둠원 모두 발표했다 / 3점 일부만 발표했다」");
});
