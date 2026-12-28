import i18n from "i18n";
import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { printArea } from "utils/printArea";
import { copyAnswer } from "./answerExport";
import AnswerIcon from "./answerIcons";
import { AGENT_LOOK, type TCardLook } from "./cardTone";
import { buildDraftMenu, DraftMenuButton, DraftPrimaryButton } from "./DraftCardActionRow";
import { draftCardLabel, useDraftCardActions } from "./draftCardActions";
import { blockText, downloadMarkdown } from "./draftPreview";
import DraftRows, { type TDraftRow } from "./DraftRows";
import { fullscreenToggleLabel, sourceToggleLabel } from "./draftUi";
import ToneCard, { ToneEnd, ToneIcon, toneClass } from "./ToneCard";
import tone from "./ToneCard.module.scss";
import style from "../Alter.module.scss";
import own from "./DraftPreviewShell.module.scss";

export type DraftPreviewContext = {
  fullscreen: boolean;
  sourceOpen: boolean;
};

type Props = {
  title: string;
  /** 카드의 색과 그림. 이 초안을 만든 스킬의 것을 쓴다(cardTone.ts). */
  look?: TCardLook;
  /** 이름 아래 한 줄: 몇 명·몇 칸인지처럼 짧은 것들 */
  meta?: Array<string | null | undefined | false>;
  /** 카드 안의 글 한 줄(점검 총평, 일부만 보인다는 알림) */
  summary?: ReactNode;
  /** 초안 종류가 정한 넣기 단추. 대화가 카드에 주된 일을 내려 주면 그것이 대신한다. */
  actions?: ReactNode;
  /** ⋯ 메뉴에 더할 받기 항목(표 CSV 등) */
  menu?: Array<{ key: string; label: string; onSelect: () => void }>;
  /** 넣기 전에 확인할 것(예: 비워 둔 칸) 한 줄 */
  checkNote?: string;
  /** 있으면 카드 안에 줄로 보인다(학생·칸·쪽). 없으면 잘린 미리보기를 보인다. */
  rows?: TDraftRow[];
  moreLabel?: (n: number) => string;
  /** 전체 화면과 PDF의 본문 */
  children: ReactNode | ((ctx: DraftPreviewContext) => ReactNode);
  source?: ReactNode;
  sourceOpenLabel?: string;
  sourceCloseLabel?: string;
  printTitle?: string;
  onPrint?: (root: HTMLElement | null) => void | Promise<void>;
  showPrint?: boolean;
  fullscreenAriaLabel?: string;
  /** 마크다운으로도 받을 수 있는 결과물이면 파일 이름과 본문 */
  download?: { filename: string; text: string };
};

const moreItems = (n: number) => i18n.t("alter:draft.moreItems", { n });

/**
 * 초안 카드 한 장: 머리에 [그림 · 이름 · ⋯ · 넣기], 안에 글이 줄로 바로 보인다. 넣고 나면 한 줄로 접힌다.
 * 모든 초안 종류가 이 카드를 쓰므로 단추의 자리와 ⋯ 메뉴의 순서가 늘 같다.
 */
const DraftPreviewShell = ({
  title,
  look = AGENT_LOOK,
  meta = [],
  summary,
  actions,
  menu,
  checkNote,
  rows,
  moreLabel = moreItems,
  children,
  source,
  sourceOpenLabel,
  sourceCloseLabel,
  printTitle,
  onPrint,
  showPrint = true,
  fullscreenAriaLabel,
  download,
}: Props) => {
  const [fullscreen, setFullscreen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const printRef = useRef<HTMLDivElement>(null);
  const card = useDraftCardActions();
  const hasSource = source != null && source !== false;

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const handlePdf = () => {
    void (async () => {
      if (onPrint) {
        await onPrint(printRef.current);
        return;
      }
      printArea(printRef.current, { title: printTitle || title });
    })();
  };

  const handleCopy = () => {
    void (async () => {
      const root = printRef.current;
      const text = download?.text || (root ? blockText(root).replace(/\n{3,}/g, "\n\n").trim() : "");
      const ok = await copyAnswer(root, text, { rendered: false });
      setCopied(ok ? i18n.t("alter:ui.copied") : i18n.t("alter:ui.copyFailed"));
      window.setTimeout(() => setCopied(""), 2000);
    })();
  };

  const body = typeof children === "function" ? children({ fullscreen, sourceOpen }) : children;
  const info = meta.filter(Boolean).join(" · ");

  // 주된 일은 하나: 대화가 내려 준 일(확인 카드의 넣기)이 있으면 그것, 없으면 초안 종류의 넣기 단추.
  const primary = card.primary ? <DraftPrimaryButton primary={card.primary} /> : actions;
  const menuItems = buildDraftMenu(
    {
      openFull: fullscreen ? undefined : () => setFullscreen(true),
      copy: handleCopy,
      pdf: showPrint ? handlePdf : undefined,
      markdown: download?.text ? () => downloadMarkdown(download.filename, download.text) : undefined,
      extra: menu,
      source: hasSource && !sourceOpen ? () => { setSourceOpen(true); setFullscreen(true); } : undefined,
    },
    // 넣은 뒤에는 버릴 초안이 없다.
    card.done ? { ...card, discard: undefined } : card
  );

  // PDF와 복사는 화면에 보이지 않는 전체 본문으로 만든다(카드에는 일부만 보인다).
  const printSource = (
    <div className={style.fileCardPrintSource} ref={printRef}>
      <h2 className={style.searchPrintTitle}>{printTitle || title}</h2>
      <div>{body}</div>
    </div>
  );

  if (!fullscreen && card.done) {
    return (
      <ToneEnd
        tone="done"
        icon="check"
        text={copied || <>{title} · {card.done.text}</>}
        action={
          <>
            {card.done.onUndo ? (
              <button type="button" className={tone.link} onClick={card.done.onUndo}>
                {draftCardLabel("undo")}
              </button>
            ) : null}
            <DraftMenuButton title={title} items={menuItems} />
          </>
        }
      >
        {printSource}
      </ToneEnd>
    );
  }

  if (!fullscreen || typeof document === "undefined") {
    return (
      <ToneCard
        {...look}
        title={title}
        sub={copied ? <span role="status">{copied}</span> : info}
        ariaLabel={title}
        actions={
          <>
            <DraftMenuButton title={title} items={menuItems} />
            {primary}
          </>
        }
      >
        {summary ? <p className={tone.note}>{summary}</p> : null}
        {checkNote ? <p className={`${tone.note} ${tone.need}`}>{checkNote}</p> : null}
        {rows ? (
          <DraftRows rows={rows} moreLabel={moreLabel} />
        ) : (
          <button type="button" className={own.preview} onClick={() => setFullscreen(true)} aria-label={i18n.t("alter:draftMenu.fullNamed", { title })}>
            <div className={own.previewInner} aria-hidden>
              {body}
            </div>
          </button>
        )}
        {printSource}
      </ToneCard>
    );
  }

  return createPortal(
    <div className={style.searchFsRoot}>
      <button type="button" className={style.searchFsBackdrop} onClick={() => setFullscreen(false)} aria-label={i18n.t("alter:ui.close")} />
      <div className={`${style.searchFsPanel} ${tone.toned} ${toneClass(look.tone)}`} role="dialog" aria-modal="true" aria-label={fullscreenAriaLabel || i18n.t("alter:draft.fullscreen", { title })}>
        {/* 길게 내려 읽어도 이름과 단추는 위에 붙어 늘 보인다. */}
        <div className={own.bar}>
          <ToneIcon {...look} small />
          <div className={own.barText}>
            <strong>{title}</strong>
            <span role="status">{copied || info}</span>
          </div>
          <button type="button" className={`${tone.round} ${own.barClose}`} onClick={() => setFullscreen(false)} aria-label={fullscreenToggleLabel(true)} title={fullscreenToggleLabel(true)}>
            <AnswerIcon name="close" />
          </button>
          <div className={own.barActions}>
            {hasSource ? (
              <button type="button" className={tone.soft} onClick={() => setSourceOpen((v) => !v)}>
                {sourceOpen ? sourceCloseLabel || sourceToggleLabel(true) : sourceOpenLabel || sourceToggleLabel(false)}
              </button>
            ) : null}
            <button type="button" className={tone.soft} onClick={handleCopy}>{draftCardLabel("copy")}</button>
            {showPrint ? <button type="button" className={tone.soft} onClick={handlePdf}>PDF</button> : null}
            <DraftMenuButton title={title} items={menuItems.filter((item) => item.key !== "copy" && item.key !== "pdf")} />
            {card.done ? null : primary}
          </div>
        </div>
        {summary ? <p className={tone.note}>{summary}</p> : null}
        {checkNote ? <p className={`${tone.note} ${tone.need}`}>{checkNote}</p> : null}
        <div ref={printRef}>
          <h2 className={style.searchPrintTitle}>{printTitle || title}</h2>
          {sourceOpen && hasSource ? <div className={style.searchSql}>{source}</div> : null}
          <div className={`${style.draftPreviewBody} ${style.draftPreviewBodyTall}`}>{body}</div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DraftPreviewShell;
