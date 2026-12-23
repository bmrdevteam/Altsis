import i18n from "i18n";
import { useState, type MouseEvent, type ReactNode } from "react";
import AnswerMenu, { type TAnswerMenuItem } from "./AnswerMenu";
import AnswerIcon, { type TAnswerIcon } from "./answerIcons";
import { draftCardLabel as L, type TDraftCardActions } from "./draftCardActions";
import dc from "./DraftCard.module.scss";

/** 카드 안에서 받을 수 있는 것들. 있는 것만 메뉴에 나온다. */
export type TDraftMenuSource = {
  openFull?: () => void;
  copy?: () => void;
  pdf?: () => void;
  markdown?: () => void;
  /** 표(CSV) 받기처럼 초안 종류가 더하는 항목 */
  extra?: Array<{ key: string; label: string; onSelect: () => void }>;
  source?: () => void;
};

/**
 * ⋯ 메뉴 항목의 순서를 한 곳에서 정한다: 보기 → 복사 → 받기 → 원본 → 고쳐 달라기 → (가름줄) 버리기.
 * 모든 초안 종류가 같은 순서를 쓰므로 어느 카드에서든 같은 자리에서 찾는다.
 */
export const buildDraftMenu = (src: TDraftMenuSource, card: TDraftCardActions = {}): TAnswerMenuItem[] => {
  const items: TAnswerMenuItem[] = [];
  const add = (key: string, label: string, icon: TAnswerIcon, onSelect?: () => void) => {
    if (onSelect) items.push({ key, label, icon: <AnswerIcon name={icon} />, onSelect });
  };
  add("full", L("full"), "open", src.openFull);
  add("copy", L("copy"), "copy", src.copy);
  add("pdf", L("pdf"), "print", src.pdf);
  add("markdown", L("markdown"), "file", src.markdown);
  for (const item of src.extra || []) add(item.key, item.label, "grid", item.onSelect);
  add("source", L("source"), "code", src.source);
  add("revise", L("revise"), "edit", card.revise);
  if (card.discard) {
    items.push({ key: "discard", label: L("discard"), icon: <AnswerIcon name="trash" />, onSelect: card.discard, divided: items.length > 0, danger: true });
  }
  return items;
};

/** 확인 상태가 정한 주된 단추. 없으면 null(초안 종류의 넣기 단추를 쓴다). */
export const DraftPrimaryButton = ({ primary }: { primary?: TDraftCardActions["primary"] }) =>
  primary ? (
    <button
      type="button"
      className={primary.danger ? `${dc.primary} ${dc.primaryDanger}` : dc.primary}
      disabled={primary.busy}
      aria-busy={primary.busy || undefined}
      onClick={primary.onClick}
    >
      {primary.label}
    </button>
  ) : null;

type Props = {
  title: string;
  /** 주된 단추. 없으면 ⋯만 보인다. */
  primary?: ReactNode;
  /** ⋯ 앞에 바로 보일 작은 단추(넣은 뒤의 되돌리기, 전체 화면의 복사·PDF) */
  quick?: ReactNode;
  items: TAnswerMenuItem[];
  /** 전체 화면 아래에 붙는 줄 */
  sticky?: boolean;
};

/** 초안 카드의 단추 줄: [주된 일][⋯]. 나머지 일은 모두 ⋯ 메뉴에 모은다(시안 E). */
const DraftCardActionRow = ({ title, primary, quick, items, sticky }: Props) => {
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenuAt({ x: rect.left, y: rect.bottom });
  };
  if (!primary && !quick && !items.length) return null;
  return (
    <div className={sticky ? dc.stickyBar : dc.actionRow}>
      {primary}
      {quick}
      {items.length ? (
        <button
          type="button"
          className={dc.moreBtn}
          aria-label={i18n.t("alter:draft.more", { title })}
          aria-haspopup="menu"
          aria-expanded={!!menuAt}
          onClick={openMenu}
        >
          <AnswerIcon name="more" size={18} />
        </button>
      ) : null}
      {menuAt ? <AnswerMenu at={menuAt} title={title} items={items} onClose={() => setMenuAt(null)} /> : null}
    </div>
  );
};

export default DraftCardActionRow;
