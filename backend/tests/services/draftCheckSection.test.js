/** 「확인할 것」은 카드에 그대로 보인다: 발표·시트·홈페이지의 지시문이 모두 같은 규칙을 받는다. */
import { fixedText, plainChecks } from "../../src/services/aiDrafts/kernel/checkSection.js";
import { DECK_LAYOUTS, DECK_NAMES } from "../../src/services/aiDrafts/skills/deck/contract.js";
import { editPrompt, writePrompt } from "../../src/services/aiDrafts/skills/deck/prompts.js";
import { pagesPrompt } from "../../src/services/aiDrafts/skills/sheet/pagePrompt.js";
import { SHEET_NAMES } from "../../src/services/aiDrafts/skills/sheet/contract.js";
import { sheetPrompt } from "../../src/services/aiDrafts/skills/sheet/prompts.js";
import { SITE_KINDS, SITE_NAMES } from "../../src/services/aiDrafts/skills/site/contract.js";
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

test("그래도 남은 안쪽 이름은 화면의 말로 바꾸고 조사를 맞춘다", () => {
  const deck = (line, known) => plainChecks([line], DECK_NAMES, known)[0];
  expect(deck("단원명은 비워 두었으니 1쪽 sub에 채우세요.")).toBe("단원명은 비워 두었으니 1쪽 작은 제목에 채우세요.");
  expect(deck("cover의 sub를 확인하세요. 중요성은 3쪽(end)에 모았습니다.")).toBe("표지의 작은 제목을 확인하세요. 중요성은 3쪽(마무리)에 모았습니다.");
  expect(plainChecks(["columns와 hero를 보세요"], SHEET_NAMES)[0]).toBe("열과 hero를 보세요");
  expect(plainChecks(["hero는 비웠습니다"], SITE_NAMES)[0]).toBe("첫머리는 비웠습니다");
});

test("영어로 쓴 줄, 요청에 있는 낱말, 주소는 그대로 둔다", () => {
  expect(plainChecks(["Check the list at the end."], DECK_NAMES)).toEqual(["Check the list at the end."]);
  expect(plainChecks(["cover 곡의 원곡자를 확인하세요."], DECK_NAMES, "cover 곡 소개")).toEqual(["cover 곡의 원곡자를 확인하세요."]);
  expect(plainChecks(["title@school.kr과 example.title을 확인하세요."], DECK_NAMES)).toEqual(["title@school.kr과 example.title을 확인하세요."]);
});

test("모든 짜임과 구역에 화면의 말이 있다", () => {
  expect(DECK_LAYOUTS.filter((name) => !DECK_NAMES[name])).toEqual([]);
  expect(Object.keys(SITE_KINDS).filter((name) => !SITE_NAMES[name])).toEqual([]);
});

test("받은 메모와 다르게 쓴 것을 따로 받아 답에 적는다(ch-17c)", () => {
  expect(writePrompt({ ...TURN, ...STYLED })).toContain('"fixed":[]');
  expect(fixedText([])).toBe("");
  expect(fixedText(["달은 햇빛을 반사합니다."])).toBe("\n\n받은 내용과 다르게 쓴 것이 있습니다. 확인해 주세요.\n- 달은 햇빛을 반사합니다.");
});
