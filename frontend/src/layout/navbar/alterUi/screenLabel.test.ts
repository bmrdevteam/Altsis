import { screenLabel } from "./screenLabel";

it("화면 이름: 준 이름 → 화면 종류 → 읽은 이름 → 일반", () => {
  expect(screenLabel({ label: "2학년 과학", pageType: "course" })).toBe("2학년 과학");
  expect(screenLabel({ pageType: "activity" })).toBe("활동");
  expect(screenLabel({ pageType: "board" }, "보드")).toBe("일반");
  expect(screenLabel(null, "시간표")).toBe("시간표");
  expect(screenLabel(undefined)).toBe("일반");
});
