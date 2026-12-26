import i18n from "i18n";
import { opPlace, TSheetOp } from "components/sheetBook/sheetDraft";
import ApplyDraftButton from "./ApplyDraftButton";
import DraftPreviewShell from "./DraftPreviewShell";
import type { TAlterSheetDraftResult } from "./types";
import style from "../Alter.module.scss";

type Props = {
  draft: TAlterSheetDraftResult;
  applied: boolean;
  /** 이 화면에 열린 시트가 있는가 */
  canApply: boolean;
  onApply: () => void;
};

const rowText = (row: unknown[]) => row.map((value) => String(value ?? "")).join(" | ");

/** 명령의 내용(자리 말고). 자리만으로 아는 것은 빈 글 */
const detailOf = (op: TSheetOp): string => {
  switch (op.op) {
    case "set":
      return op.rows.map(rowText).join("\n");
    case "fill":
      return op.formula;
    case "sort":
      return op.by.map(({ column, desc }) => i18n.t(desc ? "alter:sheet.down" : "alter:sheet.up", { column })).join(", ");
    case "freeze":
      return i18n.t("alter:sheet.frozen", { rows: op.rows, columns: op.columns });
    case "insertRows":
    case "deleteRows":
    case "insertColumns":
    case "deleteColumns":
      return op.count > 1 ? `×${op.count}` : "";
    default:
      return "";
  }
};

/** 시트 초안 카드: 확인할 것과 시트에 할 일. 셈한 값은 넣은 뒤 시트에서 본다. */
const SheetDraftCard = ({ draft, applied, canApply, onApply }: Props) => {
  const { title, ops, checks = [], skipped = [], numbers = [] } = draft;
  const look = [
    ...checks,
    ...skipped.map((why) => i18n.t("alter:sheet.skipped", { why })),
    ...numbers.map(({ at, numbers: found }) => i18n.t("alter:deck.strangeNumber", { title: at, n: found.join(", ") })),
  ];
  const lines = ops.map((op) => ({ head: [i18n.t(`alter:sheet.op.${op.op}`), opPlace(op)].filter(Boolean).join(" "), detail: detailOf(op) }));
  return (
    <DraftPreviewShell
      title={title}
      kindLabel={i18n.t("alter:skill.sheet-draft")}
      meta={{ label: i18n.t(ops.length === 1 ? "alter:sheet.stepsOne" : "alter:sheet.stepsMany", { n: ops.length }), variant: "neutral" }}
      checkNote={look.length ? i18n.t("alter:deck.toCheck", { list: look.join(" · ") }) : undefined}
      source={<pre>{lines.map(({ head, detail }) => [head, detail].filter(Boolean).join("\n")).join("\n\n")}</pre>}
      actions={<ApplyDraftButton draft={draft} applied={applied} visible={canApply} onClick={onApply} />}
    >
      <div className={style.draftPreviewList}>
        {lines.map(({ head, detail }, at) => (
          <div key={at} className={style.draftFieldBlock}>
            <p className={style.draftFieldLabel}>{head}</p>
            {detail && detail.split("\n").map((line, i) => (
              <p key={i} className={style.draftFieldValue}>
                {line}
              </p>
            ))}
          </div>
        ))}
      </div>
    </DraftPreviewShell>
  );
};

export default SheetDraftCard;
