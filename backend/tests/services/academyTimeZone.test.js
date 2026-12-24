import { loadSchoolTimeZone, requestTimeZone } from "../../src/services/academyTimeZone.js";

describe("학원의 시간대를 얻는 길", () => {
  test("저장한 학원은 그 값, 아니면 서울", async () => {
    const find = (timezone) => ({ findAcademy: async () => (timezone === null ? null : { timezone }) });
    expect(await loadSchoolTimeZone("a", find("America/New_York"))).toBe("America/New_York");
    expect(await loadSchoolTimeZone("a", find(undefined))).toBe("Asia/Seoul");
    expect(await loadSchoolTimeZone("a", find("KST"))).toBe("Asia/Seoul");
    expect(await loadSchoolTimeZone("a", find(null))).toBe("Asia/Seoul");
  });

  test("조회가 실패하면 서울이다", async () => {
    expect(await loadSchoolTimeZone("a", { findAcademy: async () => { throw new Error("down"); } })).toBe("Asia/Seoul");
  });

  test("학원 id가 없으면 조회하지 않는다", async () => {
    const findAcademy = jest.fn();
    expect(await loadSchoolTimeZone("", { findAcademy })).toBe("Asia/Seoul");
    expect(findAcademy).not.toHaveBeenCalled();
  });

  test("한 요청에서는 한 번만 조회한다", async () => {
    const findAcademy = jest.fn(async () => ({ timezone: "Europe/Berlin" }));
    const req = { user: { academyId: "a" } };
    const zones = await Promise.all([requestTimeZone(req, { findAcademy }), requestTimeZone(req, { findAcademy })]);
    expect(zones).toEqual(["Europe/Berlin", "Europe/Berlin"]);
    expect(await requestTimeZone(req, { findAcademy })).toBe("Europe/Berlin");
    expect(findAcademy).toHaveBeenCalledTimes(1);
    expect(await requestTimeZone({ user: { academyId: "b" } }, { findAcademy })).toBe("Europe/Berlin");
    expect(findAcademy).toHaveBeenCalledTimes(2);
  });
});
