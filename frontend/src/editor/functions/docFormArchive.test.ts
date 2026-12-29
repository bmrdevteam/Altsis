import { docFormArchive } from "./docFormArchive";

describe("docFormArchive", () => {
  const school = { formArchive: [{ label: "지금" }] };

  test("자료가 실어 온 양식을 먼저 쓴다", () => {
    const dbData = { bmr: { formArchive: [{ label: "발급 때" }] } };
    expect(docFormArchive(dbData, "bmr//archive//봉사", school)).toEqual([{ label: "발급 때" }]);
  });

  test("없으면 지금 학교 양식", () => {
    expect(docFormArchive({ bmr: {} }, "bmr//archive//봉사", school)).toEqual([{ label: "지금" }]);
    expect(docFormArchive(undefined, undefined, undefined)).toEqual([]);
  });
});
