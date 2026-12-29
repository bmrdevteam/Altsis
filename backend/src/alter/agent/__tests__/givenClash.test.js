/** 준 자료 안의 어긋남을 따로 찾아 안내로 싣는다(2026-12-29 ch-32a·50a·51a). */
import { clashesIn, givenClashNote } from "../givenClash.js";

const message = "방 배정 표 짜 줘.\n남학생 27명, 여학생 22명, 모두 51명\n방: 5인실 6개, 4인실 6개";
const reply = (clashes) => JSON.stringify({ checks: ["27+22=49, 적힌 합계 51, 다름"], clashes });
const real = { one: "남학생 27명, 여학생 22명", other: "모두 51명", why: "더하면 49명인데 51명으로 적음" };

describe("준 자료의 어긋남", () => {
  test("모델이 찾은 두 곳이 모두 사용자의 말에 있을 때만 싣는다", () => {
    expect(clashesIn(reply([real]), message)).toEqual([real]);
    expect(clashesIn(reply([{ ...real, other: "모두 60명" }, { ...real, other: real.one }, { ...real, why: "" }]), message)).toEqual([]);
    expect(clashesIn(`설명\n${reply([{ ...real, one: "남학생  27명,여학생 22명" }])}`, message)).toHaveLength(1);
  });
  test("찾으면 안내를 쓰고, 없거나 깨진 답이거나 부르다 실패하면 비운다", async () => {
    expect(await givenClashNote({ message, generate: async () => ({ text: reply([real]) }) })).toContain("「모두 51명」");
    for (const text of [reply([]), "OK", ""]) expect(await givenClashNote({ message, generate: async () => ({ text }) })).toBe("");
    expect(await givenClashNote({ message, generate: async () => { throw new Error("x"); } })).toBe("");
  });
  test("검산할 자료가 없는 말이거나 모델이 없으면 부르지 않는다", async () => {
    let calls = 0;
    await givenClashNote({ message: "내일 회의 몇 시야?", generate: async () => { calls += 1; } });
    expect(calls).toBe(0);
    expect(await givenClashNote({ message, generate: null })).toBe("");
  });
});
