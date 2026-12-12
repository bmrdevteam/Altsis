import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { printArea } from "utils/printArea";
import DraftResultCard from "./DraftResultCard";
import {
  DraftMetaVariant,
  fullscreenToggleLabel,
  searchPdfLabel,
  sourceToggleLabel,
} from "./draftUi";
import style from "../Alter.module.scss";

export type DraftPreviewContext = {
  fullscreen: boolean;
  sourceOpen: boolean;
};

type Props = {
  title: string;
  meta?: { label: string; variant?: DraftMetaVariant };
  summary?: ReactNode;
  actions?: ReactNode;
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
  if (/검색|표/.test(title)) return "표";
  if (/수업|계획서/.test(title)) return "수업";
  if (/평가|채점/.test(title)) return "평가";
  if (/기록/.test(title)) return "기록";
  if (/점검|리포트/.test(title)) return "점검";
  if (/응답/.test(title)) return "응답";
  if (/양식/.test(title)) return "양식";
  if (/활동/.test(title)) return "활동";
  return "문서";
};

/** 마크다운 파일 내려받기. 파일 이름의 금지 문자는 뺀다. */
const downloadMarkdown = (filename: string, text: string) => {
  const safe = (filename || "Alter 결과").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Alter 결과";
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
  const printRef = useRef<HTMLDivElement>(null);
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

  const body =
    typeof children === "function"
      ? children({ fullscreen, sourceOpen })
      : children;

  const card = (
    <DraftResultCard
      wrapList={wrapList}
      title={title}
      meta={meta}
      summary={summary}
      actions={
        <>
          {actions}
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
          {showPrint ? (
            <button type="button" className={style.applyBtn} onClick={handlePdf}>
              {searchPdfLabel()}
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
    </DraftResultCard>
  );

  // 대화 안에서는 파일 카드로 보인다(피클 방식): 위는 잘린 미리보기, 아래는 제목·종류·받기 버튼.
  // 미리보기를 누르면 전체 화면으로 크게 본다.
  const fileCard = (
    <div className={style.fileCard}>
      <button
        type="button"
        className={style.fileCardPreview}
        onClick={() => setFullscreen(true)}
        aria-label={`${title} 크게 보기`}
      >
        <div className={style.fileCardPreviewInner} aria-hidden>
          <div className={style.searchPrintTitle}>{printTitle || title}</div>
          {body}
        </div>
      </button>
      <div className={style.fileCardFooter}>
        <span className={style.fileCardBadge} aria-hidden>
          {kindLabel || guessKind(title)}
        </span>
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
      <div className={style.draftActions}>
        {actions}
        <button type="button" className={style.applyBtn} onClick={() => setFullscreen(true)}>
          크게 보기
        </button>
        {showPrint ? (
          <button type="button" className={style.applyBtn} onClick={handlePdf}>
            {searchPdfLabel()}
          </button>
        ) : null}
        {download?.text ? (
          <button
            type="button"
            className={style.applyBtn}
            onClick={() => downloadMarkdown(download.filename, download.text)}
          >
            마크다운 받기
          </button>
        ) : null}
      </div>
      {/* PDF는 화면에 보이지 않는 전체 본문으로 만든다(미리보기는 잘려 있다). */}
      <div className={style.fileCardPrintSource} ref={printRef}>
        <h2 className={style.searchPrintTitle}>{printTitle || title}</h2>
        <div>{body}</div>
      </div>
    </div>
  );

  if (!fullscreen) return wrapList ? <div className={style.reviewList}>{fileCard}</div> : fileCard;
  if (typeof document === "undefined") return card;

  return createPortal(
    <div className={style.searchFsRoot}>
      <button
        type="button"
        className={style.searchFsBackdrop}
        onClick={() => setFullscreen(false)}
        aria-label="닫기"
      />
      <div
        className={style.searchFsPanel}
        role="dialog"
        aria-modal="true"
        aria-label={fullscreenAriaLabel || `${title} 전체 화면`}
      >
        {card}
      </div>
    </div>,
    document.body
  );
};

export default DraftPreviewShell;
