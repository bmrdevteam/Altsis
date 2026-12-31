/** 받은 1:1 메시지를 읽어 달라는 말인가(「안 읽은 1:1 메시지 정리해 줘」, 「1:1 메시지 온 거 보여 줘」). 보내거나 쓸 말, 화면을 열라는 말은 아니다. */
import { asksToAct } from "../tools/lib/externalGuard.js";
import { routeTurn } from "./routeTurn.js";
import { asksForScreen } from "./screenSkill.js";

const DIRECT = "1:1 메시지";
const UNREAD = "안 읽은";

export const asksDirectRead = (message = "") => {
  const text = String(message);
  if (!text.includes(DIRECT) || asksForScreen(text) || asksToAct(text)) return false;
  return text.includes(UNREAD) || routeTurn({ message: text }).flags.showSaved === true;
};
