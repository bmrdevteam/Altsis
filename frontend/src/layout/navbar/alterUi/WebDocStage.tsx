import { intlLocale } from "i18n/format";
import i18n from "i18n";
import { useEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import AnswerIcon from "./answerIcons";
import WebDocFrame from "./WebDocFrame";
import { canRunWebDoc, codeLines, webDocKindLabel, type TWebDoc } from "./webDoc";
import style from "./WebDoc.module.scss";

export type TWebDocTab = "run" | "code";

type Props = {
  doc: TWebDoc;
  /** full: 화면 전체(휴대폰·코드 보기), side: PC에서 Alter 창 옆 칸 */
  variant: "full" | "side";
  tab: TWebDocTab;
  onTab: (tab: TWebDocTab) => void;
  /** 바뀌면 실행 창을 새로 만든다(다시 실행) */
  runKey: number;
  onRerun: () => void;
  onCopyCode: () => void;
  onDownload: () => void;
  onLeave: () => void;
  onClose: () => void;
  /** 옆 칸에서 전체 화면으로 */
  onExpand?: () => void;
  /** 옆 칸 자리(화면 좌표) */
  place?: CSSProperties;
};

/** 웹 문서 코드: 줄 번호와 함께. 아주 길면 앞부분만 그린다. */
export const WebDocCode = ({ source }: { source: string }) => {
  const { lines, hidden } = codeLines(source);
  return (
    <>
      <pre className={style.code} aria-label={i18n.t("alter:web.codeAria")}>
        {lines.map((line, i) => (
          <span key={i} className={style.codeLine}>
            {line || " "}
            {"\n"}
          </span>
        ))}
      </pre>
      {hidden ? <div className={style.codeMore}>{i18n.t(hidden === 1 ? "alter:web.hiddenLinesOne" : "alter:web.hiddenLinesMany", { n: hidden.toLocaleString(intlLocale()) })}</div> : null}
    </>
  );
};

/**
 * 웹 문서를 크게 보는 자리. 위는 제목과 실행·코드 전환, 가운데는 실행 창이나 코드, 아래는 다시 실행·코드 복사·HTML 받기.
 * 전체 화면은 Esc·닫기로 닫고, 연 자리로 포커스를 돌린다. 옆 칸은 대화를 가리지 않는다.
 */
export const WebDocStage = ({ doc, variant, tab, onTab, runKey, onRerun, onCopyCode, onDownload, onLeave, onClose, onExpand, place }: Props) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  const runnable = canRunWebDoc(doc);
  const shown: TWebDocTab = runnable ? tab : "code";

  useEffect(() => {
    if (variant !== "full") return undefined;
    const back = typeof document !== "undefined" ? document.activeElement : null;
    closeRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeFn.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, [variant]);

  if (typeof document === "undefined") return null;
  const full = variant === "full";
  return createPortal(
    <div
      className={full ? style.layer : style.side}
      style={full ? undefined : place}
      role={full ? "dialog" : "region"}
      aria-modal={full ? true : undefined}
      aria-label={i18n.t("alter:web.stageAria", { title: doc.title })}
    >
      <div className={style.stageHead}>
        <div className={style.text}>
          <span className={style.title}>{doc.title}</span>
          <span className={style.meta}>{i18n.t("alter:web.kindSandboxed", { kind: webDocKindLabel(doc) })}</span>
        </div>
        {runnable ? (
          <div className={style.tabs} role="tablist" aria-label={i18n.t("alter:web.viewAria")}>
            <button type="button" role="tab" className={style.tab} aria-selected={shown === "run"} onClick={() => onTab("run")}>
              {i18n.t("alter:web.run")}
            </button>
            <button type="button" role="tab" className={style.tab} aria-selected={shown === "code"} onClick={() => onTab("code")}>
              {i18n.t("alter:web.code")}
            </button>
          </div>
        ) : null}
        {onExpand ? (
          <button type="button" className={style.iconBtn} onClick={onExpand} aria-label={i18n.t("alter:web.openFull")} title={i18n.t("alter:web.fullscreen")}>
            <AnswerIcon name="fullscreen" />
          </button>
        ) : null}
        <button type="button" ref={closeRef} className={style.iconBtn} onClick={onClose} aria-label={full ? i18n.t("alter:ui.close") : i18n.t("alter:web.stopClose")} title={i18n.t("alter:ui.close")}>
          <AnswerIcon name="close" />
        </button>
      </div>
      <div className={style.stageBody}>
        {shown === "run" ? <WebDocFrame key={runKey} doc={doc} className={style.stageFrame} onLeave={onLeave} /> : <WebDocCode source={doc.source} />}
      </div>
      {!full && shown === "run" ? (
        <div className={style.stageNote}>{i18n.t("alter:web.stageNote")}</div>
      ) : null}
      <div className={style.stageFoot}>
        {runnable ? (
          <button type="button" className={style.btn} onClick={onRerun}>
            <AnswerIcon name="replay" size={18} />
            {i18n.t("alter:web.rerun")}
          </button>
        ) : null}
        <button type="button" className={style.btn} onClick={onCopyCode}>
          <AnswerIcon name="copy" size={18} />
          {i18n.t("alter:web.copyCode")}
        </button>
        <button type="button" className={style.btn} onClick={onDownload}>
          <AnswerIcon name="download" size={18} />
          {i18n.t("alter:web.getHtml")}
        </button>
      </div>
    </div>,
    document.body
  );
};

export default WebDocStage;
