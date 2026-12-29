import { agreed, applyEdits, finalCheck } from "../finalCheck.js";

const doc = (content, extra = {}) => ({ kind: "document", title: "당번표", content, ...extra });
const fault = (quote) => JSON.stringify({ faults: [{ quote, why: "「라온 샘」은 교사다", fix: "라온 선생님" }] });
const run = (result, replies, extra = {}) => {
  const asked = [];
  const complete = async (req) => {
    asked.push(req);
    const reply = replies[asked.length - 1];
    if (reply instanceof Error) throw reply;
    return { text: reply, usage: { totalTokens: 5 } };
  };
  const ctx = { school: { schoolName: "햇살중학교" }, user: { userName: "김도윤" } };
  return { asked, out: finalCheck({ result: { usage: { totalTokens: 10 }, cost: [], ...result }, message: "라온 샘이랑 마루 샘 바꿔 줘", history: [], ctx, complete, ...extra }) };
};

describe("내보내기 전 대조", () => {
  const wrong = { text: "라온 학생의 당번을 바꿨습니다.", draft: doc("당번 학생: 라온", { earlier: [doc("라온 학생 안내", { title: "안내" })] }) };
  it("두 검사가 함께 짚은 잘못을 답과 모든 문서에서 고치고, 쓴 양을 더한다", async () => {
    const edits = "<edit><old>라온 학생의</old><new>라온 선생님의</new></edit><edit><old>당번 학생</old><new>당번 교사</new></edit><edit><old>라온 학생 안내</old><new>라온 선생님 안내</new></edit>";
    const { out, asked } = run(wrong, [fault("라온 학생의 당번을"), `살핌\n${fault("라온 학생의 당번을 바꿨습니다")}`, edits]);
    expect(await out).toMatchObject({ text: "라온 선생님의 당번을 바꿨습니다.", draft: { content: "당번 교사: 라온", earlier: [{ content: "라온 선생님 안내" }] }, usage: { totalTokens: 25 } });
    expect(asked[0].messages[0].content).toContain("햇살중학교");
  });
  it("한쪽만 짚으면 고치지 않는다", async () => {
    const { out, asked } = run(wrong, [fault("라온 학생의 당번을"), '{"faults":[]}']);
    expect((await out).text).toBe(wrong.text);
    expect(asked).toHaveLength(2);
  });
  it("카드·물음·시트가 있거나 짧은 대답이면 묻지 않고, 오류면 그대로 낸다", async () => {
    for (const one of [{ ...wrong, confirmation: { id: "c" } }, { ...wrong, ask: { question: "?" } }, { text: "표", draft: { kind: "sheet", title: "표" } }, { text: "네." }]) {
      const { out, asked } = run(one, []);
      expect((await out).text).toBe(one.text);
      expect(asked).toHaveLength(0);
    }
    expect((await run(wrong, [new Error("x"), "{"]).out).text).toBe(wrong.text);
  });
  it("여러 번 나오는 곳과 글을 모두 지우는 고침은 하지 않는다", () => {
    expect(applyEdits({ text: "가 가" }, [{ from: "가", to: "나" }]).text).toBe("가 가");
    expect(applyEdits({ text: "가나" }, [{ from: "가나", to: "" }]).text).toBe("가나");
    expect(agreed([{ quote: "가나" }], [{ quote: "가나" }])).toEqual([]);
  });
});
