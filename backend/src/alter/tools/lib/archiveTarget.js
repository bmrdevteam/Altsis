/**
 * 학생 기록 쓰기 도구(save_student_records·remove_student_records)가 같이 쓰는 대상 찾기.
 * 내가 고칠 수 있는 기록 항목과 그 범위의 학생, 그 학생들의 지금 값을 학생 기록 화면과 같은 판정으로 읽는다.
 * 넣기와 지우기가 서로 다른 범위·항목 판정을 하면 "넣을 수는 있는데 못 지운다" 같은 어긋남이 생긴다(#1252).
 */

import { archiveEditorsText } from "../../../services/archiveAuthority.js";
import { diffArchiveData, editableSection } from "../../../services/archiveMerge.js";
import { isKeptFromAi, keptFromAiText } from "../../../utils/archiveKeptFromAi.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { quoteWith } from "../../core/particle.js";
import { archiveEditScope, inScope, matchArchiveItem, writableArchiveFields } from "./archiveWrite.js";

const STUDENT_SCAN = 3000;
const REG_FIELDS = "user userId userName grade group teacher subTeacher";

export const idText = (value) => String(value?._id ?? value ?? "");
/** 학생 기록 화면 주소. students(등록 id)를 주면 화면이 그 학생들을 「학생 선택」에 더해 연다(#1484). */
export const archivePath = (label, students = []) => {
  const ids = students.map(String).filter((id) => /^[a-f0-9]{24}$/i.test(id)).slice(0, 40);
  return `/archive/${encodeURIComponent(String(label))}${ids.length ? `?students=${ids.join(",")}` : ""}`;
};

/** 등록 → 계산용 학생 줄. */
export const toRow = (reg, data) => ({
  _id: reg._id,
  user: reg.user,
  studentId: String(reg.userId ?? "").trim(),
  studentName: reg.userName,
  data,
});

/** 내가 고칠 수 있는 기록 항목과 그 범위의 학생 등록. 시험에서는 ctx.deps.loadArchiveTarget으로 바꾼다. */
export const loadArchiveTarget = async (ctx) => {
  if (ctx.deps?.loadArchiveTarget) return ctx.deps.loadArchiveTarget();
  const { Registration, School } = await import("../../../models/index.js");
  const academyId = ctx.academyId;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = ctx.user?._id;
  const schoolId = ctx.school?._id;
  if (!academyId || !seasonId || !userId || !schoolId) return { error: "이번 학기 이 학교의 학생 기록을 찾지 못했습니다." };
  // 이번 학기 이 학교의 내 등록 하나(학기마다 한 사람은 등록 하나). 교사면 교사 경로, 학생이면 자기 기록 경로.
  const [school, myReg] = await Promise.all([
    School(academyId).findById(schoolId).select("formArchive").lean(),
    Registration(academyId).findOne({ season: seasonId, school: schoolId, user: userId }).select(`role ${REG_FIELDS}`).lean(),
  ]);
  const manager = isSchoolManager(ctx.user, schoolId);
  const who = { manager, teacher: myReg?.role === "teacher", student: myReg?.role === "student" };
  const allItems = (school?.formArchive || []).filter((item) => item?.label);
  const items = allItems
    .map((item) => ({ item, scope: archiveEditScope(item, who) }))
    .filter((one) => one.scope && !isKeptFromAi(one.item) && writableArchiveFields(one.item).length);
  const staff = items.some((one) => one.scope !== "self");
  const regs = !items.length
    ? []
    : staff
      ? await Registration(academyId)
          .find({ season: seasonId, school: schoolId, role: "student" })
          .select(REG_FIELDS)
          .sort({ userName: 1, _id: 1 })
          .limit(STUDENT_SCAN)
          .lean()
      : [myReg];
  return { items, regs, allItems, manager };
};

/** 고칠 수 있는 항목에 없는 이름: 양식에 있는데 내 길이 없으면 NO_PERMISSION_PATH, 양식에도 없으면 NO_SUCH_ITEM. */
const missingItem = (target, said, listed) => {
  const known = matchArchiveItem(target.allItems || [], said).item;
  if (isKeptFromAi(known)) return { code: "KEPT_FROM_AI", text: keptFromAiText(known.label) };
  if (known && !target.items.some((one) => one.item.label === known.label)) {
    const why = writableArchiveFields(known).length ? `학교 기록 양식에서 이 항목을 고칠 수 있는 사람은 ${archiveEditorsText(known)}입니다` : "Alter가 쓰는 칸(글·숫자·선택)이 없는 항목입니다";
    const writable = writableArchiveFields(known).length > 0;
    // 학교 관리자면 권한 여는 카드로 바로 이어 간다(#1149 24라운드: 글로만 안내하고 「그럼 열어 줘」를 기다림).
    const offer = writable && target.manager ? { tool: "manage_record_form", text: `「${known.label}」 항목에서 관리자 권한을 「조회·수정」으로 여는 확인 카드를 바로 낼 수 있습니다(manage_record_form). 열고 나면 같은 저장을 다시 하면 됩니다.`, card: true } : null;
    return { code: writable ? "NO_PERMISSION_PATH" : "FIELD_NOT_WRITABLE", text: `「${known.label}」: ${why}. 권한은 학교 관리자가 학교 설정의 기록 양식에서 정합니다.`, offer };
  }
  return { code: "NO_SUCH_ITEM", text: `「${said}」 이름의 기록 항목이 없습니다. 고칠 수 있는 항목: ${listed || "없음"}.` };
};

/**
 * 말한 항목 이름 → 내가 고칠 수 있는 항목 하나와 그 범위의 학생.
 * @returns {{ item, scope, mine: object[], others: object[], target } | { error: string, code: string }}
 */
export const resolveArchiveItem = (target, said, userId) => {
  if (target.error) return { error: target.error, code: "NOT_FOUND" };
  const listed = target.items.map((one) => one.item.label).slice(0, 8).join(", ");
  if (!target.items.length) {
    // 양식에 항목이 하나도 없으면 권한 문제가 아니다(#1149 재검증: "권한 때문에"로 뭉뚱그림).
    if (!target.allItems?.length) return { error: "이 학교 기록 양식에 항목이 하나도 없습니다. 권한 문제가 아니라, 학교 관리자가 학교 설정의 기록에서 항목과 칸을 먼저 만들어야 합니다.", code: "NO_SUCH_ITEM" };
    const named = missingItem(target, said, listed);
    return named.code === "NO_SUCH_ITEM"
      ? { error: "이번 학기에 내가 고칠 수 있는 학생 기록 항목이 없습니다. 학교 기록 양식의 권한은 학교 관리자가 정합니다.", code: "NO_PERMISSION_PATH" }
      : { error: named.text, code: named.code, ...(named.offer ? { offer: named.offer } : {}) };
  }
  const picked = matchArchiveItem(
    target.items.map((one) => one.item),
    said
  );
  if (picked.ambiguous) return { error: `이름이 맞는 기록 항목이 여럿입니다: ${picked.ambiguous.map((item) => item.label).join(", ")}. 어느 항목인지 사용자에게 물으세요.`, code: "AMBIGUOUS_ITEM" };
  if (!picked.item) {
    const named = missingItem(target, said, listed);
    return { error: named.text, code: named.code, ...(named.offer ? { offer: named.offer } : {}) };
  }
  const { item } = picked;
  const scope = target.items.find((one) => one.item.label === item.label)?.scope;
  const mine = target.regs.filter((reg) => inScope(scope, reg, userId));
  if (!mine.length) return { error: scope === "mine" ? `${quoteWith(item.label, "은/는")} 담임·부담임인 학생만 고칠 수 있는데, 이번 학기 내 반 학생이 없습니다.` : "이번 학기 학생이 없습니다.", code: "STUDENT_OUT_OF_SCOPE" };
  const others = target.regs.filter((reg) => !inScope(scope, reg, userId));
  return { item, scope, mine, others, target };
};

/** 그 학생들의 이 항목 기록 값(여러 줄이면 줄 번호와 함께, 화면이 읽는 것과 같다). 기록은 암호화돼 있어 lean 없이 읽는다. */
export const loadArchiveData = async (ctx, regs, item) => {
  const { label } = item;
  if (ctx.deps?.loadArchiveData) {
    const given = await ctx.deps.loadArchiveData(regs, label);
    return new Map([...given].map(([id, value]) => [id, editableSection(item, value)]));
  }
  const { Archive } = await import("../../../models/index.js");
  const docs = await Archive(ctx.academyId).find({ school: ctx.school?._id, user: { $in: regs.map((reg) => reg.user) } });
  const byUser = new Map(docs.map((doc) => [idText(doc.user), editableSection(item, doc.data?.[label])]));
  return new Map(regs.map((reg) => [idText(reg), byUser.get(idText(reg.user))]));
};

/**
 * 학생 기록 화면처럼 그 학생 기록을 열고(없으면 만든다) 바꾼 칸과 줄만 보내 저장한다.
 * base는 카드와 같은지 확인한 값이다. 그 뒤에 다른 사람이 저장한 글은 서버가 합쳐 남기고, 같은 칸이면 저장하지 않고 알린다.
 */
export const writeArchiveItem = async ({ api, user, registration, item, base, next, forbidden, callController, AlterError }) => {
  const { label } = item;
  const opened = await callController(api.findByRegistration, {
    user,
    query: { registration, label },
    label: "학생 기록 열기",
    forbidden,
  });
  const archive = opened?.archive;
  if (!archive?._id) throw new AlterError("TOOL_ERROR", 500, "학생 기록을 열지 못했습니다.");
  await callController(api.updateByRegistration, {
    user,
    params: { _id: idText(archive) },
    body: { registration, label, changes: diffArchiveData(item, base, next(base)), via: "alter" },
    label: "학생 기록 저장",
    forbidden,
    refusals: {
      ARCHIVE_CONFLICT: { code: "CHANGED_SINCE_CARD", message: "카드를 만든 뒤 다른 사람이 같은 칸을 고쳤습니다. 지금 값을 다시 보고 요청해 주세요." },
    },
  });
};
