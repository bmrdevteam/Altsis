import i18n from "i18n";
import { screenLabel } from "./screenLabel";

it("화면 이름: 준 이름 → 화면 종류 → 읽은 이름 → 일반", () => {
  expect(screenLabel({ label: "2학년 과학", pageType: "course" })).toBe("2학년 과학");
  expect(screenLabel({ pageType: "activity" })).toBe("활동");
  expect(screenLabel({ pageType: "board" }, "보드")).toBe("일반");
  expect(screenLabel(null, "시간표")).toBe("시간표");
  expect(screenLabel(undefined)).toBe("일반");
});

it("패널에만 보이는 이름이라 화면 언어를 따른다. 화면이 준 이름은 그대로", async () => {
  await i18n.changeLanguage("en");
  try {
    expect(screenLabel({ pageType: "activity" })).toBe("Activity");
    expect(screenLabel({ pageType: "syllabus-edit" })).toBe("Write syllabus");
    expect(screenLabel(undefined)).toBe("General");
    expect(screenLabel({ pageType: "board" })).toBe("General");
    expect(screenLabel({ label: "2학년 과학", pageType: "course" })).toBe("2학년 과학");
  } finally {
    await i18n.changeLanguage("ko");
  }
});
