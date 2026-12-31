import i18n from "i18n";
import type { TDeckEdit, TDraftItem, TDraftPage } from "components/deck/deckBundle";
import ApplyDraftButton from "./ApplyDraftButton";
import { draftLook } from "./cardTone";
import DraftPreviewShell from "./DraftPreviewShell";
import type { TAlterDeckDraftResult } from "./types";
import style from "../Alter.module.scss";

type Props = {
  draft: TAlterDeckDraftResult;
  applied: boolean;
  /** 이 화면에 열린 발표가 있는가 */
  canApply: boolean;
  onApply: () => void;
};

const lineOf = ({ h, t }: TDraftItem) => (t ? `${h}: ${t}` : h);
/** 쪽에 든 글(제목 빼고) */
const linesOf = ({ kicker, num, sub, foot, items = [], sides = [], rows = [], notes }: TDraftPage): string[] =>
  [
    kicker,
    num,
    sub,
    foot,
    ...items.map(lineOf),
    ...sides.flatMap((side) => [side.h, ...side.items.map(lineOf)]),
    ...rows.map((row) => row.join(" | ")),
    notes && `${i18n.t("alter:deck.op.notes")}: ${notes}`,
  ].filter(
    (line): line is string => !!line
  );

type TBlock = { head: string; lines: string[] };
const pageBlocks = (pages: TDraftPage[]): TBlock[] => pages.map((page, at) => ({ head: `${at + 1}. ${page.title}`, lines: linesOf(page) }));

const pageNo = (n: number) => i18n.t("alter:deck.pageNo", { n });
const placeAfter = (n: number) => (n ? i18n.t("alter:deck.afterPage", { n }) : i18n.t("alter:deck.first"));
/** 있는 쪽을 고치는 일을 쪽 번호와 고친 글로 */
const editBlocks = (ops: TDeckEdit[], pages: TDraftPage[]): TBlock[] =>
  ops.map(({ op, n, to, lines, rows, pages: made }) => ({
    head: `${op === "insert" ? placeAfter(n) : pageNo(n)} ${i18n.t(`alter:deck.op.${op}`)}`,
    lines: [
      ...(lines?.filter(Boolean).map((line) => line.replace(/\*\*/g, "")) ?? []),
      ...(rows?.map((row) => row.join(" | ")) ?? []),
      ...(to === undefined ? [] : [placeAfter(to)]),
      ...(made?.flatMap((at) => (pages[at] ? [pages[at].title, ...linesOf(pages[at])] : [])) ?? []),
    ],
  }));

/** 발표 초안 카드: 확인할 것과 쪽마다의 글(고치는 초안이면 할 일). 디자인은 넣은 뒤 발표에서 본다. */
const DeckDraftCard = ({ draft, applied, canApply, onApply }: Props) => {
  const { title, dress, restyle, pages, edits, checks = [], skipped = [], numbers = [], pictures = [] } = draft;
  const look = [
    ...checks,
    ...skipped.map((why) => i18n.t("alter:sheet.skipped", { why })),
    ...numbers.map((found) => i18n.t("alter:deck.strangeNumber", { title: found.page ? pageNo(found.page) : found.title, n: found.numbers.join(", ") })),
  ];
  const styleName = dress ? i18n.t(`boards:sample.look.${dress}`) : "";
  const blocks = edits ? [...editBlocks(edits.ops, pages), ...(restyle ? [{ head: i18n.t("alter:look.change"), lines: [styleName] }] : [])] : pageBlocks(pages);
  const size = edits
    ? i18n.t(blocks.length === 1 ? "alter:sheet.stepsOne" : "alter:sheet.stepsMany", { n: blocks.length })
    : i18n.t(pages.length === 1 ? "alter:deck.pagesOne" : "alter:deck.pagesMany", { n: pages.length });
  const mode = edits ? "" : styleName || i18n.t(draft.mode === "free" ? "alter:setup.name.deckFree" : "alter:setup.name.deckLayout");
  return (
    <DraftPreviewShell
      title={title || i18n.t("alter:skill.deck-draft")}
      look={draftLook(draft)}
      meta={[size, mode, pictures.length > 0 && i18n.t("alter:deck.fromPixabay", { n: pictures.length })]}
      rows={blocks.map(({ head, lines }, at) => ({ id: String(at), name: head, text: lines.join("\n") }))}
      checks={look}
      source={<pre>{blocks.map(({ head, lines }) => [head, ...lines].join("\n")).join("\n\n")}</pre>}
      actions={<ApplyDraftButton draft={draft} applied={applied} visible={canApply} onClick={onApply} />}
    >
      <div className={style.draftPreviewList}>
        {blocks.map(({ head, lines }, at) => (
          <div key={at} className={style.draftFieldBlock}>
            <p className={style.draftFieldLabel}>{head}</p>
            {lines.map((line, i) => (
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

export default DeckDraftCard;
