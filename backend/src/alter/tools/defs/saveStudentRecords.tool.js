/**
 * 학생 기록(학교 기록 양식) 칸에 값을 넣는다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 2026-12-12 평가·학습 자료 영역 점검: Alter는 학생 기록을 읽기만 했다. 기록 초안은 학생 기록 화면에서만 나왔고,
 * 그 카드도 화면 칸을 채울 뿐 저장하지 않았다. "김하늘 진로 희망에 수의사 넣어 줘" 같은 한 칸 입력은 길이 없었다.
 * 저장은 학생 기록 화면과 같은 controllers/archives(findByRegistration → updateByRegistration)를 같은 사용자로 부른다.
 * 그래서 항목 권한(관리자·전체 학생·내 학생·학생 본인), 다른 사람이 엑셀로 잠근 동안 막히는 규칙이 화면과 같다.
 * 카드를 만들 때의 범위 판정도 화면과 같은 services/archiveAuthority.js로 한다(#1149). 역할을 도구에 박지 않는다.
 * 못 넣는 까닭은 코드로 나눈다: NO_SUCH_ITEM·NO_SUCH_FIELD·FIELD_NOT_WRITABLE·NO_SUCH_STUDENT·STUDENT_OUT_OF_SCOPE·
 * NO_PERMISSION_PATH·LOCKED·VALUE_INVALID. 칸 이름이 틀린 것을 "권한이 없다"고 말하지 않게.
 * 어느 항목·학생·칸·값인지는 lib/archiveWrite.js가 정한다.
 */

import { openTitle, sayJoin } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import {
  archivePinOf,
  archiveSaveCard,
  archiveSaveSummary,
  inScope,
  matchArchiveStudent,
  nextArchiveData,
  planArchiveSave,
  writableArchiveFields,
} from "../lib/archiveWrite.js";
import {
  archivePath,
  idText,
  loadArchiveData as loadData,
  loadArchiveTarget as loadTarget,
  resolveArchiveItem,
  toRow,
  writeArchiveItem,
} from "../lib/archiveTarget.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { VALUE_MAX } from "../lib/evaluationWrite.js";

// 기록 초안 한 번(학생 30명 × 칸 몇 개)이 카드 하나에 들어가게.
const ENTRY_MAX = 150;

const input = z
  .object({
    item: z.string().trim().min(1).max(60).describe("학생 기록 항목 이름(학교 기록 양식, 예: 행동특성, 진로 희망, 상담 기록)"),
    entries: z
      .array(
        z
          .object({
            student: z.string().trim().min(1).max(40).describe("학생 이름 또는 학생 아이디(사용자가 말한 그대로)"),
            field: z.string().trim().min(1).max(60).describe("그 기록의 칸 이름"),
            value: z.string().max(VALUE_MAX).describe("넣을 값. 선택 칸은 선택지 그대로, 글 칸은 고친 전체 글"),
            row: z.number().int().min(1).max(500).optional().describe("여러 줄 기록(상담·관찰처럼 쌓이는 것)의 있는 줄을 고칠 때 그 줄 번호(get_student_records의 줄 번호). 비우면 새 줄. 고치기와 새 줄을 함께 하면 고칠 칸마다 번호"),
          })
          .strict()
      )
      .min(1)
      .max(ENTRY_MAX),
    overwrite: z.boolean().optional().describe("이미 쓴 칸도 바꿀 때만 true(사용자가 고쳐 쓰라고 했을 때)"),
  })
  .strict();

/** 못 넣은 까닭이 한 가지면 그 코드, 여럿이면 처음 것. */
const issueCode = (issues, fallback) => (issues.length ? issues[0].code : fallback);

const plan = async (ctx, data) => {
  const found = resolveArchiveItem(await loadTarget(ctx), data.item, ctx.user?._id);
  if (found.error) return found;
  const { item, scope, mine } = found;
  const bare = mine.map((reg) => toRow(reg, undefined));
  const needed = new Map();
  for (const entry of data.entries) {
    const who = matchArchiveStudent(bare, entry.student);
    if (who.row) needed.set(idText(who.row), mine.find((reg) => idText(reg) === idText(who.row)));
  }
  const values = needed.size ? await loadData(ctx, [...needed.values()], item) : new Map();
  const rows = mine.map((reg) => toRow(reg, values.get(idText(reg))));
  const others = found.others.map((reg) => toRow(reg, undefined));
  const { changes, kept, problems, issues, append } = planArchiveSave({ item, rows, entries: data.entries, overwrite: data.overwrite === true, others, selfOnly: scope === "self" });
  const outsideMine = scope === "mine" ? " 이 항목은 내가 담임·부담임인 학생만 고칠 수 있습니다." : "";
  const problemLine = problems.length
    ? ` 넣지 못하는 것: ${problems.slice(0, 5).join("; ")}${problems.length > 5 ? ` 외 ${problems.length - 5}건` : ""}.${issues.some((one) => one.code === "STUDENT_OUT_OF_SCOPE") ? outsideMine : ""}`
    : "";
  if (!changes.length) {
    const keptLine = kept.length ? `이미 쓴 칸 ${kept.length}개는 덮어쓰라고 하지 않아 그대로 둡니다(사용자가 고쳐 쓰라고 했을 때만 overwrite).` : problems.length ? "" : "지금 값과 같아 바꿀 칸이 없습니다.";
    return { error: `학생 기록 「${item.label}」에 저장할 칸이 없습니다. ${keptLine}${problemLine}`.trim(), code: issueCode(issues, kept.length ? "ALREADY_FILLED" : "NO_CHANGE") };
  }
  return {
    summary: sayJoin([archiveSaveSummary({ item, changes, kept, append }), problemLine]).slice(0, 300), // 넣지 못하는 것(사용자 글이 섞인 까닭)은 원문으로 펼쳐 본다
    input: {
      item: item.label,
      entries: changes.map((one) => ({ student: one.registration, field: one.label, value: one.value, ...(one.row ? { row: one.row } : {}) })),
      overwrite: true,
    },
    pin: archivePinOf(changes),
    card: archiveSaveCard({ changes, append }),
  };
};

/** 여러 줄 기록 저장 결과: 덧붙인 학생과 고친 줄을 따로 적는다(#1484: 고쳤는데 "덧붙였습니다"로 보고). */
const appendedText = (item, changes, labels) => {
  const added = new Set(changes.filter((one) => !one.row).map((one) => one.registration)).size;
  const edits = [...new Set(changes.filter((one) => one.row).map((one) => `${one.studentName || "학생"} ${one.row}번째 줄`))];
  return [
    added ? `학생 기록 「${item.label}」에 ${added}명 한 줄씩 덧붙였습니다(${labels}).` : "",
    edits.length ? `학생 기록 「${item.label}」의 있는 줄 ${edits.length}개를 고쳤습니다(새 줄 아님): ${edits.slice(0, 5).join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
};

/** 학생 기록 화면은 위 「학생 선택」에서 고른 학생만 표에 보인다(#1484: 저장은 됐는데 화면이 「전체 0」). */
export const SCREEN_PICK = "학생 기록 화면은 위 「학생 선택」에서 고른 학생의 기록만 표에 보입니다. 아래 링크는 저장한 학생을 골라 엽니다.";

const controllers = async (ctx) => ctx.deps?.archiveControllers || (await import("../../../controllers/archives.js"));

const saveStudentRecords = defineTool({
  name: "save_student_records", mcp: "off",
  label: "학생 기록 저장",
  activity: "학생 기록에 넣는 중",
  description:
    "이번 학기 이 학교 학생의 학교 기록(행동특성·진로 희망·상담 기록 같은 기록 양식 항목) 칸에 값을 저장합니다. 확인 카드를 누르면 학생 기록 화면과 같은 권한으로 저장됩니다(학생은 양식이 허용한 자기 기록). 못 넣으면 error 코드로 까닭(칸 이름·칸 종류·학생 범위·양식 권한·잠김·값)을 구분해 그대로 말하고, 오류에 있는 칸·항목 이름 목록도 빼지 말고 전하세요. 한 줄 기록은 칸을 바꾸고(이미 쓴 칸은 overwrite일 때만), 여러 줄 기록(상담·봉사 등)은 학생마다 한 줄을 덧붙입니다.",
  input,
  // 역할로 막지 않는다: 학생도 양식이 허용한 자기 기록은 쓴다. 실제 범위는 propose·commit이 화면과 같은 판정으로 정한다(#1149).
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "archives",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
    piiSensitive: true,
  },
  promptHints: ["학생 기록(행동특성·진로·상담 기록) 칸에 값 넣기·기록 초안 저장: save_student_records."],
  // 학생 기록 이야기를 할 때(또는 학생 기록 화면에서)만 싣는다. 쓰기라 사람이 보는 채팅에서만.
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "record"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: result.code || "INVALID_INPUT", summary: result.error, ...(result.offer ? { offer: result.offer } : {}) };
    return { summary: result.summary, input: result.input, pin: result.pin, card: result.card };
  },
  async commit(ctx, data, { pin } = {}) {
    const target = await loadTarget(ctx);
    const found = target.error ? null : target.items.find((one) => one.item.label === data.item);
    if (!found) throw new AlterError("NO_PERMISSION_PATH", 403, "이 학생 기록 항목을 고칠 권한이 없어졌거나 항목을 찾지 못했습니다.");
    const { item, scope } = found;
    // 카드에 담긴 칸도 누를 때 다시 본다: 파일·개인정보 칸이나 양식에서 빠진 칸에는 쓰지 않는다.
    const writable = new Set(writableArchiveFields(item).map((field) => field.label));
    const offField = data.entries.find((one) => !writable.has(String(one.field)));
    if (offField) throw new AlterError("CHANGED_SINCE_CARD", 409, `「${offField.field}」 칸은 Alter가 쓸 수 없거나 기록 양식에서 바뀌었습니다. 다시 요청해 주세요.`);
    const regById = new Map(target.regs.filter((reg) => inScope(scope, reg, ctx.user?._id)).map((reg) => [idText(reg), reg]));
    const regs = [...new Set(data.entries.map((one) => String(one.student)))].map((id) => {
      const reg = regById.get(id);
      if (!reg) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학생 등록이나 권한이 바뀌었습니다. 다시 요청해 주세요.");
      return reg;
    });
    const values = await loadData(ctx, regs, item);
    const append = String(item.dataType || "array") === "array";
    const changes = data.entries.map((one) => {
      const current = values.get(String(one.student));
      const row = append ? Number(one.row) || 0 : 0;
      const line = row && Array.isArray(current) ? current[row - 1] : undefined;
      if (row && !line) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 고칠 기록 줄이 없어졌습니다. 지금 기록을 다시 보고 요청해 주세요.");
      const before = row
        ? String((typeof line === "object" ? line[one.field] : "") ?? "")
        : append
          ? `#${Array.isArray(current) ? current.length : 0}`
          : String((current && typeof current === "object" && !Array.isArray(current) ? current[one.field] : "") ?? "");
      return { registration: String(one.student), studentName: regById.get(String(one.student))?.userName, label: one.field, value: one.value, before, ...(row ? { row } : {}) };
    });
    if (pin && archivePinOf(changes) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 그 학생 기록이 바뀌었습니다. 지금 값을 다시 보고 요청해 주세요.");
    }
    // 학생마다 새 줄 하나, 고치는 줄은 줄마다 따로 저장한다(#1484).
    const grouped = new Map();
    for (const one of changes) {
      const key = `${one.registration}|${one.row || 0}`;
      if (!grouped.has(key)) grouped.set(key, { registration: one.registration, row: one.row || 0, fields: {} });
      grouped.get(key).fields[one.label] = one.value;
    }
    const api = await controllers(ctx);
    const forbidden = "이 학생 기록을 고칠 권한이 없습니다. 기록 양식 권한은 학교 관리자가 정합니다.";
    let saved = 0;
    for (const { registration, row, fields } of grouped.values()) {
      try {
        // 화면처럼 그 학생 기록을 열고(없으면 화면과 같이 만든다) 바꾼 칸만 얹어 저장한다.
        await writeArchiveItem({ api, user: ctx.user, registration, item, base: values.get(registration), next: (current) => nextArchiveData(item, current, fields, row), forbidden, callController, AlterError });
        saved += 1;
      } catch (caught) {
        // 화면이 403이면 양식 권한 길이 없는 것이다(이 학생·이 항목). 칸·값 문제와 섞지 않는다.
        const err = caught?.status === 403 ? new AlterError("NO_PERMISSION_PATH", 403, caught.message) : caught;
        if (!saved) throw err;
        throw new AlterError(err.code || "PARTIAL", err.status || 500, `${grouped.size}건 중 ${saved}건만 저장했습니다. 나머지는 학생 기록 화면에서 확인해 주세요.`);
      }
    }
    const labels = [...new Set(changes.map((one) => one.label))].join("·");
    return {
      summary: `${append ? appendedText(item, changes, labels) : `학생 기록 「${item.label}」 ${labels} 칸에 ${new Set(changes.map((one) => one.registration)).size}명 저장했습니다.`}${scope === "self" ? "" : ` ${SCREEN_PICK}`}`,
      links: [{ kind: "page", title: openTitle(item.label, "openStudentRecord"), path: archivePath(item.label, [...new Set(changes.map((one) => one.registration))]) }],
      refresh: "archives",
      expect: { label: item.label, dataType: item.dataType, append, changes: changes.map(({ registration, label, value, before, row }) => ({ registration, label, value, before, ...(row ? { row } : {}) })) },
    };
  },
  // 저장 뒤 다시 읽기(#879): 그 학생들 기록을 다시 읽어 칸 값(여러 줄이면 늘어난 줄)을 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.changes?.length) return null;
    const target = await loadTarget(ctx);
    if (target.error) return null;
    const ids = new Set(expect.changes.map((one) => one.registration));
    const values = await loadData(ctx, target.regs.filter((reg) => ids.has(idText(reg))), expect);
    const miss = expect.changes.filter((one) => {
      const current = values.get(one.registration);
      if (one.row) return !(Array.isArray(current) && String(current[one.row - 1]?.[one.label] ?? "") === String(one.value));
      if (expect.append) return !(Array.isArray(current) && current.length > Number(String(one.before).slice(1)));
      return !current || typeof current !== "object" || String(current[one.label] ?? "") !== String(one.value);
    });
    const people = new Set(miss.map((one) => one.registration)).size;
    return people ? { ok: false, note: `학생 기록 ${people}명이 저장한 값과 다릅니다.` } : { ok: true };
  },
});

export default saveStudentRecords;
