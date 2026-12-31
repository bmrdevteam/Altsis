import { readFileSync } from "fs";
import { join } from "path";

// 창 안쪽이 통째로 밀려 올라가 머리가 사라지고 입력창이 가운데로 오던 일을 막는 두 규칙(jsdom은 배치를 하지 않아 글로 본다).
const read = (name: string) =>
  readFileSync(join(__dirname, "..", name), "utf8");

/** 그 클래스에 바로 적힌 규칙(안에 겹친 클래스는 뺀다) */
const rules = (file: string, selector: string) => {
  const css = read(file);
  const from = css.search(new RegExp(`^ *\\.${selector} \\{`, "m"));
  expect(from).toBeGreaterThanOrEqual(0);
  return css.slice(css.indexOf("{", from) + 1).split(/\n\s*[.&}][^\n]*/)[0];
};

describe("대화 창은 안의 목록만 구른다", () => {
  it("창 자체는 코드나 초점으로도 구르지 않는다", () => {
    expect(rules("chatUi/chatUi.module.scss", "panel")).toMatch(
      /overflow: clip;/,
    );
  });

  it.each([
    ["Alter.module.scss", "body"],
    ["../../pages/boards/altBoard/boardChat.module.scss", "messages_area"],
    ["chatUi/chatUi.module.scss", "listItems"],
  ])("%s의 .%s 목록은 숨긴 글을 제 안에 품는다", (file, selector) => {
    expect(rules(file, selector)).toMatch(/overflow-y: auto;/);
    expect(rules(file, selector)).toMatch(/position: relative;/);
  });
});
