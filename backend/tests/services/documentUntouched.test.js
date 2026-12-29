/** 답이 지금 문서를 그대로 옮긴 것인지 보는 눈. 작은 고침을 「그대로」로 읽으면 헛되이 한 번 더 부른다. */
import { isUntouched } from "../../src/services/docDesign/untouched.js";

const BEFORE = "[[1]]\n수업 계획<br>별 보는 밤\n\n[[2]]\n### 1 차례\n\n[[3]]\n| 차시 | 활동 |\n| --- | --- |\n| 1차시 | 별자리 익히기 |\n\n[[4]]\n- 별자리판 3개\n- 손전등";

test.each([
  ["글자까지 같다", BEFORE],
  ["번호가 없고 칸을 붙여 적었다", "수업 계획\n별 보는 밤\n\n### 차례\n\n|차시|활동|\n|:--|:--|\n|1차시|별자리 익히기|\n\n- 별자리판 3개\n- 손전등"],
  ["값만 비웠다", BEFORE.replace("별자리판 3개", "별자리판 (선생님이 채움)")],
  ["통째로 울타리에 넣었다", `\`\`\`markdown\n${BEFORE}\n\`\`\``],
])("그대로인 답: %s", (_, written) => expect(isUntouched(BEFORE, written)).toBe(true));

test.each([
  ["낱말 하나", BEFORE.replace("손전등", "붉은 손전등")],
  ["수 하나", BEFORE.replace("3개", "5개")],
  ["띄어쓰기", BEFORE.replace("별자리 익히기", "별자리익히기")],
  ["굵게", BEFORE.replace("손전등", "**손전등**")],
  ["한 줄 빼기", BEFORE.replace("\n- 손전등", "")],
  ["차례 바꾸기", BEFORE.replace("- 별자리판 3개\n- 손전등", "- 손전등\n- 별자리판 3개")],
  ["비우면서 다른 말을 더함", BEFORE.replace("별자리판 3개", "지도 (선생님이 채움)")],
])("고친 답: %s", (_, written) => expect(isUntouched(BEFORE, written)).toBe(false));

test("견줄 문서가 없으면 그대로가 아니다", () => expect(isUntouched("", "")).toBe(false));
