/**
 * 승인된 응답을 학생 기록의 한 줄로 바꾸는 계산(서버를 부르지 않는다).
 * 줄 번호는 응답의 번호를 그대로 쓴다. 같은 응답을 다시 넣어도 줄이 두 번 생기지 않고, 이미 넣었는지도 이 번호로 안다.
 */
import { ROW_ID } from "pages/archive/archiveChanges";
import { screenInstant } from "i18n/schoolTime";
import { formatDate } from "i18n/format";
import type { TAltForm, TAltFormField } from "types/altForm";
import type { TAltSheetRow } from "types/altSheet";
import type { TRegistration } from "types/registrations";
import type {
  TSchoolFormArchiveField,
  TSchoolFormArchiveItem,
} from "types/schools";
import { answerText } from "utils/activityOutput/fill";
import { normalizeApprovalValue } from "utils/approvalLine";
import { isDayKey } from "../formDates";

/** 문항이 아니라 학생 등록에서 오는 값 */
export const GRADE = "auto:grade";
/** 기록의 칸 이름 → 문항 id 또는 GRADE. 빈 글은 일부러 비운 칸 */
export type TColumns = Record<string, string>;
export type TCells = Record<string, string>;

const NOT_ANSWERS = new Set([
  "approval",
  "circulation",
  "content",
  "file",
  "signature",
  "drawing",
  "aiChat",
]);
export const sourceFields = (form: Pick<TAltForm, "fields">): TAltFormField[] =>
  form.fields.filter((field) => !NOT_ANSWERS.has(field.type));

/** 파일 칸은 기록의 파일함에 따로 올려야 해서 넣지 않는다 */
export const fillable = (field: TSchoolFormArchiveField) =>
  field.type !== "file" && field.type !== "file-image";

/** 낸 응답 가운데 기록에 넣을 수 있는 것: 결재가 있으면 모두 승인된 것만 */
export const isSettled = (form: Pick<TAltForm, "fields">, row: TAltSheetRow) =>
  !row.isDraft &&
  form.fields
    .filter((field) => field.type === "approval")
    .every(
      (field) =>
        normalizeApprovalValue(row.data?.[field._id], field)?.overallStatus ===
        "approved",
    );

const nameKey = (name: string) =>
  name.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/** 이름이 같은 것끼리 잇는다. 먼저 고른 짝(saved)이 있으면 그것을 따르되, 없어진 문항은 버린다 */
export const matchColumns = (
  item: TSchoolFormArchiveItem,
  form: Pick<TAltForm, "fields">,
  gradeName: string,
  saved?: TColumns,
): TColumns => {
  const fields = sourceFields(form);
  const byName = new Map<string, string>([[nameKey(gradeName), GRADE]]);
  for (const field of fields)
    if (nameKey(field.label) && !byName.has(nameKey(field.label)))
      byName.set(nameKey(field.label), field._id);
  const known = new Set(["", GRADE, ...fields.map((field) => field._id)]);
  return Object.fromEntries(
    item.fields.filter(fillable).map(({ label }) => {
      const kept = saved?.[label];
      return [
        label,
        kept !== undefined && known.has(kept)
          ? kept
          : (byName.get(nameKey(label)) ?? ""),
      ];
    }),
  );
};

const matched = (columns: TColumns) =>
  Object.values(columns).filter((source) => source && source !== GRADE).length;

/** 이름이 가장 많이 맞는 항목 */
export const bestItem = (
  items: TSchoolFormArchiveItem[],
  form: Pick<TAltForm, "fields">,
  gradeName: string,
) =>
  items.reduce<TSchoolFormArchiveItem | undefined>(
    (best, item) =>
      !best ||
      matched(matchColumns(item, form, gradeName)) >
        matched(matchColumns(best, form, gradeName))
        ? item
        : best,
    undefined,
  );

/** 첫 수. 쉼표와 단위(「3시간」)는 걷는다 */
const numberText = (text: string) =>
  text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/)?.[0] ?? "";

const sourceText = (
  source: string,
  form: Pick<TAltForm, "fields">,
  row: TAltSheetRow,
  student?: TRegistration,
): string => {
  if (source === GRADE) return student?.grade ?? "";
  const field = form.fields.find((one) => one._id === source);
  const value = field && row.data?.[source];
  if (!field) return "";
  if (field.type === "date" && isDayKey(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return formatDate(screenInstant({ year, month, day }));
  }
  return answerText(field, value).trim();
};

/** 그 칸이 받는 값으로. 고르는 칸에 없는 값이면 비워, 넣는 사람이 고르게 한다 */
export const cellFor = (
  field: TSchoolFormArchiveField,
  text: string,
): string => {
  if (field.type === "input-number") return numberText(text);
  if (field.type !== "select") return text;
  const options = (field.options ?? []).map(String);
  return (
    options.find((option) => option === text) ??
    (numberText(text) &&
      options.find((option) => numberText(option) === numberText(text))) ??
    ""
  );
};

export const cellsOf = (
  item: TSchoolFormArchiveItem,
  columns: TColumns,
  form: Pick<TAltForm, "fields">,
  row: TAltSheetRow,
  student?: TRegistration,
): TCells =>
  Object.fromEntries(
    item.fields
      .filter(fillable)
      .map((field) => [
        field.label,
        cellFor(
          field,
          sourceText(columns[field.label] ?? "", form, row, student),
        ),
      ]),
  );

/** 누구의 기록인가: 낸 사람이 학생이면 그 학생, 아니면 「사람 고르기」로 고른 학생 한 명 */
export const studentOf = (
  form: Pick<TAltForm, "fields">,
  row: TAltSheetRow,
  students: TRegistration[],
): TRegistration | undefined => {
  const byUser = (id: unknown) =>
    id ? students.find((one) => one.user === String(id)) : undefined;
  const own = byUser(row._respondent);
  if (own) return own;
  const picked = form.fields
    .filter((field) => field.type === "userSelect")
    .flatMap((field) => [row.data?.[field._id]].flat())
    .map(
      (person: any) =>
        byUser(person?.user) ??
        (person?.userId
          ? students.find((one) => one.userId === person.userId)
          : undefined),
    );
  const found = Array.from(new Set(picked.filter(Boolean)));
  return found.length === 1 ? found[0] : undefined;
};

export const hasRow = (rows: unknown, rowId: string) =>
  Array.isArray(rows) && rows.some((row) => row?.[ROW_ID] === rowId);

/** 서버에 보낼 새 줄. 숫자 칸은 수로, 빈칸은 보내지 않는다 */
export const addedRow = (
  item: TSchoolFormArchiveItem,
  rowId: string,
  cells: TCells,
) => ({
  rowId,
  values: Object.fromEntries(
    item.fields
      .filter(
        (field) => fillable(field) && (cells[field.label] ?? "").trim() !== "",
      )
      .map((field) => [
        field.label,
        field.type === "input-number"
          ? Number(cells[field.label])
          : cells[field.label].trim(),
      ]),
  ),
});
