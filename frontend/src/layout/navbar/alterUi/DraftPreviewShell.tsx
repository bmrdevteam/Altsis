import i18n from "i18n";
import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { printArea } from "utils/printArea";
import { copyAnswer } from "./answerExport";
import DraftCardActionRow, { buildDraftMenu, DraftPrimaryButton } from "./DraftCardActionRow";
import { draftCardLabel, useDraftCardActions } from "./draftCardActions";
import DraftResultCard from "./DraftResultCard";
import { DraftMetaVariant, fullscreenToggleLabel, sourceToggleLabel } from "./draftUi";
import style from "../Alter.module.scss";
import dc from "./DraftCard.module.scss";

export type DraftPreviewContext = {
  fullscreen: boolean;
  sourceOpen: boolean;
};

type Props = {
  title: string;
  meta?: { label: string; variant?: DraftMetaVariant };
  summary?: ReactNode;
  /** 초안 종류가 정한 넣기 단추. 대화가 카드에 주된 일을 내려 주면 그것이 대신한다. */
  actions?: ReactNode;
  /** ⋯ 메뉴에 더할 받기 항목(표 CSV 등) */
  menu?: Array<{ key: string; label: string; onSelect: () => void }>;
  /** 넣기 전에 확인할 것(예: 비워 둔 칸) 한 줄 */
  checkNote?: string;
  children: ReactNode | ((ctx: DraftPreviewContext) => ReactNode);
  source?: ReactNode;
  sourceOpenLabel?: string;
  sourceCloseLabel?: string;
  printTitle?: string;
  onPrint?: (root: HTMLElement | null) => void | Promise<void>;
  wrapList?: boolean;
  showPrint?: boolean;
  fullscreenAriaLabel?: string;
  /** 마크다운으로도 받을 수 있는 결과물이면 파일 이름과 본문 */
  download?: { filename: string; text: string };
  /** 파일 카드 아이콘에 쓸 짧은 종류 이름(문서·활동·표 등) */
  kindLabel?: string;
};

/** 제목으로 파일 카드 아이콘의 종류 이름을 짐작한다. */
const guessKind = (title: string) => {
  if (/검색|표/.test(title)) return i18n.t("alter:draft.kind.table");
  if (/수업|계획서/.test(title)) return i18n.t("alter:draft.kind.course");
  if (/평가|채점/.test(title)) return i18n.t("alter:draft.kind.evaluation");
  if (/기록/.test(title)) return i18n.t("alter:draft.kind.record");
  if (/점검|리포트/.test(title)) return i18n.t("alter:draft.kind.check");
  if (/응답/.test(title)) return i18n.t("alter:draft.kind.response");
  if (/양식/.test(title)) return i18n.t("alter:draft.kind.form");
  if (/활동/.test(title)) return i18n.t("alter:draft.kind.activity");
  return i18n.t("alter:ui.document");
};

/** 마크다운 파일 내려받기. 파일 이름의 금지 문자는 뺀다. */
const downloadMarkdown = (filename: string, text: string) => {
  const safe = (filename || i18n.t("alter:draft.resultFile")).replace(/[\\/:*?"<>|]+/g, " ").trim() || i18n.t("alter:draft.resultFile");
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = safe.endsWith(".md") ? safe : `${safe}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** 화면에 그리지 않은 본문(PDF용)에서 줄을 살려 글을 뽑는다. innerText는 숨긴 요소에서 줄을 잃는다. */
const BLOCK_TAG = /^(P|DIV|H[1-6]|LI|TR|PRE|BLOCKQUOTE|UL|OL|TABLE|SECTION)$/;
export const blockText = (node: Node): string => {
  if (node.nodeType === 3) return node.textContent || "";
  if (!(node instanceof HTMLElement) || node.getAttribute("aria-hidden") === "true") return "";
  if (node.tagName === "BR") return "\n";
  const inner = Array.from(node.childNodes).map(blockText).join(node.tagName === "TR" ? "\t" : "");
  return BLOCK_TAG.test(node.tagName) ? `\n${inner}\n` : inner;
};

const FullscreenIcon = ({ expanded }: { expanded: boolean }) =>
  expanded ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
    </svg>
  );

const DraftPreviewShell = ({
  title,
  meta,
  summary,
  actions,
  menu,
  checkNote,
  children,
  source,
  sourceOpenLabel,
  sourceCloseLabel,
  printTitle,
  onPrint,
  wrapList = true,
  showPrint = true,
  fullscreenAriaLabel,
  download,
  kindLabel,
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

  const body =
    typeof children === "function"
      ? children({ fullscreen, sourceOpen })
      : children;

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
  const copiedLine = copied ? <span className={style.fileCardMeta} role="status">{copied}</span> : null;

  const fullCard = (
    <DraftResultCard
      wrapList={wrapList}
      title={title}
      meta={meta}
      summary={summary}
      actions={
        <>
          {hasSource ? (
            <button
              type="button"
              className={style.applyBtn}
              onClick={() => setSourceOpen((v) => !v)}
            >
              {sourceOpen
                ? sourceCloseLabel || sourceToggleLabel(true)
                : sourceOpenLabel || sourceToggleLabel(false)}
            </button>
          ) : null}
          <button
            type="button"
            className={style.searchFsIconBtn}
            onClick={() => setFullscreen((v) => !v)}
            aria-pressed={fullscreen}
            aria-label={fullscreenToggleLabel(fullscreen)}
            title={fullscreenToggleLabel(fullscreen)}
          >
            <FullscreenIcon expanded={fullscreen} />
          </button>
        </>
      }
    >
      <div ref={printRef}>
        <h2 className={style.searchPrintTitle}>{printTitle || title}</h2>
        {sourceOpen && hasSource ? (
          <div className={style.searchSql}>{source}</div>
        ) : null}
        <div
          className={`${style.draftPreviewBody}${
            fullscreen ? ` ${style.draftPreviewBodyTall}` : ""
          }`}
        >
          {body}
        </div>
      </div>
      {/* 길게 내려 읽어도 넣기·복사·PDF는 아래에 붙어 늘 보인다(시안 E2). */}
      <DraftCardActionRow
        sticky
        title={title}
        primary={card.done ? null : primary}
        quick={
          <>
            <button type="button" className={dc.secondary} onClick={handleCopy}>{draftCardLabel("copy")}</button>
            {showPrint ? <button type="button" className={dc.secondary} onClick={handlePdf}>PDF</button> : null}
            {copiedLine}
          </>
        }
        items={menuItems.filter((item) => item.key !== "copy" && item.key !== "pdf")}
      />
    </DraftResultCard>
  );

  // 대화 안에서는 파일 카드로 보인다(피클 방식): 위는 잘린 미리보기, 아래는 제목·한 줄 요약, 그 아래 [주된 일][⋯].
  // 제목은 아래 한 번만 쓴다(미리보기 안에 또 쓰면 같은 제목이 두세 번 보였다). 미리보기를 누르면 전체 화면으로 본다.
  const printSource = (
    <div className={style.fileCardPrintSource} ref={printRef}>
      <h2 className={style.searchPrintTitle}>{printTitle || title}</h2>
      <div>{body}</div>
    </div>
  );
  const badge = (
    <span className={style.fileCardBadge} aria-hidden>
      {kindLabel || guessKind(title)}
    </span>
  );
  // 넣은 뒤에는 한 줄로 접는다: 제목 · 무엇을 넣었는지 · [되돌리기][⋯](시안 E3).
  const fileCard = card.done ? (
    <div className={style.fileCard}>
      <div className={dc.doneRow}>
        {badge}
        <div className={dc.doneText}>
          <div className={dc.doneTitle}>{title}</div>
          <div className={dc.doneLine}>{card.done.text}</div>
        </div>
      </div>
      <DraftCardActionRow
        title={title}
        quick={
          <>
            {card.done.onUndo ? (
              <button type="button" className={dc.secondary} onClick={card.done.onUndo}>
                {draftCardLabel("undo")}
              </button>
            ) : null}
            {copiedLine}
          </>
        }
        items={menuItems}
      />
      {printSource}
    </div>
  ) : (
    <div className={style.fileCard}>
      <button
        type="button"
        className={style.fileCardPreview}
        onClick={() => setFullscreen(true)}
        aria-label={i18n.t("alter:draftMenu.fullNamed", { title })}
      >
        <div className={style.fileCardPreviewInner} aria-hidden>
          {body}
        </div>
      </button>
      <div className={style.fileCardFooter}>
        {badge}
        <div className={style.fileCardText}>
          <div className={style.fileCardTitle}>{title}</div>
          {meta?.label || summary ? (
            <div className={style.fileCardMeta}>
              {meta?.label}
              {meta?.label && typeof summary === "string" ? " · " : ""}
              {typeof summary === "string" ? summary : null}
            </div>
          ) : null}
        </div>
      </div>
      {summary && typeof summary !== "string" ? (
        <div className={style.reviewComment}>{summary}</div>
      ) : null}
      {checkNote ? <p className={dc.checkNote}>{checkNote}</p> : null}
      <DraftCardActionRow title={title} primary={primary} quick={copiedLine} items={menuItems} />
      {/* PDF는 화면에 보이지 않는 전체 본문으로 만든다(미리보기는 잘려 있다). */}
      {printSource}
    </div>
  );

  if (!fullscreen) return wrapList ? <div className={style.reviewList}>{fileCard}</div> : fileCard;
  if (typeof document === "undefined") return fullCard;

  return createPortal(
    <div className={style.searchFsRoot}>
      <button
        type="button"
        className={style.searchFsBackdrop}
        onClick={() => setFullscreen(false)}
        aria-label={i18n.t("alter:ui.close")}
      />
      <div
        className={style.searchFsPanel}
        role="dialog"
        aria-modal="true"
        aria-label={fullscreenAriaLabel || i18n.t("alter:draft.fullscreen", { title })}
      >
        {fullCard}
      </div>
    </div>,
    document.body
  );
};

export default DraftPreviewShell;
