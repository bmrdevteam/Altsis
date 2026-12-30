import {
  generateDraftChunk,
  namedStudentsOnly,
  parseEvaluationDraftLines,
  parseEvaluationDraftResponse,
} from "../../src/services/aiSkills.js";

const opts = { validIds: new Set(["s1", "s2"]), validLabels: new Set(["세부 능력 및 특기 사항", "수행평가"]) };

describe("평가 초안 응답 읽기(#793)", () => {
  it("라벨 띄어쓰기·목록 표시·표 세로줄·ID 괄호가 달라도 읽는다", () => {
    const text = [
      "- s1|||세부능력 및 특기사항|||실험 결과를 표로 정리해 발표함.",
      "| [s2] | 수행평가 | 탐구 보고서를 기한 안에 냄. |",
      "END",
    ].join("\n");
    expect(parseEvaluationDraftLines(text, opts)).toEqual([
      { studentId: "s1", values: { "세부 능력 및 특기 사항": "실험 결과를 표로 정리해 발표함." } },
      { studentId: "s2", values: { 수행평가: "탐구 보고서를 기한 안에 냄." } },
    ]);
  });

  it("알아본 줄 수를 세어, 형식을 못 읽은 것과 빈 값을 가른다", () => {
    expect(parseEvaluationDraftResponse("학생들의 기록을 살펴보면 다음과 같습니다.", opts).recognized).toBe(0);
    expect(parseEvaluationDraftResponse("s1|||수행평가|||\nEND", opts)).toEqual({ rows: [], recognized: 1 });
  });

  it("라벨 한 글자가 달라도 그 학생의 글로 읽는다", () => {
    const rows = parseEvaluationDraftLines("s1|||수행평가|||보고서를 냄.\ns2|||세부 능력 及 특기 사항|||사례를 비교함.\nEND", opts);
    expect(rows).toEqual([
      { studentId: "s1", values: { 수행평가: "보고서를 냄." } },
      { studentId: "s2", values: { "세부 능력 및 특기 사항": "사례를 비교함." } },
    ]);
  });

  it("못 알아본 레코드 줄은 앞 학생의 글에 붙이지 않고, 그 학생만 다시 받는다", async () => {
    const broken = "s1|||수행평가|||보고서를 냄.\ns2|||전혀 다른 항목|||사례를 비교함.\n이어진 문장.\nEND";
    expect(parseEvaluationDraftResponse(broken, opts)).toEqual({ rows: [{ studentId: "s1", values: { 수행평가: "보고서를 냄." } }], recognized: 1, unread: 1 });
    const replies = [broken, "s1|||수행평가|||바뀐 글.\ns2|||수행평가|||사례를 비교함.\nEND"];
    const out = await generateDraftChunk({ generate: async () => ({ text: replies.shift(), tokenUsage: null }), messages: [], parseOpts: opts, chunkLabel: "1묶음", emit: () => {}, retryNote: "다시" });
    expect(out.rows).toEqual([
      { studentId: "s1", values: { 수행평가: "보고서를 냄." } },
      { studentId: "s2", values: { 수행평가: "사례를 비교함." } },
    ]);
  });

  it("한 줄도 못 읽은 묶음은 무엇이 틀렸는지 적어 한 번만 다시 부른다", async () => {
    const calls = [];
    const replies = ["표로 정리했습니다:\n| 학생 | 내용 |", "s1|||수행평가|||보고서를 냄.\nEND"];
    const generate = async (messages, suffix) => {
      calls.push({ messages, suffix });
      return { text: replies[calls.length - 1], tokenUsage: { totalTokens: 10 } };
    };
    const out = await generateDraftChunk({
      generate,
      messages: [{ role: "user", content: "p" }],
      parseOpts: opts,
      chunkLabel: "1묶음",
      emit: () => {},
      retryNote: "다시",
    });
    expect(calls).toHaveLength(2);
    expect(calls[1].messages.at(-1)).toEqual({ role: "user", content: "다시" });
    expect(out.rows).toEqual([{ studentId: "s1", values: { 수행평가: "보고서를 냄." } }]);
    expect(out.tokenUsage.totalTokens).toBe(20);
  });

  it("읽은 묶음은 다시 부르지 않는다", async () => {
    let n = 0;
    const out = await generateDraftChunk({
      generate: async () => ((n += 1), { text: "s2|||수행평가|||냄.\nEND" }),
      messages: [],
      parseOpts: opts,
      chunkLabel: "1묶음",
      emit: () => {},
      retryNote: "다시",
    });
    expect(n).toBe(1);
    expect(out.rows).toHaveLength(1);
  });
});

describe("요청 글의 「이 학생만」(#794)", () => {
  const rows = Array.from({ length: 17 }, (_, i) => ({ studentId: `s${i + 1}`, studentName: `홍길동${String(i + 1).padStart(2, "0")}` }));

  it("이름과 좁히는 말이 있으면 그 학생만", () => {
    const picked = namedStudentsOnly("홍길동03의 세부 능력 및 특기 사항만 초안으로 써 줘. 다른 학생은 건드리지 마.", rows);
    expect(picked.map((r) => r.studentId)).toEqual(["s3"]);
  });

  it("이름만 나오고 좁히는 말이 없으면 좁히지 않는다", () => {
    expect(namedStudentsOnly("홍길동03은 발표를 잘했다는 점을 반영해 초안 만들어 줘", rows)).toEqual([]);
  });

  it("짧은 이름이 긴 이름 안에 걸리면 긴 이름을 고른다", () => {
    const short = [{ studentId: "a", studentName: "김민" }, { studentId: "b", studentName: "김민수" }];
    expect(namedStudentsOnly("김민수만 써 줘", short).map((r) => r.studentId)).toEqual(["b"]);
  });
});
