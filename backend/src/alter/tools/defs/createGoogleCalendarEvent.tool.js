/**
 * 사용자 본인 구글 캘린더(기본 캘린더)에 일정 하나를 넣는다. 확인 카드를 누른 뒤에만 넣는다.
 * - 학원 스위치(alterGoogleCalendarEnabled, 기본 꺼짐)와 사용자의 연결이 있어야 한다.
 * - 참석자 초대는 하지 않는다(다른 사람에게 메일이 가지 않게).
 */

import { sayParts } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { CARD_SUMMARY_LIMIT } from "../../core/confirmation.js";
import { activeGoogleAccount, insertGoogleCalendarEvent } from "../../../services/alterGoogleCalendar.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { inComingYear } from "../lib/comingYear.js";
import { planGoogleEvent } from "../lib/googleEvents.js";
import { DATE_RE, MEMO_MAX, memoNote, TIME_RE } from "../lib/wallTime.js";

const NOT_CONNECTED = "구글 캘린더가 연결되어 있지 않습니다. 설정의 「Alter › 구글 연결」에서 연결한 뒤 다시 요청해 주세요.";

const input = z
  .object({
    title: z.string().trim().min(1, "일정 제목이 필요합니다.").max(100, "일정 제목은 100자까지입니다."),
    date: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다."),
    startTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    endTime: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional(),
    location: z.string().trim().max(60, "장소는 60자까지입니다.").optional(),
    memo: z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지입니다.`).optional(),
  })
  .strict();

const cardSummary = (data, label, accountEmail, whenSay) => {
  const place = data.location ? ` 장소: ${data.location}` : "";
  const account = accountEmail ? `(${accountEmail})` : "";
  // 글자는 전과 같다. 일시는 값(ISO)으로 실어 화면이 그 언어로 그린다. 장소·메모는 사용자 글이라 값 그대로.
  return sayParts(`구글 캘린더${account}에 「${data.title}」 (${label}) 일정을 추가합니다.${place}${memoNote(data.memo)}`, [
    whenSay ? [accountEmail ? "say.summary.googleEventAdd" : "say.summary.googleEventAddPlain", { ...(accountEmail ? { account: accountEmail } : {}), title: data.title, whenSay }] : null,
    data.location && ["say.part.location", { place: data.location }],
    memoNote(data.memo) && ["say.part.memo", { memo: String(data.memo).trim() }],
  ]);
};

const createGoogleCalendarEvent = defineTool({
  name: "create_google_calendar_event", mcp: "off",
  label: "구글 캘린더 일정 추가",
  description: "사용자 본인 구글 캘린더에 일정을 추가합니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "calendar",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    requiredFlags: ["alterGoogleCalendarEnabled"],
    costTier: "low",
  },
  promptHints: [
    "구글 캘린더에 넣어 달라고 할 때만 create_google_calendar_event, 그냥 '일정 추가'는 create_calendar_event(Altsis). 확인 카드만 만드니 넣었다고 말하지 마세요.",
  ],
  include: (deps = {}) => deps.alterGoogleCalendarEnabled === true && chatOnly(deps) && wantsBoardWork(deps, "schedule"),
  async propose(ctx, input) {
    const data = inComingYear(input, ctx);
    const next = planGoogleEvent(data, ctx);
    if (next.error) return next;
    const account = await activeGoogleAccount({ academyId: ctx.academyId, user: ctx.user });
    if (!account) return { error: "NOT_CONNECTED", summary: NOT_CONNECTED };
    const summary = cardSummary(data, next.label, account.accountEmail, next.said);
    if (summary.length > CARD_SUMMARY_LIMIT) {
      return { error: "INVALID_INPUT", summary: "내용이 길어 확인 카드에 다 보이지 않습니다. 메모를 줄여 주세요." };
    }
    // 카드에 적은 계정에만 넣는다(그사이 다른 계정으로 다시 연결했으면 넣지 않는다).
    return { summary, pin: account.googleSub, ...(data !== input ? { input: data } : {}) };
  },
  async commit(ctx, data, { pin } = {}) {
    const next = planGoogleEvent(data, ctx);
    if (next.error) throw new AlterError("INVALID_INPUT", 400, next.summary);
    const insert = ctx.insertGoogleEvent || insertGoogleCalendarEvent;
    await insert({ academyId: ctx.academyId, user: ctx.user, event: next.body, expectedSub: String(pin ?? "") });
    return { summary: `구글 캘린더에 「${data.title}」 (${next.label}) 일정을 추가했습니다.` };
  },
});

export default createGoogleCalendarEvent;
