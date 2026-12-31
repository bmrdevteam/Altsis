/**
 * 학생 기록 초안(archive-draft)을 학생 기록 화면 밖에서도 만들 수 있게, 화면이 넘기던 문맥을 서버가 만든다.
 *
 * 예전에는 학생 기록 화면에서 기록 항목을 열고 학생을 고른 채로만 초안을 만들 수 있었다. 항목·칸·학생별 지금 값을
 * 화면이 넘겼기 때문이다. "우리 반 행동특성 초안 써 줘"를 다른 화면에서 말하면 그 화면으로 가라는 말만 돌아왔다.
 * 수업 평가 초안(evaluationDraftTarget)과 같이, 요청 문장과 내 권한으로 항목과 학생을 고르고 화면과 같은 꼴로 문맥을 채운다.
 *  - 항목: 내가 고칠 수 있는 한 줄 기록(object) 중 글 칸이 있는 것. 문장이 가리키는 것, 하나뿐이면 그것.
 *  - 학생: 문장에 이름이 나온 학생, 없으면 내가 담임·부담임인 학생. 둘 다 없으면 묻는다.
 * 결과는 초안이고, 저장은 초안 뒤의 확인 카드(save_student_records)를 교사가 눌러야 한다.
 */

import { Archive, Registration, School } from "../../../models/index.js";
import { isKeptFromAi, keptFromAiText } from "../../../utils/archiveKeptFromAi.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { quoteWith } from "../../core/particle.js";
import { archiveEditScope, inScope, isArrayItem, matchArchiveItem, writableArchiveFields } from "./archiveWrite.js";
import { placeStop } from "./draftPlace.js";
import { pickTargetLabels, wantsRewrite } from "./evaluationDraftTarget.js";

const STUDENT_SCAN = 3000;
const ROW_MAX = 60;
const REG_FIELDS = "user userId userName grade group teacher subTeacher";

const ASK_NOTES = "학생 이름과 관찰한 일을 적어 주시면 여기에서 바로 글을 써 드리겠습니다.";

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const idText = (value) => String(value?._id ?? value ?? "");

/** 초안을 쓸 수 있는 항목: 한 줄 기록이고 글 칸이 있는 것(실행기는 글 칸만 쓴다). */
export const draftableItems = (items = []) =>
  items.filter((item) => !isArrayItem(item) && writableArchiveFields(item).some((field) => (field.type || "input") === "input"));

/** 문장에 이름이 나온 학생. 두 글자 이상 이름만 본다. */
export const namedStudents = (regs = [], text = "") => {
  const said = squash(text);
  return regs.filter((reg) => {
    const name = squash(reg.userName);
    return name.length >= 2 && said.includes(name);
  });
};

/**
 * 순수 계산: 항목과 학생을 고른다. DB에서 읽은 값을 받아 시험한다.
 * @returns {{ item?: object, students?: object[], stop?: string, names?: string[], tell?: string }} names·tell: 고를 항목 이름들, 그대로 답이 되는 글(draftPlace.js)
 */
export const pickArchiveDraftTarget = ({ items = [], regs = [], userId, text = "", preferLabel = "" }) => {
  const usable = draftableItems(items.map((one) => one.item)).map((item) => items.find((one) => one.item === item));
  if (!usable.length) {
    return { stop: "이번 학기에 내가 글로 쓸 수 있는 한 줄 학생 기록 항목이 없어 기록 초안을 만들 수 없습니다. 학교 기록 양식의 권한은 학교 관리자가 정합니다.", tell: `학교 기록 양식에 선생님이 글로 쓸 수 있는 칸이 없어 기록에 바로 넣을 수는 없습니다(칸은 학교 관리자가 만듭니다). ${ASK_NOTES}` };
  }
  const labels = usable.map((one) => one.item.label);
  // 학생 기록 화면에서 항목을 열어 두었으면 그 항목이 먼저다.
  const named = labels.includes(preferLabel) ? [preferLabel] : pickTargetLabels(labels, text);
  const picked = named.length === 1
    ? { item: usable.find((one) => one.item.label === named[0]).item }
    : named.length > 1
      ? { ambiguous: usable.filter((one) => named.includes(one.item.label)).map((one) => one.item) }
      : matchArchiveItem(usable.map((one) => one.item), "");
  if (!picked.item) {
    const names = (picked.ambiguous || usable.map((one) => one.item)).map((item) => item.label);
    return { stop: `어느 학생 기록 항목의 초안인지 정하지 못했습니다. 쓸 수 있는 항목: ${names.slice(0, 8).join(", ")}. 어느 항목인지 물어보세요.`, names };
  }
  const scope = usable.find((one) => one.item.label === picked.item.label).scope;
  const mine = regs.filter((reg) => inScope(scope, reg, userId));
  const said = namedStudents(mine, text);
  // 이름을 말했는데 그 학생이 내 범위 밖이면 내 반으로 바꿔 쓰지 않고 멈춘다.
  if (!said.length && namedStudents(regs, text).length) {
    return { stop: `말한 학생은 ${quoteWith(picked.item.label, "을/를")} 내가 고칠 수 있는 학생이 아닙니다(담임·부담임인 학생만). 다른 학생인지 물어보세요.` };
  }
  const students = said.length ? said : regs.filter((reg) => inScope("mine", reg, userId));
  if (!students.length) {
    return { stop: `어느 학생의 ${quoteWith(picked.item.label, "을/를")} 쓸지 정하지 못했습니다. 내가 담임·부담임인 학생이 없으니 학생 이름을 물어보세요.`, tell: `담임이나 부담임으로 맡은 학생이 없어 누구의 ${quoteWith(picked.item.label, "을/를")} 쓸지 정하지 못했습니다. ${ASK_NOTES}` };
  }
  return { item: picked.item, students: students.slice(0, ROW_MAX) };
};

/**
 * 실행기가 읽는 행: 학생은 사용자 _id(화면과 같다), 값은 이 항목의 지금 칸 값.
 * 주소·연락처 같은 개인정보 칸은 초안 모델에 넘기지 않는다(화면은 넘기지만 서버가 만드는 문맥은 덜 넘긴다).
 */
export const archiveDraftRows = (item, students = [], dataByUser = new Map()) => {
  const reference = writableArchiveFields(item);
  return students.map((reg) => {
    const data = dataByUser.get(idText(reg.user));
    const current = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    const values = {};
    for (const field of reference) values[field.label] = current[field.label] ?? "";
    return {
      studentId: idText(reg.user),
      studentName: reg.userName || "",
      studentGrade: reg.grade || "",
      registrationId: idText(reg),
      values,
    };
  });
};

/**
 * 화면이 넘기던 기록 문맥을 서버에서 만든다.
 * @returns {Promise<{ pageContext?: object, summary?: string }>}
 */
export const loadArchiveDraftContext = async ({ academyId, schoolId, seasonId, user, text = "", preferLabel = "" }) => {
  if (!academyId || !schoolId || !seasonId || !user?._id) return { summary: "이번 학기 이 학교의 학생 기록을 찾지 못했습니다." };
  const [school, teacherReg] = await Promise.all([
    School(academyId).findById(schoolId).select("formArchive").lean(),
    Registration(academyId).findOne({ season: seasonId, school: schoolId, user: user._id, role: "teacher" }).select("_id").lean(),
  ]);
  const said = squash(`${text} ${preferLabel}`);
  const kept = (school?.formArchive || []).find((item) => isKeptFromAi(item) && said.includes(squash(item.label)));
  if (kept) return { summary: keptFromAiText(kept.label) };
  const manager = isSchoolManager(user, schoolId);
  const items = (school?.formArchive || [])
    .filter((item) => !isKeptFromAi(item))
    .map((item) => ({ item, scope: archiveEditScope(item, { manager, teacher: Boolean(teacherReg) }) }))
    .filter((one) => one.scope);
  const regs = items.length
    ? await Registration(academyId)
        .find({ season: seasonId, school: schoolId, role: "student" })
        .select(REG_FIELDS)
        .sort({ userName: 1, _id: 1 })
        .limit(STUDENT_SCAN)
        .lean()
    : [];
  const picked = pickArchiveDraftTarget({ items, regs, userId: user._id, text, preferLabel });
  if (picked.stop) return { summary: picked.stop, names: picked.names, tell: picked.tell };
  const { item, students } = picked;
  // 기록은 암호화 필드라 lean 없이 읽는다.
  const docs = await Archive(academyId).find({ school: schoolId, user: { $in: students.map((reg) => reg.user) } });
  const dataByUser = new Map(docs.map((doc) => [idText(doc.user), doc.data?.[item.label]]));
  const inputLabels = writableArchiveFields(item).filter((field) => (field.type || "input") === "input").map((field) => field.label);
  return {
    pageContext: {
      pageType: "archive",
      archiveLabel: item.label,
      label: item.label,
      formArchive: item.fields || [],
      rows: archiveDraftRows(item, students, dataByUser),
      // 고른 칸이 없으면 실행기는 글 칸 전부를 쓴다. 개인정보 글 칸(집 주소 등)이 끼지 않게 쓸 칸을 정해 넘긴다.
      targetLabels: pickTargetLabels(inputLabels, text).length ? pickTargetLabels(inputLabels, text) : inputLabels,
      contextLabels: writableArchiveFields(item).map((field) => field.label),
      fillEmptyOnly: !wantsRewrite(text),
      fromServer: true,
    },
  };
};

/**
 * dispatch 문맥 단계(registerDispatchContext)로 쓰는 함수. 학생 기록 화면에서 항목을 열었으면 화면 문맥을 그대로 쓰고,
 * 아니면 요청 문장과 내 권한으로 기록 문맥을 만든다.
 */
export const resolveArchiveDraftContext = async ({ ctx = {}, request = "" } = {}, load = loadArchiveDraftContext) => {
  const page = ctx.pageContext || {};
  if (page.pageType === "archive" && (page.archiveLabel || page.label) && Array.isArray(page.rows)) return null;
  const said = String(ctx.userMessage ?? ctx.message ?? "").trim();
  const asked = String(request || "").trim();
  const text = asked && !said.includes(asked) ? `${said} ${asked}` : said || asked;
  const loaded = await load({
    academyId: ctx.academyId,
    schoolId: ctx.school?._id,
    seasonId: String(ctx.seasonId || ctx.season?._id || ""),
    user: ctx.user,
    text,
    preferLabel: String(page.archiveLabel || page.label || ""),
  });
  if (!loaded?.pageContext) return placeStop(loaded, { ctx, text, question: "read.ask.placeArchive", otherwise: "어느 학생 기록의 초안인지 찾지 못했습니다. 어느 항목인지 물어보세요." });
  const { archiveLabel, rows } = loaded.pageContext;
  return {
    ctx: { ...ctx, pageContext: { ...page, ...loaded.pageContext } },
    note: ` 학생 기록은 ${quoteWith(archiveLabel, "으로/로")}, 학생은 ${rows.length}명으로 골랐습니다.`,
  };
};
