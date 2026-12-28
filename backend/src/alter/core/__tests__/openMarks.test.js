import { openMarksNote } from "../openMarks.js";

test("앞 문서의 「확인 필요」 줄을 옮겨 적고, 정해진 뒤 맞지 않게 된 줄은 지우게 한다", () => {
  const note = openMarksNote("# 안내\n- 10점이면 퇴사합니다. [확인 필요]\n- 15점이면 심의합니다. [확인 필요]\n- 외출은 전날까지");
  expect(note).toContain("- 10점이면 퇴사합니다. [확인 필요]\n- 15점이면 심의합니다. [확인 필요]\n");
  expect(note).not.toContain("외출은");
  expect(openMarksNote("# 안내\n- 외출은 전날까지")).toBe("");
});
