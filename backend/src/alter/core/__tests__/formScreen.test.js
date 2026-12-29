import { formMeansActivity, namesAdminForm, onBoardScreen } from "../formScreen.js";

// #1353 #1412: 「양식」이 보드 활동인지 관리자 양식인지는 화면이 정한다.
describe("formScreen", () => {
  test("보드·활동 화면을 알아본다(관리자 양식 편집기는 아님)", () => {
    expect(onBoardScreen({ pageType: "activity" })).toBe(true);
    expect(onBoardScreen({ pageType: "general", boardId: "b1" })).toBe(true);
    expect(onBoardScreen({ pageType: "form-editor", boardId: "b1" })).toBe(false);
    expect(onBoardScreen(null)).toBe(false);
  });

  test("관리자 양식을 분명히 말하면 활동으로 읽지 않는다", () => {
    expect(namesAdminForm("관리자 양식 복사해 줘")).toBe(true);
    expect(namesAdminForm("시간표 양식 이름 바꿔 줘")).toBe(true);
    expect(formMeansActivity({ pageType: "board" }, "그 양식 삭제해 줘")).toBe(true);
    expect(formMeansActivity({ pageType: "board" }, "관리자 양식 삭제해 줘")).toBe(false);
    expect(formMeansActivity({ pageType: "calendar" }, "그 양식 삭제해 줘")).toBe(false);
  });
});
