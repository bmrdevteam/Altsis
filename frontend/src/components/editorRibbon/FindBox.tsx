import { KeyboardEvent, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import style from "./find.module.scss";

type Props = {
  query: string;
  to: string;
  /** 찾은 수와 지금 짚은 것(0부터) */
  total: number;
  at: number;
  onQuery: (query: string) => void;
  onTo: (to: string) => void;
  onStep: (step: -1 | 1) => void;
  onReplace: () => void;
  onAll: () => void;
  onClose: () => void;
};

/** 찾기·바꾸기 창. 문서와 홈페이지가 함께 쓴다. Enter는 다음, Shift+Enter는 이전, Esc는 닫기 */
const FindBox = ({ query, to, total, at, onQuery, onTo, onStep, onReplace, onAll, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중의 Enter는 글자를 확정하는 키다.
    if (event.nativeEvent.isComposing || (event.key !== "Escape" && event.key !== "Enter")) return;
    event.preventDefault();
    if (event.key === "Escape") onClose();
    else onStep(event.shiftKey ? -1 : 1);
  };
  const off = !total;

  return (
    <div className={style.anchor}>
      <div className={style.panel} role="search" aria-label={t("find.find")}>
        <div className={style.row}>
          <input
            ref={input}
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t("find.find")}
            aria-label={t("find.find")}
          />
          <span className={style.count} aria-live="polite">
            {total ? `${at + 1}/${total}` : "0"}
          </span>
        </div>
        <div className={style.row}>
          <input value={to} onChange={(event) => onTo(event.target.value)} onKeyDown={onKeyDown} placeholder={t("find.replace")} aria-label={t("find.replace")} />
        </div>
        <div className={style.actions}>
          <button type="button" disabled={off} onClick={() => onStep(-1)}>
            {t("find.prev")}
          </button>
          <button type="button" disabled={off} onClick={() => onStep(1)}>
            {t("find.next")}
          </button>
          <button type="button" disabled={off} onClick={onReplace}>
            {t("find.replace")}
          </button>
          <button type="button" data-main disabled={off} onClick={onAll}>
            {t("find.all")}
          </button>
          <button type="button" data-plain onClick={onClose}>
            {t("c.close")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FindBox;
