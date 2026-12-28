import { hasSelfTalk } from "../selfTalk.js";
import { statedLength } from "../docLength.js";

const before = "협조 공문을 만들었습니다.\n- 수신 기관명은 갈대습지 생태관장으로만 적었습니다.";

test("검사기의 혼잣말과 되풀이한 줄이 든 답은 받지 않는다(fin1 ch-02d)", () => {
  expect(hasSelfTalk(before, `${before}\n\nERROR: The original response is right. Let me reconsider.`)).toBe(true);
  expect(hasSelfTalk(before, `${before}\n\n수신 기관명은 갈대습지 생태관장으로만 적었습니다.`)).toBe(true);
  expect(hasSelfTalk(before, "협조 공문을 PDF로 만들었습니다.\n- 수신은 갈대습지 생태관장입니다.")).toBe(false);
  expect(hasSelfTalk("I made the letter for you.", "I made the English letter for you.")).toBe(false);
});

test("줄인 앞뒤 글자 수가 같은 수로 적히면 두 문서를 센 수로 적는다(full8 ch-10b)", () => {
  const [prior, content] = ["가".repeat(787), "나".repeat(520)];
  expect(statedLength({ text: "반 정도로 줄였습니다(787자 → 787자).", content, prior })).toBe("반 정도로 줄였습니다(787자 → 520자).");
  expect(statedLength({ text: "줄였습니다(787자 → 520자).", content, prior })).toBe("줄였습니다(787자 → 520자).");
});
