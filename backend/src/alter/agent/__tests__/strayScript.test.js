import { fixStrayScript, onlyWordsChanged, strayWords } from "../strayScript.js";

const answer = "보관함에서 양식을 찾을 수 있어요. доступ 가능한 양식이 없으면 담당 선생님께 여쭤 보세요.";

describe("한국어 답에 섞인 다른 문자 낱말(2026-12-11 8차: 'доступ 가능한 양식')", () => {
  test("찾는다. 사용자가 그 문자로 물었거나 영어 답이면 보지 않는다", () => {
    expect(strayWords(answer, "보관함은 어디 있어?")).toEqual(["доступ"]);
    expect(strayWords(answer, "доступ 뜻이 뭐야?")).toEqual([]);
    expect(strayWords("The form is in the archive. доступ", "where?")).toEqual([]);
    expect(strayWords("2026학년도 수업 표입니다.", "")).toEqual([]);
  });

  test("낱말 자리만 바꾼 글만 받는다", () => {
    const good = answer.replace("доступ", "접근");
    expect(onlyWordsChanged(answer, good, ["доступ"])).toBe(true);
    expect(onlyWordsChanged(answer, `${good} 덧붙인 말`, ["доступ"])).toBe(false);
    expect(onlyWordsChanged(answer, answer, ["доступ"])).toBe(false);
  });

  test("모델이 고친 글이 맞으면 쓰고, 다른 곳까지 바꿨거나 실패하면 원래 글", async () => {
    const fixed = answer.replace("доступ", "접근");
    const ok = async () => ({ text: fixed });
    expect(await fixStrayScript({ text: answer, message: "", generate: ok })).toBe(fixed);
    const rewrote = async () => ({ text: "양식은 보관함에 있습니다." });
    expect(await fixStrayScript({ text: answer, message: "", generate: rewrote })).toBe(answer);
    const fail = async () => {
      throw new Error("x");
    };
    expect(await fixStrayScript({ text: answer, message: "", generate: fail })).toBe(answer);
    let called = false;
    await fixStrayScript({ text: "깨끗한 한국어 답입니다.", generate: async () => ((called = true), { text: "" }) });
    expect(called).toBe(false);
  });
});
