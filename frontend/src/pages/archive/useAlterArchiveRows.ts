import _ from "lodash";
import useRegisterAlterArchive from "hooks/useRegisterAlterArchive";
import { TSchoolFormArchiveField } from "types/schools";
import { ROW_ID, newRowId } from "./archiveChanges";
import { ArchiveKind, ArchiveRecords, ArchiveRow } from "./useArchiveRecords";

type Options = { label: string; kind: ArchiveKind; fields: TSchoolFormArchiveField[]; enabled: boolean; records: ArchiveRecords };

const userOf = (row: ArchiveRow) => String(row.user ?? "").trim();

/** Alter에 보일 학생당 한 줄. 누적 기록은 첫 줄이고, 줄이 없는 학생은 빈 줄이다. */
const firstRows = (rows: ArchiveRow[], records: ArchiveRecords, fields: TSchoolFormArchiveField[]) =>
  records.students.map(
    (student) =>
      rows.find((row) => userOf(row) === userOf(student)) ?? { ...student, ...Object.fromEntries(fields.map(({ label }) => [label, ""])) }
  );

/** Alter가 학생마다 써 준 글을 첫 줄의 글 칸에 넣는다. 줄이 없던 학생에게는 새 줄을 더한다. */
const withDrafts = (rows: ArchiveRow[], drafts: ArchiveRow[], records: ArchiveRecords, fields: TSchoolFormArchiveField[]) => {
  const labels = fields.filter((field) => field.type === "input").map((field) => field.label);
  const next = [...rows];
  for (const draft of drafts) {
    const student = records.students.find((one) => userOf(one) && userOf(one) === userOf(draft));
    if (!student) continue;
    const at = next.findIndex((row) => row._id === student._id);
    if (at < 0) {
      if (labels.some((label) => draft[label])) next.push({ ...student, ..._.pick(draft, labels), [ROW_ID]: newRowId() });
    } else next[at] = { ...next[at], ..._.pick(draft, labels) };
  }
  return next;
};

/** 기록 화면을 Alter에 알리고, Alter의 초안을 저장하지 않은 고침으로 받는다. */
export default function useAlterArchiveRows({ label, kind, fields, enabled, records }: Options) {
  useRegisterAlterArchive({
    enabled,
    archiveLabel: label,
    formArchiveFields: fields,
    // 받은 쪽이 줄을 고쳐 돌려줄 수 있어 복사본을 준다.
    getArchiveList: () => {
      const rows = _.cloneDeep(records.current().rows);
      return kind === "array" ? firstRows(rows, records, fields) : rows;
    },
    setArchiveList: (next) =>
      records.replaceRows(kind === "array" ? withDrafts(records.current().rows, next ?? [], records, fields) : next),
  });
}
