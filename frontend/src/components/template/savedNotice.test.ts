import { templateSavedNotice } from "./savedNotice";

test("담기지 않은 그림·첨부가 있을 때만 몇 개인지 알린다", () => {
  expect(templateSavedNotice(0)).toBe("템플릿으로 저장했습니다.");
  expect(templateSavedNotice(3)).toBe(
    "템플릿으로 저장했습니다. 사진·첨부 3개는 빠졌습니다.",
  );
});
