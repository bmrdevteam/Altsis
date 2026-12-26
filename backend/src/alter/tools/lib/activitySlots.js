/**
 * 활동의 예약 자리(화면의 중복 검사 「사전 등록」). 때마다 정해 둔 수만큼 빈 자리를 만들고, 응답자는 남은 자리만 고른다.
 * 자리가 차면 서버가 더 받지 않는다(services/preRegSlots.js). 화면은 양식을 저장한 뒤 「조합 생성기」로 자리를 따로 만든다:
 * 채팅에서는 저장할 때 같은 API(altSheetRows.createBulk)로 함께 만든다. 자리가 없으면 아무도 신청하지 못한다.
 * 2026-12-26 #2869: 정원 20명 「사전 등록」 신청을 만들어 달라는 말에 정원 칸이 없다며 일반 신청서를 만들었다.
 */
import { z } from "zod";
import { say } from "../../core/say.js";
import { callController } from "./controllerCall.js";

const MAX_TIMES = 30; // 양식 보기 수 한도(services/aiSkills.js normalizeActivityDraft)
const MAX_ROWS = 600;

export const slotsSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    times: z.array(z.string().trim().min(1).max(60)).min(1).max(MAX_TIMES).describe("예: 1월 21일(목) 14:00~14:20. 정원만 있으면 「참가」"),
    seats: z.number().int().min(1).max(MAX_ROWS).describe("때마다 정원"),
  })
  .strict()
  .optional()
  .describe("예약·사전 등록·선착순·정원 신청의 자리. 차면 닫힘");

const squash = (text) => String(text || "").replace(/\s+/g, "");
const rowCount = (slots) => slots.times.length * slots.seats;

/** 자리 명세의 오류. 없으면 "". */
export const slotsIssue = (slots) => {
  if (!slots) return "";
  if (new Set(slots.times.map(squash)).size !== slots.times.length) return "slots.times에 같은 때가 두 번 있습니다. 때마다 하나씩만 적고 수는 seats로 정하세요.";
  if (rowCount(slots) > MAX_ROWS) return `자리가 모두 ${rowCount(slots)}개입니다. 한 활동에 ${MAX_ROWS}개까지 만들 수 있으니 때나 수를 줄여 다시 부르세요.`;
  return "";
};

/** 자리 칸을 첫 문항으로 넣은 명세. 모델이 같은 칸을 문항으로도 적었으면 하나만 둔다. */
export const withSlotQuestion = (spec) => {
  if (!spec.slots) return spec;
  const { label, times } = spec.slots;
  const same = (q) => squash(q.label) === squash(label) || (Array.isArray(q.options) && q.options.length > 0 && q.options.every((one) => times.some((time) => squash(time) === squash(one))));
  return { ...spec, questions: [{ label, type: "select", required: true, options: times }, ...spec.questions.filter((q) => !same(q))] };
};

/** 저장 본문의 첫 문항을 「사전 등록」 칸으로 만든다. */
export const markSlotField = (fields, slots) =>
  slots ? fields.map((field, index) => (index === 0 ? { ...field, required: true, duplicateCheck: { enabled: true, mode: "preRegistration", allowedCount: slots.seats } } : field)) : fields;

/** 자리 칸을 도구가 넣은 것을 모르고 「요청은 2개인데 카드는 3개」라고 의심하는 답이 나왔다(2026-12-26 teacher 11차 tc-card-booking). */
export const slotQuestionNote = (slots) =>
  slots ? `카드의 첫 문항 「${slots.label}」은 신청하는 사람이 때를 고르는 예약 칸이고 사용자가 부탁한 것입니다. 때마다 ${slots.seats}자리가 차면 닫힙니다. 문항 수가 다르다고 말하거나 확인을 부탁하지 마세요.` : "";

/** 카드에 적는 자리 수. */
export const slotsText = (slots) => say("say.value.bookingSlots", { times: slots.times.length, seats: slots.seats, n: rowCount(slots) });

/**
 * 저장한 활동에 빈 자리를 만든다. 못 만들면 던지지 않고 false: 활동은 이미 생겼으므로 그 사실과 할 일을 답에 적는다.
 * @returns {Promise<boolean>}
 */
export const openSlots = async (ctx, form, slots) => {
  const field = (form?.fields || []).find((one) => one.duplicateCheck?.enabled);
  if (!field) return false;
  const rows = slots.times.flatMap((time) => Array.from({ length: slots.seats }, () => ({ data: { [String(field._id)]: time } })));
  try {
    const createBulk = ctx.deps?.createSheetRows || (await import("../../../controllers/altSheetRows.js")).createBulk;
    const made = await callController(createBulk, { user: ctx.user, body: { form: String(form._id), rows }, label: "예약 자리 만들기" });
    return Number(made?.created) === rows.length;
  } catch {
    return false;
  }
};
