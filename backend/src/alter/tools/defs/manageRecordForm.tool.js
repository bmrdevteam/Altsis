/**
 * 학교 기록 양식 관리(#1159 P0-1): 학교 상세 「기록」 탭에서 하던 일을 대화로 한다.
 * 항목 보기, 항목 추가, 항목 이름 바꾸기, 권한(관리자·교사·학생) 정하기, 칸 추가·바꾸기·빼기, 휴지통으로 보내기, 복원.
 *
 * 저장은 화면과 같은 컨트롤러(controllers/schools.js updateFormArchive·restoreFormArchive)를 같은 사용자로 부른다.
 * updateFormArchive는 항목 목록 전체를 통째로 바꾸므로(빠진 항목은 휴지통으로), 카드에 지금 목록의 지문(pin)을 남기고
 * 저장 직전에 다시 읽어 지문이 다르면 멈춘다(남이 그 사이 고친 것을 덮지 않게).
 * 라우트 미들웨어(isAdManager·requireSchoolManagerParam)는 policy/recordFormAccess.js로 카드 전과 저장 전에 다시 본다.
 *
 * 학생 기록은 Archive.data[항목 이름][칸 이름]에 이름으로 붙어 있다. 그래서
 *  - 기록이 있는 항목·칸의 이름 바꾸기는 하지 않는다(기존 기록이 옛 이름에 남아 보이지 않게 된다).
 *  - 칸 빼기·휴지통 보내기는 기록을 지우지 않지만 보이지 않게 되므로, 카드에 그 기록 수를 적는다.
 *  - 완전 삭제(purge)는 학생 기록까지 지운다. 카드에 지워질 기록 수를 적고 누른 뒤에만 지운다(#1159, 사용자 결정 「둘 다 카드로」).
 */

import { openTitle, sayDone, sayDoneFrom } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { canManageRecordForm, canManageRecordForms } from "../../policy/recordFormAccess.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import {
  ACTIONS,
  FIELDS_MAX,
  FIELD_TYPES,
  MANAGER,
  NAME_MAX,
  NOT_MANAGER,
  OPTIONS_MAX,
  PURGE_HINT,
  STUDENT,
  TEACHER,
  cleanList,
  loadSchool,
  pastTense,
  plan,
  recordTabPath,
  schoolOf,
  schoolsApi,
} from "../lib/recordFormPlan.js";
import { readPreread } from "../lib/readPreread.js";

const label = z
  .string()
  .trim()
  .min(1)
  .max(NAME_MAX)
  .regex(/^[^.$]+$/, "이름에 마침표(.)나 $는 쓸 수 없습니다");

// 목록에 없는 칸 종류(「날짜」 같은 것)는 거절하지 않고 기본(글)로 둔다. 카드가 칸마다 종류를 적어 사용자가 본다.
// admin-tools r1(2026-12-17): 종류 값 하나로 거절 → 다시 부르기에 모델 호출이 한 번 더 들었다(rf-add 9.92 Alt).
const fieldType = z.preprocess((value) => (FIELD_TYPES.includes(value) ? value : undefined), z.enum(FIELD_TYPES).optional());

const fieldInput = z
  .object({
    label: label.describe("칸 이름"),
    type: fieldType.describe("칸 종류: input 글(기본), input-number 숫자, select 선택(options 필요), file 파일, file-image 사진. 누적 항목은 글·숫자·선택·파일·사진, 단일 항목은 글·파일·사진"),
    options: z.array(z.string().trim().min(1).max(NAME_MAX)).max(OPTIONS_MAX).optional().describe("select 칸의 선택지"),
    total: z.boolean().optional().describe("누적 항목에서 합산 표시"),
    runningTotal: z.boolean().optional().describe("누적 항목에서 누계합산 표시"),
  })
  .strict();

const input = z
  .object({
    action: z
      .enum(ACTIONS)
      .describe(
        "list 항목·칸·권한·휴지통 보기, add_item 새 항목, rename_item 항목 이름 바꾸기, set_access 권한 정하기, add_fields 칸 더하기, change_field 칸 하나 바꾸기, remove_fields 칸 빼기, archive 항목을 휴지통으로, restore 휴지통에서 복원, purge 완전 삭제(학생 기록까지 지움, 되돌릴 수 없음)"
      ),
    item: label.optional().describe("기록 항목 이름. add_item에서는 새 항목 이름. list에서는 이름 조건(이름에 이 말이 든 항목만, 맞는 수·전체 수를 셈)이고 전체를 볼 때는 비워 둠"),
    name: label.optional().describe("rename_item의 새 항목 이름"),
    dataType: z.enum(["array", "object"]).optional().describe("add_item에서만: array 누적(여러 줄, 기본), object 단일(한 줄)"),
    fields: z.array(fieldInput).min(1).max(FIELDS_MAX).optional().describe("add_item·add_fields로 더할 칸"),
    field: label.optional().describe("change_field에서 바꿀 칸 이름(지금 이름)"),
    change: z
      .object({
        name: label.optional().describe("칸의 새 이름"),
        type: z.enum(FIELD_TYPES).optional(),
        options: z.array(z.string().trim().min(1).max(NAME_MAX)).max(OPTIONS_MAX).optional().describe("select 선택지 전체(바꾸면 이 목록으로 바뀜)"),
        total: z.boolean().optional(),
        runningTotal: z.boolean().optional(),
      })
      .strict()
      .optional()
      .describe("change_field에서 바꿀 것"),
    fieldNames: z.array(label).min(1).max(FIELDS_MAX).optional().describe("remove_fields로 뺄 칸 이름"),
    teacherAccess: z.enum(TEACHER).optional().describe("교사 권한: undefined 없음, viewAndEditStudents 모든 학생 조회·수정, viewAndEditMyStudents 담당(담임·부담임) 학생 조회·수정, viewStudents 모든 학생 조회만, viewMyStudents 담당 학생 조회만"),
    studentAccess: z.enum(STUDENT).optional().describe("학생 권한: undefined 없음, view 자기 기록 조회, viewAndEdit 자기 기록 조회·수정"),
    managerAccess: z.enum(MANAGER).optional().describe("학교 관리자 권한: undefined 없음, viewAndEdit 조회·수정"),
  })
  .strict();

export default defineTool({
  name: "manage_record_form", mcp: "off",
  label: "기록 양식 관리",
  activity: "기록 양식 카드 만드는 중",
  description:
    "학교 기록 양식(학교 상세 「기록」 탭) 관리, 이 학교의 학교 관리자만: 항목·칸·권한 보기(list, 항목 이름 조건은 item), 항목 추가, 항목 이름 바꾸기(기록이 없을 때만), 관리자·교사·학생 권한 정하기, 칸 더하기·바꾸기·빼기, 휴지통으로 보내기, 복원, 완전 삭제(학생 기록까지 지움, 카드에 지워질 기록 수). 학생 기록 값 입력은 save_student_records. 바꾸는 일은",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  // 저장 뒤 열린 학교 상세 「기록」 탭이 목록을 다시 읽는다(pages/admin/schools/Pid.tsx).
  refresh: "recordForm",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager"],
    costTier: "low",
  },
  promptHints: [
    "학교 기록 양식(학생 기록 항목·칸·권한 정의) 보기·만들기·고치기·휴지통·복원·완전 삭제: manage_record_form(이 학교 학교 관리자만). 어떤 기록 항목·칸·권한이 있는지 물으면 턴 앞에 미리 읽은 목록으로 답하고(미리 읽은 것이 없거나 이름 조건이 있으면 list, 조건은 item), 학사 검색 결과의 열 이름을 칸 이름으로 말하지 않는다. 학생 기록 값 넣기는 save_student_records. " + PURGE_HINT,
  ],
  // 학생 기록 갈래(skills.js record, 「기록 양식」 포함)가 열린 이 학교 학교 관리자의 채팅 턴에만 싣는다. 학교 명단 읽기와 기준이 같아(isSchoolManager)
  // depsForMode의 schoolUserReader를 쓴다. 예전엔 관리자 채팅 턴마다 실어 관계없는 턴도 이 스키마를 냈다(admin-tools r7). 갈래를 놓치면 open_work가 연다.
  include: (deps = {}) => deps.schoolUserReader === true && chatOnly(deps) && wantsBoardWork(deps, "record"),
  // admin-tools r2(2026-12-17): 「'[측정] 없는 항목' 완전히 지워 줘」가 open_work → list → 답(3.84 Alt), 「'…' 항목 새로 만들어 줘」가
  // list → add_item(5.66 Alt)이었다. 목록을 미리 읽어 첫 호출에 바로 답하거나 카드를 만든다. 학생 기록 갈래 턴에만 실리므로
  // 따옴표 이름이 없어도 읽는다(r7: 「어떤 항목이 있는지 보여 줘」가 list 한 단계 3.73 Alt).
  preread: readPreread({ plan, read: { action: "list" }, heading: "학교 기록 양식 항목", create: "add_item action" }),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: result.code || "INVALID_INPUT", summary: result.error };
    if (result.read || result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, input: data, pin: result.pin, ...(result.card ? { card: result.card } : {}) };
  },
  async commit(ctx, data, { pin } = {}) {
    const schoolId = schoolOf(ctx);
    if (!schoolId || !canManageRecordForms(ctx.user) || !canManageRecordForm(ctx.user, schoolId)) throw new AlterError("FORBIDDEN", 403, NOT_MANAGER);
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError(result.code === "FORBIDDEN" ? "FORBIDDEN" : "INVALID_INPUT", result.code === "FORBIDDEN" ? 403 : 400, result.error);
    if (result.read || result.same) return { summary: result.summary };
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 기록 양식이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await schoolsApi(ctx);
    const linkTo = (item) => [{ kind: "page", title: item ? openTitle(item, "openRecordItem") : "학교 관리 「기록」 탭", path: recordTabPath(schoolId, item) }];
    const links = linkTo();
    if (result.purge) {
      // 목록에 있던 항목은 화면처럼 먼저 휴지통으로 옮긴다(updateFormArchive가 빠진 항목을 휴지통에 넣음). 그다음 휴지통에서 지운다.
      if (result.next) {
        await callController(api.updateFormArchive, { user: ctx.user, label: "기록 양식 저장", forbidden: NOT_MANAGER, params: { _id: schoolId }, body: { formArchive: result.next } });
      }
      await callController(api.removeFormArchive, {
        user: ctx.user,
        label: "기록 항목 완전 삭제",
        forbidden: NOT_MANAGER,
        params: { _id: schoolId, label: encodeURIComponent(result.purge) },
      });
      return {
        summary: sayDone(`기록 항목 ${quoteWith(result.purge, "을/를")} 완전히 지웠습니다(학생 ${result.records}명의 기록 포함).`, "say.done.recordItemPurged", { item: result.purge, n: Number(result.records) || 0 }),
        links,
        refresh: "recordForm",
        expect: { schoolId, purged: result.purge },
      };
    }
    if (result.restore) {
      await callController(api.restoreFormArchive, {
        user: ctx.user,
        label: "기록 항목 복원",
        forbidden: NOT_MANAGER,
        // 컨트롤러가 decodeURIComponent로 한 번 더 푼다(화면도 인코딩해 보낸다).
        params: { _id: schoolId, label: encodeURIComponent(result.restore) },
      });
      return {
        summary: sayDone(`기록 항목 ${quoteWith(result.restore, "을/를")} 휴지통에서 복원했습니다.`, "say.done.recordItemRestored", { item: result.restore }),
        links: linkTo(result.restore),
        refresh: "recordForm",
        expect: { schoolId, restored: result.restore },
      };
    }
    await callController(api.updateFormArchive, {
      user: ctx.user,
      label: "기록 양식 저장",
      forbidden: NOT_MANAGER,
      params: { _id: schoolId },
      body: { formArchive: result.next },
    });
    return {
      summary: sayDoneFrom(pastTense(result.summary), result.summary),
      links: linkTo(result.expectLabel),
      refresh: "recordForm",
      expect: { schoolId, items: cleanList(result.next) },
    };
  },
  // 저장 뒤 다시 읽기(#879): 학교 기록 양식을 다시 읽어 저장한 목록·복원한 항목이 그대로인지 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.schoolId) return null;
    const school = await loadSchool(ctx, expect.schoolId);
    if (!school) return { ok: false, note: "학교를 다시 찾지 못했습니다." };
    if (expect.purged) {
      const left = [...(school.formArchive || []), ...(school.deletedFormArchive || [])].some((row) => row?.label === expect.purged);
      return left ? { ok: false, note: "지운 항목이 목록이나 휴지통에 남아 있습니다." } : { ok: true };
    }
    if (expect.restored) {
      const back = (school.formArchive || []).some((row) => row?.label === expect.restored);
      const stillTrash = (school.deletedFormArchive || []).some((row) => row?.label === expect.restored);
      return back && !stillTrash ? { ok: true } : { ok: false, note: "복원한 항목이 목록에 없거나 휴지통에 남아 있습니다." };
    }
    if (!expect.items) return null;
    return JSON.stringify(cleanList(school.formArchive)) === JSON.stringify(expect.items)
      ? { ok: true }
      : { ok: false, note: "기록 양식이 저장한 내용과 다릅니다." };
  },
});
