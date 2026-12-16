import { activityMissLine, titlePattern } from "../lib/settingsCatalog.js";

// 비공개 활동을 공개로 바꾸려다 이름으로 못 찾으면 모델이 「권한이 없다」고 답했다(#1362, 작성자·보드 관리자였음).
describe("활동을 못 찾은 것과 권한이 없는 것을 다르게 알린다 (#1362)", () => {
  test("이름이 맞는 활동이 없으면 권한 문제가 아니라고 밝히고 다시 찾게 한다", () => {
    const line = activityMissLine("응답 점검", 0);
    expect(line).toContain("찾지 못했습니다(권한 문제가 아님)");
    expect(line).not.toContain("작성자만");
  });

  test("이름은 맞는데 바꿀 수 없으면 몇 개를 찾았고 누가 바꾸는지 말한다", () => {
    const line = activityMissLine("응답 점검", 2);
    expect(line).toContain("2개 찾았지만 이 계정은 바꿀 수 없습니다");
    expect(line).toContain("비공개 활동은 작성자만");
  });

  test("낫표로 감싼 한 낱말 제목도 찾는다", () => {
    expect(titlePattern("「응답점검」").test("응답점검")).toBe(true);
  });
});
