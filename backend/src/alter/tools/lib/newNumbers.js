/**
 * 카드에 넣은 글의 숫자 가운데 말한 적도 셈한 적도 없는 것. 사람이 카드에서 보게 한다.
 * 「3시」를 15:00으로 적은 것은 말한 시각이고, 말한 단가×수량의 곱과 그 합계는 셈한 값이다. 항목 번호(1. 2.)는 뺀다.
 * 기안과 템플릿이 함께 쓴다: 템플릿 쪽은 셈한 합계까지 「대화에 없던 숫자」라고 했다.
 */
import { shownWork, workedOut } from "../../../services/docForm/sums.js";
import { timeKeysIn } from "../../core/draftChecks.js";
import { numbersIn, unsaidNumbers } from "./templateDoc.js";

export const newNumbers = (texts = [], known = "") => {
  const said = numbersIn(known).map(Number);
  const worked = texts.flatMap((text) => [workedOut, shownWork].flatMap((find) => find(text, said)));
  return unsaidNumbers(texts.map((value) => ({ value })), [known, ...timeKeysIn(known), ...worked].join("\n")).filter((number) => number.length > 1);
};
