/** 「확인할 것」은 카드에 그대로 보인다: 발표·시트·홈페이지의 지시문이 모두 같은 규칙을 받는다. */
import { editPrompt, writePrompt } from "../../src/services/aiDrafts/skills/deck/prompts.js";
import { pagesPrompt } from "../../src/services/aiDrafts/skills/sheet/pagePrompt.js";
import { sheetPrompt } from "../../src/services/aiDrafts/skills/sheet/prompts.js";
import { sitePrompt } from "../../src/services/aiDrafts/skills/site/prompts.js";

const TURN = { request: "광합성", source: "", guide: "", mood: "", view: "", today: "2026-12-27", schoolName: "" };
const STYLED = { styled: { picked: null } };

test.each([
  ["발표 만들기", writePrompt({ ...TURN, ...STYLED }), "쪽 번호나 쪽 제목으로 부르고"],
  ["발표 고치기", editPrompt({ ...TURN, styled: null, look: null }), "쪽 번호나 쪽 제목으로 부르고"],
  ["새 시트", pagesPrompt({ ...TURN, ...STYLED }), "쪽 제목이나 머리글로 부르고"],
  ["시트 고치기", sheetPrompt({ ...TURN, styled: null }), "칸 주소나 머리글로 부르고"],
  ["홈페이지", sitePrompt(TURN), "구역 제목으로 부르고"],
])("%s: 안쪽 이름 대신 선생님이 아는 이름으로 적게 한다", (_, prompt, place) => {
  const section = prompt.split("## 확인할 것\n")[1].split("\n\n")[0];
  expect(section).toContain(place);
  expect(section).toContain("영어 이름은 쓰지 마세요");
});

test("발표 고치기의 그림 안내에 짜임 이름이 채워진다", () => {
  const prompt = editPrompt({ ...TURN, styled: null, look: null, withPictures: true });
  expect(prompt).toContain("새 쪽(cover·ask·list·big·end)에는");
  expect(prompt).not.toContain("${");
});
