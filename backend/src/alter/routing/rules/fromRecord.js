/**
 * 겪은 일의 기록을 주고 글을 써 달라는 말인가(「우리 반이 …을 기른 기록이야」).
 * 넉 줄짜리 기록으로 쓴 읽기 자료가 기록에 없는 장면을 우리 반이 본 것처럼 적고 답에서도 알리지 않았다(2026-12-28 chain2 ch-16d).
 * 학생을 평가하는 메모는 givenNotes.js가 따로 본다.
 */
import { didIt, tellsPastRecord } from "../../core/pastRecord.js";
import { givesPeopleNotes } from "../../core/noteActions.js";
import { asksToWrite } from "./intent.js";

const RECORD = "기록";
/** 「…을 기른 기록」·「우리가 본 기록」처럼 한 일을 꾸민 말. 「지난 시간 기록」은 받침이 같아도 이름말이다(tc-lesson-next). */
const PARTICLES = "을를가이에서로와과";
const didSomething = (said) => {
  const words = said.split(/\s+/);
  return words.some((word, i) => i > 1 && word.startsWith(RECORD) && didIt(words[i - 1]) && PARTICLES.includes(words[i - 2].at(-1)));
};

/** 이번 말이나, 앞에서 준 기록으로 이어 쓰는 말. */
export const writesFromRecord = (message, earlier = "") => {
  const said = [earlier, message].filter(Boolean).join("\n").trim();
  return asksToWrite(message) && !givesPeopleNotes(message) && tellsPastRecord(said) && didSomething(said);
};

export const FROM_RECORD_NOTE =
  "사용자가 준 것은 실제로 겪은 일의 기록입니다. 「우리가 보았다·했다·느꼈다」로 적는 일은 기록에 있는 것만입니다. 글을 채우려고 덧붙이는 지식은 그때 있었던 장면처럼 쓰지 말고, 언제나 맞는 설명(「…은 보통 …합니다」)으로 문장을 갈라 쓰세요. 기록에 없는 일이 더 있어야 글이 되면 무엇을 더 알려 주면 되는지 답에 한 번만 물으세요.";
