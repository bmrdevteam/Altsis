import { courseInitials } from "./CourseCoverImage";

describe("표지의 두 글자", () => {
  it.each([
    ["과학 탐구", "과학"],
    ["  Math", "Ma"],
    ["[1학년] 과학 탐구", "과학"],
    ["(심화)[A] 수학", "수학"],
    ["[방과후]", "방과"],
    ["「시」 읽기", "시」"],
    ["🎨 미술", "미술"],
    ["", ""],
  ])("%s → %s", (title, text) => expect(courseInitials(title)).toBe(text));
});
