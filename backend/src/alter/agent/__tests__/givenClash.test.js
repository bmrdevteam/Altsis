/** 준 자료 안의 어긋남을 따로 찾아 안내로 싣는다(2026-12-29 ch-32a·50a·51a). */
import { clashNote, clashesIn, findGivenClashes, tellClashes } from "../givenClash.js";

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
    const found = await findGivenClashes({ message, generate: async () => ({ text: reply([real]) }) });
    expect(clashNote(found)).toContain("「모두 51명」");
    for (const text of [reply([]), "OK", ""]) expect(await findGivenClashes({ message, generate: async () => ({ text }) })).toEqual([]);
    expect(await findGivenClashes({ message, generate: async () => { throw new Error("x"); } })).toEqual([]);
    expect(clashNote([])).toBe("");
  });
  test("검산할 자료가 없는 말이거나 모델이 없으면 부르지 않는다", async () => {
    let calls = 0;
    await findGivenClashes({ message: "내일 회의 몇 시야?", generate: async () => { calls += 1; } });
    expect(calls).toBe(0);
    expect(await findGivenClashes({ message, generate: null })).toEqual([]);
  });
  test("답이 말하지 않은 어긋남만 끝에 붙인다", () => {
    const over = { one: "유림 9 6 5 6", other: "참여 5", why: "유림의 참여 점수 6점이 만점 5점을 넘습니다." };
    expect(tellClashes("「채점표」 시트를 만들었습니다.", [over])).toBe("「채점표」 시트를 만들었습니다.\n\n**확인해 주세요**: 유림의 참여 점수 6점이 만점 5점을 넘습니다.");
    const told = "유림의 참여 점수가 6점으로 만점 5점을 넘습니다. 그대로 넣었습니다.";
    expect(tellClashes(told, [over])).toBe(told);
    const total = { one: "합계 771,700원", other: "버스 320,000", why: "항목을 더하면 761,700원인데 합계는 771,700원으로 적혀 있습니다." };
    expect(tellClashes("사용 합계는 761,700원입니다.", [total])).toContain("확인해 주세요");
    expect(tellClashes("적힌 771,700원은 틀려서 761,700원으로 고쳤습니다.", [total])).not.toContain("확인해 주세요");
    expect(tellClashes("Done.", [over], "en")).toContain("**Please check**");
    expect(tellClashes("", [over])).toBe("");
  });
});
