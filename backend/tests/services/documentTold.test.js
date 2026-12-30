/** 문서 스킬이 아는 것과, 교사에게 하는 말을 본문에서 떼는 일. */
import { knownFacts, takeCheck } from "../../src/services/aiDrafts/skills/document/told.js";

test("학교 이름과 오늘을 학교 시간대로 알린다", async () => {
  const text = await knownFacts({ school: { schoolName: "시험중학교" }, now: new Date("2026-12-30T16:00:00Z") });
  expect(text).toContain("오늘: 2026-12-31 (목)");
  expect(text).toContain("우리 학교: 시험중학교");
  expect(await knownFacts({ school: null })).not.toContain("우리 학교:");
});

test("교사에게 할 말은 본문에 남지 않는다. 없다고 하면 비운다", () => {
  const said = takeCheck("<<<TITLE>>>\n정산서\n<<<CONTENT>>>\n본문\n<<<CHECK>>>\n영수증 두 장의 금액이 같습니다.\n<<<END>>>");
  expect(said.check).toBe("영수증 두 장의 금액이 같습니다.");
  expect(said.text).not.toContain("영수증 두 장");
  expect(said.text).toContain("본문");
  expect(takeCheck("<<<CONTENT>>>\n본문\n<<<CHECK>>>\n없음\n<<<END>>>").check).toBe("");
  expect(takeCheck("<<<CONTENT>>>\n본문\n<<<END>>>")).toEqual({ text: "<<<CONTENT>>>\n본문\n<<<END>>>", check: "", more: [] });
});

test("따로 부탁한 나머지 문서의 이름을 떼어 낸다. 본문과 교사에게 할 말에는 남지 않는다", () => {
  const said = takeCheck("<<<CONTENT>>>\n본문\n<<<CHECK>>>\n날짜를 확인해 주세요.\n<<<MORE>>>\n- 「형성평가」\n형성평가\n<<<END>>>");
  expect(said).toEqual({ text: "<<<CONTENT>>>\n본문\n<<<END>>>", check: "날짜를 확인해 주세요.", more: ["형성평가"] });
  expect(takeCheck("<<<CONTENT>>>\n본문\n<<<CHECK>>>\n없음\n<<<MORE>>>\n없음\n<<<END>>>").more).toEqual([]);
});
