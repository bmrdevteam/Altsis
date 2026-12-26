import i18n from "i18n";
import type { TDraftItem, TDraftPage } from "components/deck/deckBundle";
import ApplyDraftButton from "./ApplyDraftButton";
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
const linesOf = ({ num, sub, items = [], sides = [], rows = [] }: TDraftPage): string[] =>
  [num, sub, ...items.map(lineOf), ...sides.flatMap((side) => [side.h, ...side.items.map(lineOf)]), ...rows.map((row) => row.join(" | "))].filter(
    (line): line is string => !!line
  );

/** 발표 초안 카드: 확인할 것과 쪽마다의 글. 디자인은 넣은 뒤 발표에서 본다. */
const DeckDraftCard = ({ draft, applied, canApply, onApply }: Props) => {
  const { title, pages, checks = [], numbers = [], pictures = [] } = draft;
  const look = [...checks, ...numbers.map((found) => i18n.t("alter:deck.strangeNumber", { title: found.title, n: found.numbers.join(", ") }))];
  const text = pages.map((page, at) => [`${at + 1}. ${page.title}`, ...linesOf(page)].join("\n")).join("\n\n");
  return (
    <DraftPreviewShell
      title={title}
      kindLabel={i18n.t("alter:skill.deck-draft")}
      meta={{ label: i18n.t(pages.length === 1 ? "alter:deck.pagesOne" : "alter:deck.pagesMany", { n: pages.length }), variant: "neutral" }}
      summary={[i18n.t(draft.mode === "free" ? "alter:setup.name.deckFree" : "alter:setup.name.deckLayout"), pictures.length ? i18n.t("alter:deck.fromPixabay", { n: pictures.length }) : ""].filter(Boolean).join(" · ")}
      checkNote={look.length ? i18n.t("alter:deck.toCheck", { list: look.join(" · ") }) : undefined}
      source={<pre>{text}</pre>}
      actions={<ApplyDraftButton draft={draft} applied={applied} visible={canApply} onClick={onApply} />}
    >
      <div className={style.draftPreviewList}>
        {pages.map((page, at) => (
          <div key={at} className={style.draftFieldBlock}>
            <p className={style.draftFieldLabel}>{`${at + 1}. ${page.title}`}</p>
            {linesOf(page).map((line, i) => (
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
