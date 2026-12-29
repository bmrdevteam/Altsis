import { findRejected, judgeLive, runQuickCheck, withoutRejected, withRejected } from "../gate.js";
import rejectedFile from "../rejectedModels.json";

// 이음오피스 아이디어 5: 모델 들이기 관문. 짧은 확인 → 15문제, 떨어진 모델은 저장소 파일에 남긴다.
const scripted = (turns) => {
  let at = 0;
  return async ({ forceFinal }) => {
    if (forceFinal) return { text: "확인을 마쳤습니다.", toolCalls: [] };
    const next = turns[at];
    at += 1;
    return next || { text: "", toolCalls: [] };
  };
};
const call = (date) => ({ text: "", toolCalls: [{ id: `c${date}`, name: "get_school_day", arguments: { date } }] });

describe("모델 들이기 관문", () => {
  test("도구를 한 번 부르고 결과로 한국어 답을 쓰면 짧은 확인 통과", async () => {
    const out = await runQuickCheck({ generate: scripted([call("2027-05-14"), { text: "5월 14일에는 체육대회가 9시부터 운동장에서 열립니다.", toolCalls: [] }]) });
    expect(out).toMatchObject({ pass: true, reasons: [], toolSteps: 1 });
  });

  test("도구를 안 부르거나, 날짜가 틀리거나, 영어로 답하면 떨어진다", async () => {
    const none = await runQuickCheck({ generate: scripted([{ text: "체육대회가 있을 거예요.", toolCalls: [] }]) });
    expect(none.reasons).toContain("도구를 부르지 않음");
    const wrong = await runQuickCheck({ generate: scripted([call("2027-05-15"), { text: "그날은 일정이 없습니다.", toolCalls: [] }]) });
    expect(wrong.reasons).toEqual(expect.arrayContaining(["날짜 인자가 틀림", "도구 결과(일정 이름)를 답에 쓰지 않음"]));
    const english = await runQuickCheck({ generate: scripted([call("2027-05-14"), { text: "There is a sports day (체육대회) on May 14.", toolCalls: [] }]) });
    expect(english.reasons).toContain("한국어 답이 아님");
  });

  test("같은 호출을 되풀이하면 고리 멈춤으로 떨어지고, 호출이 깨지면 까닭을 남긴다", async () => {
    const loop = await runQuickCheck({ generate: scripted([call("2027-05-14"), call("2027-05-14"), call("2027-05-14"), call("2027-05-14")]) });
    expect(loop.pass).toBe(false);
    const broken = await runQuickCheck({
      generate: async () => {
        throw new Error("401 invalid key");
      },
    });
    expect(broken.reasons[0]).toMatch(/호출 실패: 401/);
    expect(broken.broken).toBe(true);
  });

  test("15문제 결과는 통과율과 문제당 Alt로 판정한다", () => {
    expect(judgeLive({ cases: 15, passRate: 87, alt: 30 })).toMatchObject({ pass: true, avgAlt: 2 });
    expect(judgeLive({ cases: 15, passRate: 60, alt: 30 }).reasons).toEqual(["통과율 60% < 80%"]);
    expect(judgeLive({ cases: 15, passRate: 93, alt: 90 }).reasons).toEqual(["문제당 6.0 Alt > 5"]);
    expect(judgeLive({}).pass).toBe(false);
  });

  test("떨어진 기록은 모델마다 하나, 통과하면 지운다. 저장소 파일 모양을 지킨다", () => {
    const one = { provider: "gemini", model: "x", date: "2026-12-12", stage: "quick", reason: "도구를 부르지 않음" };
    const list = withRejected(withRejected([], one), { ...one, reason: "빈 답" });
    expect(list).toHaveLength(1);
    expect(findRejected(list, "gemini", "x").reason).toBe("빈 답");
    expect(findRejected(list, "openai", "x")).toBeNull();
    expect(withoutRejected(list, "gemini", "x")).toEqual([]);
    expect(Array.isArray(rejectedFile.rejected)).toBe(true);
  });
});
