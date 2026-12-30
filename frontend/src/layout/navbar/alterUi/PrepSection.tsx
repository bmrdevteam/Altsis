import i18n from "i18n";
import { createContext, type MouseEvent, type ReactNode, useContext, useId, useMemo, useState } from "react";
import AnswerIcon from "./answerIcons";
import card from "./ToneCard.module.scss";

/** 설정 카드 안에서 지금 펼친 줄(한 번에 하나). 카드 밖에서 그리면 없고, 그때는 줄이 모두 펼쳐진다. */
const OpenRow = createContext<{ open: string | null; setOpen: (id: string | null) => void } | null>(null);

export const PrepRows = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState<string | null>(null);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return (
    <OpenRow.Provider value={value}>
      <div className={card.rows}>{children}</div>
    </OpenRow.Provider>
  );
};

/** 고른 것들을 줄 하나의 글로: 둘까지는 이름을, 넘으면 「이름 외 n」. */
export const pickedText = (names: string[]): string => {
  if (names.length <= 2) return names.join(", ");
  return i18n.t("alter:prep.andMore", { name: names[0], n: names.length - 1 });
};

/** 누른 자리에서 아래로 열린 것이 화면 밖이면 보일 만큼만 올린다. */
export const showOpened = (event: MouseEvent<HTMLElement>, id: string) => {
  const root = event.currentTarget.ownerDocument;
  window.requestAnimationFrame(() => root.getElementById(id)?.scrollIntoView?.({ block: "nearest" }));
};

type Props = {
  label: string;
  hint?: string;
  /** 접힌 줄에 보일 지금 값 */
  value?: string;
  /** 비어 있으면 시작할 수 없는 줄. 비었을 때 붉게 「고르기」라 적고 펼쳐 둔다. */
  required?: boolean;
  /** 결과를 크게 바꾸는 줄 */
  strong?: boolean;
  /** 덜 바꾸는 줄 */
  quiet?: boolean;
  children: ReactNode;
};

/** 설정 한 줄: 이름과 지금 값만 보이고, 누르면 그 자리에서 고르는 칩이 열린다. 글씨·간격은 이 틀(card.pick)이 정한다. */
const PrepSection = ({ label, hint, value = "", required, strong, quiet, children }: Props) => {
  const row = useContext(OpenRow);
  const id = useId();
  const [told, setTold] = useState(false);
  const missing = !!required && !value;
  const open = !row || row.open === id || (missing && row.open === null);
  return (
    <div>
      <button type="button" className={[card.row, strong && card.strong, quiet && card.quiet].filter(Boolean).join(" ")} aria-expanded={open} aria-controls={id} onClick={(event) => {
          row?.setOpen(open ? "" : id);
          if (!open) showOpened(event, id);
        }}>
        <span className={card.key}>{label}</span>
        <span className={`${card.value} ${missing ? card.need : ""}`}>{missing ? i18n.t("alter:prep.pick") : value || i18n.t("alter:prep.nothing")}</span>
        <span className={card.chevron} aria-hidden>
          <AnswerIcon name="chevron" size={20} />
        </span>
      </button>
      <div id={id} hidden={!open} className={card.pick}>
        <div className={card.pickMain}>
          {hint && told ? <p className={card.pickNote}>{hint}</p> : null}
          {children}
        </div>
        {hint ? (
          <button type="button" className={card.hint} aria-label={i18n.t("alter:prep.showHint")} aria-expanded={told} onClick={() => setTold((v) => !v)}>
            <AnswerIcon name="info" size={18} />
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default PrepSection;
