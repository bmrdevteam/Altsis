/**
 * 그 자리에서 확인 카드 한 장으로 끝나는 말인가: 일정 넣기·바꾸기·지우기, 알림, 설정 바꾸기, 이름을 부른 사람에게 1:1 메시지 보내기, 활동을 안 낸 사람에게 알림 보내기, 학교 관리자로 지정하거나 내리기. 모델을 부르지 않는다.
 *
 * 챗봇은 이런 말에 「에이전트로 이어서 할까요?」를 물었다. 맞으면 묻지 않고 runners/chat/quickDelegate.js가 카드를 낸다.
 * 여기서는 넓게 받고 뜻은 스킬이 가른다. 문서·활동을 만드는 말, 다른 화면에서 하는 일, 강의실 예약처럼 제 도구가 있는 일은 받지 않는다.
 */
import { docKindOf } from "../core/docSkeletons.js";
import { withoutQuoted } from "../core/quotedName.js";
import { asksToAct } from "../tools/lib/externalGuard.js";
import { matchSettings } from "../tools/lib/settingsCatalog.js";
import { asksOnly, isQuestionOrComplaint } from "./rules/intent.js";
import { taskRequest } from "./rules/taskRequest.js";
import { routeTurn } from "./routeTurn.js";
import { asksForScreen, screenSkillFor } from "./screenSkill.js";

/** 붙여 준 자료나 여러 가지를 시킨 긴 말은 받지 않는다. */
const MAX_CHARS = 240;
/** 보낼 글(200자까지)을 그대로 적어 준 말은 그만큼 길다. */
const SEND_MAX_CHARS = 400;
const DIRECT = "메시지";
/** 권한 설정의 별칭에 「학생」이 있어, 학생 이야기면 무엇이든 설정을 바꾸는 말로 보고 모델을 한 번 헛되이 불렀다. */
const STUDENT = "학생";
const EVENT = "일정";
const CALENDAR = "캘린더";
const NOTIFY = "알려";
const ALERT = "알림";
const REMINDER = "리마인더";
const MAKE = "만들";
const SCHEDULE = "schedule";
const ADMIN_SETUP = "adminSetup";
const ADMIN = "관리자";
/** 「8시에 출석 확인하라고 알려 줘」는 묻는 말이 아니라 알림을 만드는 말이다. */
export const REMIND = "라고 알려";
/** 이 갈래의 일은 그 도구가 따로 있다. */
const OWN_TOOLS = ["classroom", "approval"];

/** 「학부모 상담 일정」의 「학부모」, 「행사 계획 회의」의 「계획」으로도 잡히는 문서 종류. 문서 이름을 말한 것인지는 스킬이 가른다. */
const LOOSE_KINDS = ["parent-letter", "event-plan"];
/** 회의록·기안문처럼 문서 이름을 말했는가. */
export const namesDocument = (message) => !["", ...LOOSE_KINDS].includes(docKindOf(message));

/** 캘린더나 알림이라고 짚어 말했는가. 방금 만든 발표·문서에 넣으라는 말과 가른다. */
export const namesCalendar = (message) => [CALENDAR, NOTIFY, ALERT, REMINDER].some((word) => message.includes(word));

/** @returns {{ message: string, calendar: boolean, settings: boolean, send: boolean, remind: boolean, level: boolean } | null} message: 되묻기에 답한 말이면 처음 부탁과 합친 말 */
export const quickAsk = ({ message: said = "", history = [], pageContext = null } = {}) => {
  const message = taskRequest(said, history);
  const send = message.includes(DIRECT) && message.length <= SEND_MAX_CHARS && asksToAct(message);
  if (!message || (message.length > MAX_CHARS && !send) || (asksOnly(message) && !message.includes(REMIND)) || asksForScreen(message) || screenSkillFor({ message, pageContext })) return null;
  const answers = message !== String(said).trim(); // 「아 마감을 잘못 썼다. 15일이야」는 불만이 아니라 되물은 값에 답한 말이다
  const { families } = routeTurn({ message });
  // 「「학습 계획 설문」 활동 기간을 바꿔 줘」의 「계획」은 문서가 아니라 활동의 이름이다. 설정은 따옴표 밖의 말로만 가린다.
  const document = namesDocument(message);
  const acts = asksToAct(message);
  const alert = [NOTIFY, ALERT, REMINDER].some((word) => message.includes(word));
  // 누구에게 보내는지(활동을 안 낸 사람인지)는 스킬이 가른다. 「안 낸 사람 이름 알려 줘」는 묻는 말이라 여기 오지 않는다.
  const remind = send || (alert && (acts || message.includes(REMIND)));
  // 「실험실 안전 서약 안 낸 학생들한테 알림 보내 줘」는 실험실 일이 아니라 보내는 일이다.
  if (families.some((one) => OWN_TOOLS.includes(one))) return remind ? { message, calendar: false, settings: false, send, remind, level: false } : null;
  const onlySchedule = families.length === 1 && families[0] === SCHEDULE;
  const calendar = !document && ((alert && families.includes(SCHEDULE)) || (acts && (alert || onlySchedule || message.includes(EVENT) || message.includes(CALENDAR))));
  const settings = !namesDocument(withoutQuoted(message)) && !message.includes(MAKE) && (answers || !isQuestionOrComplaint(message)) && matchSettings(withoutQuoted(message).split(STUDENT).join(" ")).length > 0;
  const level = acts && !document && families.includes(ADMIN_SETUP) && message.includes(ADMIN); // 보드 관리자를 말한 것인지는 스킬이 가른다
  return calendar || settings || remind || level ? { message, calendar, settings, send, remind, level } : null;
};
