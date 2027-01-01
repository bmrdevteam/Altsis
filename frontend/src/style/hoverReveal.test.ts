import { readFileSync } from "fs";
import { join } from "path";

/** 손가락 화면에는 「올리기」가 없다. 마우스를 올려야 보이던 단추가 다시 숨지 않게 지킨다. */
it.each([
  ["layout/navbar/chatUi/chatUi.module.scss", ".listMenuBtn", "대화 줄의 「메뉴」"],
  ["pages/boards/views/boardGalleryView.module.scss", ".pinBtn", "보드 카드의 「상단에 고정」"],
  ["pages/boards/altBoard/altBoard.module.scss", ".actionCell", "시트 줄의 「삭제」"],
  ["pages/boards/survey/survey.module.scss", ".attachItemClose", "설문 첨부의 「빼기」"],
])("%s의 %s: %s는 손가락 화면에서 늘 보인다", (file, selector) => {
  const scss = readFileSync(join(__dirname, "..", file), "utf8");
  const rule = scss.slice(scss.indexOf(`\n${selector} {`)).split("\n}")[0];
  expect(rule).toContain("@include hover-reveal");
  expect(rule).not.toMatch(/\bopacity: 0;/);
});

it("hover-reveal은 손가락 화면과 키보드 초점에서 보인다", () => {
  const mixin = readFileSync(join(__dirname, "_hoverReveal.scss"), "utf8");
  expect(mixin).toMatch(/&:focus-visible \{\s*opacity: 1;/);
  expect(mixin).toMatch(/@media \(hover: none\) \{\s*opacity: \$rest;/);
});
