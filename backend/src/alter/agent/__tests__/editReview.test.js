import { reviewEdit } from "../editReview.js";

const PRIOR = [
  "# 볼링 체험 협조 요청",
  "- 기간: 2027. 6. 7.(월) ~ 6. 11.(금), 5일간",
  "| 사용 일수 | 2027. 6. 7.(월) ~ 6. 11.(금) | 5일 |",
  "- 회신: 전화로 알려 주시면 됩니다. 문의가 있으면 언제든 연락해 주십시오.",
].join("\n");
const CONTENT = PRIOR.replace("6. 11.(금), 5일간", "6. 11.(금), 4일간(6. 10.(목) 제외)").replace("| 5일 |", "| 4일 |");
const request = "목요일은 빼고 나흘만 갈게";
const answering = (data) => {
  const calls = [];
  const generate = async (input) => {
    calls.push(input);
    return { text: typeof data === "string" ? data : JSON.stringify(data) };
  };
  return { calls, generate };
};

describe("고친 문서의 앞뒤 맞추기", () => {
  test("어긋난 줄을 맞추고 맞춘 줄을 답에 알린다", async () => {
    const { calls, generate } = answering({ edits: [{ find: "~ 6. 11.(금) | 4일", replace: "~ 6. 11.(금), 6. 10.(목) 제외 | 4일" }] });
    const out = await reviewEdit({ prior: PRIOR, content: CONTENT, request, generate });
    expect(out.content).toContain("6. 11.(금), 6. 10.(목) 제외 | 4일");
    expect(out.line).toContain("함께 고친 줄입니다: 「사용 일수");
    // 검토에는 없어진 줄과 새로 들어간 줄이 함께 간다.
    expect(calls[0].messages[0].content).toContain("<before>\n- 기간: 2027. 6. 7.(월) ~ 6. 11.(금), 5일간");
  });

  test("맞출 곳이 없거나, 답을 읽을 수 없거나, 너무 많이 바꾸거나, 없던 수를 들여오면 그대로 둔다", async () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ find: `줄${i}`, replace: "" }));
    for (const data of [{ edits: [] }, "맞는 것 같습니다", { edits: many }, { edits: [{ find: "| 4일 |", replace: "| 9일 |" }] }]) {
      expect(await reviewEdit({ prior: PRIOR, content: CONTENT, request, generate: answering(data).generate })).toBeNull();
    }
  });

  test("덧붙이기만 했거나 아주 다른 글이면 모델을 부르지 않는다", async () => {
    const { calls, generate } = answering({ edits: [] });
    await reviewEdit({ prior: PRIOR, content: `${PRIOR}\n- 준비물: 운동화`, request, generate });
    await reviewEdit({ prior: PRIOR, content: "전혀 다른 글입니다. ".repeat(20), request, generate });
    expect(calls).toHaveLength(0);
  });

  test("이번 말이 준 날짜를 지우는 고침은 받지 않는다", async () => {
    const data = { edits: [{ find: ", 4일간(6. 10.(목) 제외)", replace: "" }] };
    expect(await reviewEdit({ prior: PRIOR, content: CONTENT, request: "6월 10일은 빼고 나흘만", generate: answering(data).generate })).toBeNull();
  });
});
