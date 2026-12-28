import i18n from "i18n";
import { opPlace, TSheetOp } from "components/sheetBook/sheetDraft";
import type { TDraftSheetPage } from "components/sheetBook/sheetPage";
import ApplyDraftButton from "./ApplyDraftButton";
import { draftLook } from "./cardTone";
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

/** 새로 만드는 시트 한 장의 글. 앞으로 적을 빈 줄은 수만 적는다 */
const pageText = ({ sub, figures = [], columns, rows, total }: TDraftSheetPage) => {
  const written = rows.filter((row) => row.some((value) => value !== null && !String(value).startsWith("=")));
  const blank = rows.length - written.length;
  return [
    sub,
    ...figures.map(({ label, value }) => `${label}: ${value ?? ""}`),
    rowText(columns.map(({ label }) => label)),
    ...written.map(rowText),
    total && rowText(total),
    blank ? i18n.t(blank === 1 ? "alter:sheet.blankRowsOne" : "alter:sheet.blankRowsMany", { n: blank }) : "",
  ]
    .filter(Boolean)
    .join("\n");
};
/** 쪽을 새로 만드는 초안에서 시트를 열고 이름을 짓는 일은 쪽의 제목으로 보인다 */
const shownOps = (ops: TSheetOp[]) => (ops.some(({ op }) => op === "page") ? ops.filter(({ op }) => op !== "sheet" && op !== "rename") : ops);

/** 명령의 내용(자리 말고). 자리만으로 아는 것은 빈 글 */
const detailOf = (op: TSheetOp): string => {
  switch (op.op) {
    case "set":
      return op.rows.map(rowText).join("\n");
    case "page":
      return pageText(op.page);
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
  const { title, dress, restyle, ops, checks = [], skipped = [], numbers = [] } = draft;
  const look = [
    ...checks,
    ...skipped.map((why) => i18n.t("alter:sheet.skipped", { why })),
    ...numbers.map(({ at, numbers: found }) => i18n.t("alter:deck.strangeNumber", { title: at, n: found.join(", ") })),
  ];
  const styleName = dress ? i18n.t(`boards:sample.look.${dress}`) : "";
  const made = shownOps(ops).map((op) => ({ head: [i18n.t(`alter:sheet.op.${op.op}`), opPlace(op)].filter(Boolean).join(" "), detail: detailOf(op) }));
  const lines = restyle ? [...made, { head: i18n.t("alter:look.change"), detail: styleName }] : made;
  return (
    <DraftPreviewShell
      title={title}
      look={draftLook(draft)}
      meta={[i18n.t(lines.length === 1 ? "alter:sheet.stepsOne" : "alter:sheet.stepsMany", { n: lines.length }), ops.some(({ op }) => op === "page") && styleName]}
      rows={lines.map(({ head, detail }, at) => ({ id: String(at), name: head, text: detail }))}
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
