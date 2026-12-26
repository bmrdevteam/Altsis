import { pointsSaid, requiredNote, requiredSaid } from "../lib/activitySpec.js";

const q = (label, required) => ({ label, type: "text", required });
const marks = (message, questions) => requiredSaid({ title: "t", questions }, message).questions.map((one) => `${one.label}:${one.required}`).join(" ");

// #1918: 필수는 사용자 말이 정한다. 필수라 말하지 않은 문항을 모델이 required로 넘겨도 필수로 두지 않는다.
describe("requiredSaid(#1918)", () => {
  it("문항마다 정한 필수만 남긴다(제목의 같은 낱말은 문항으로 읽지 않는다)", () => {
    const message = "이 보드에 '[피클 시험] 77R 간식 신청 양식'을 만들어 줘. 설명은 '[피클 시험] 77R 간식 신청 점검'으로 하고, 질문은 이름(필수 단답)과 간식(객관식, 사과/바나나) 두 개, 마감은 2026-12-27 23:59로 해 줘.";
    expect(marks(message, [q("이름", true), q("간식", true)])).toBe("이름:true 간식:false");
    expect(marks("문항1 「이름」은 필수 단답, 문항2 「먹고 싶은 간식」은 선택으로.", [q("이름", true), q("먹고 싶은 간식", true)])).toBe("이름:true 먹고 싶은 간식:false");
    expect(marks("이름(필수)과 반(필수), 간식", [q("이름", true), q("반", true), q("간식", true)])).toBe("이름:true 반:true 간식:false");
  });

  it("「모두 필수」처럼 문항 마디 밖의 필수거나 문항 이름을 못 찾으면 모델 값을 둔다", () => {
    expect(marks("이름과 간식 두 개, 모두 필수로 해 줘", [q("이름", true), q("간식", true)])).toBe("이름:true 간식:true");
    expect(marks("필수 문항 둘로 신청서 만들어 줘", [q("이름", true), q("간식", true)])).toBe("이름:true 간식:true");
    expect(marks("이름과 간식 문항", [q("이름", true), q("간식", true)])).toBe("이름:true 간식:true");
  });
});

test("선택으로 돌린 문항을 모델에게 알린다 (#2610)", () => {
  const before = { title: "간식", questions: [{ type: "text", label: "이름", required: true }, { type: "radio", label: "간식", options: ["사과", "바나나"], required: true }] };
  const after = requiredSaid(before, "질문은 이름(필수 단답)과 간식(객관식, 사과/바나나) 두 개");
  expect(requiredNote(before, after)).toContain("「간식」은 필수라고 하지 않아 선택");
  expect(requiredNote(before, before)).toBe("");
});

describe("pointsSaid: 「각 N점」", () => {
  const quiz = (points) => ({ kind: "quiz", questions: [{ type: "radio", ...(points ? { points } : {}) }, { type: "textarea" }] });
  const got = (request, spec = quiz()) => pointsSaid(spec, request).questions.map((q) => q.points);
  test("배점을 넣지 않은 채점 문항을 말한 점수로 채운다", () => {
    expect(got("객관식 3문항(각 20점) 만들어 줘")).toEqual([20, undefined]);
    expect(got("문항당 5점으로")).toEqual([5, undefined]);
  });
  test("모델이 넣었거나, 점수가 둘이거나, 퀴즈가 아니면 그대로", () => {
    expect(got("각 20점", quiz(10))).toEqual([10, undefined]);
    expect(got("객관식 각 20점, 서술형 각 10점")).toEqual([undefined, undefined]);
    expect(got("각 20점", { ...quiz(), kind: "survey" })).toEqual([undefined, undefined]);
    expect(got("총 60점")).toEqual([undefined, undefined]);
  });
});
