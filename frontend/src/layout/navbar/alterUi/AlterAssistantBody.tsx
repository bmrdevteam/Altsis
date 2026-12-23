import i18n from "i18n";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { MarkdownViewer } from "components/markdown";
import normalizeAlterMarkdown from "utils/normalizeAlterMarkdown";
import AnswerMenu, { type TAnswerMenuItem } from "./AnswerMenu";
import AnswerSheet from "./AnswerSheet";
import AnswerIcon from "./answerIcons";
import { answerCardMeta, answerLayout, answerShape } from "./answerExport";
import DraftPreviewShell from "./DraftPreviewShell";
import DraftRichBody from "./DraftRichBody";
import { hasInteractiveFence, looksLikeDocumentHtml } from "./draftPreview";
import useAnswerActions from "./useAnswerActions";
import WebDocCard from "./WebDocCard";
import { hasWebDoc, splitWebDocs } from "./webDoc";
import style from "../Alter.module.scss";
import answerStyle from "./AnswerActions.module.scss";

type Props = {
  content: string;
  className?: string;
  /** 다 끝난 답: 길게 누르기('…') 메뉴로 복사·받기를 열고, 긴 답은 결과 카드로 접는다. */
  actions?: boolean;
};

/** 길게 누른 것으로 보는 시간과, 그 사이 손가락이 움직여도 되는 거리(넘으면 스크롤로 본다). */
export const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE = 10;
/** 이 위에서 누른 것은 길게 누르기로 보지 않는다(링크·단추를 누르는 손이 메뉴를 열지 않게). */
const INTERACTIVE = "a, button, input, textarea, select, iframe, summary, label, [role='button']";

type TPress = { timer: number; x: number; y: number } | null;

export const AlterAssistantBody = ({ content, className, actions }: Props) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const press = useRef<TPress>(null);
  const touchAt = useRef(0);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const [sheet, setSheet] = useState<"closed" | "open" | "print">("closed");
  const [selecting, setSelecting] = useState(false);

  const normalized = normalizeAlterMarkdown(content);
  // 웹 문서(html·html-app·canvas 블록)는 글에서 떼어 카드로 띄우고, 누를 때만 막힌 창에서 실행한다.
  // 닫히지 않은 블록(아직 쓰는 중)은 글로 두므로, 대화에서 html-app이 저절로 실행되는 길은 없다.
  const segments = splitWebDocs(normalized);
  const withDocs = hasWebDoc(segments);
  const hasFence = withDocs || hasInteractiveFence(normalized);
  const isDoc = !withDocs && looksLikeDocumentHtml(normalized);
  const layout = answerLayout(normalized, isDoc);
  const card = !!actions && !hasFence && layout.mode === "card";
  // 접힌 카드는 본문을 그리지 않으므로 메뉴의 복사는 답 글에서 만든 글로, PDF는 전체 보기를 열어 인쇄한다.
  const { notice, copy, download, print } = useAnswerActions(normalized, bodyRef, !card);

  const clearPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => () => clearPress(), []);

  const openMenu = useCallback((at: { x: number; y: number }) => {
    setMenuAt(at);
  }, []);

  const viewer = (text: string) => (
    <MarkdownViewer
      content={text}
      className={className || style.mdContent}
      escapeRawHtml={!isDoc}
      singleTilde={false}
    />
  );
  const fullBody: ReactNode = isDoc && !hasFence ? <DraftRichBody content={normalized} /> : viewer(normalized);
  const withCards: ReactNode = segments.map((part, i) =>
    part.type === "doc" ? <WebDocCard key={`doc-${i}`} doc={part.doc} /> : <div key={`text-${i}`}>{viewer(part.text)}</div>
  );

  if (!actions) {
    if (!isDoc || hasFence) return <div ref={bodyRef}>{withDocs ? withCards : viewer(normalized)}</div>;
    return (
      <DraftPreviewShell title={i18n.t("alter:answer.responsePreview")} meta={{ label: i18n.t("alter:ui.document"), variant: "neutral" }} source={<pre>{normalized}</pre>}>
        <div ref={bodyRef}>{fullBody}</div>
      </DraftPreviewShell>
    );
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || selecting || menuAt) return;
    touchAt.current = Date.now();
    if ((event.target as Element).closest?.(INTERACTIVE)) return;
    clearPress();
    const { clientX: x, clientY: y } = event;
    press.current = {
      x,
      y,
      timer: window.setTimeout(() => {
        press.current = null;
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(10);
        openMenu({ x, y });
      }, LONG_PRESS_MS),
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (p && Math.hypot(event.clientX - p.x, event.clientY - p.y) > MOVE_TOLERANCE) clearPress();
  };
  // 휴대폰 브라우저는 길게 누르면 제 메뉴(contextmenu)를 띄운다. 터치로 누른 동안에는 그것을 막고 우리 메뉴를 쓴다.
  // 마우스 오른쪽 단추는 그대로 둔다.
  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    if (!selecting && Date.now() - touchAt.current < 1500) event.preventDefault();
  };

  const startSelecting = () => {
    setSelecting(true);
    const root = card ? null : bodyRef.current;
    const selection = typeof window !== "undefined" ? window.getSelection?.() : null;
    if (root && selection) {
      selection.removeAllRanges();
      selection.selectAllChildren(root);
    }
  };

  const shape = answerShape(normalized);
  const items: TAnswerMenuItem[] = [];
  if (card) items.push({ key: "open", label: i18n.t("alter:answer.openFull"), icon: <AnswerIcon name="open" />, onSelect: () => setSheet("open") });
  items.push({ key: "copy", label: i18n.t("alter:ui.copy"), icon: <AnswerIcon name="copy" />, onSelect: () => void copy() });
  if (!card) items.push({ key: "select", label: i18n.t("alter:answer.selectText"), icon: <AnswerIcon name="select" />, onSelect: startSelecting });
  if (!hasFence) {
    const downloads: TAnswerMenuItem[] = [];
    if (shape.hasTable) downloads.push({ key: "xlsx", label: i18n.t("alter:answer.getXlsx"), icon: <AnswerIcon name="grid" />, onSelect: () => void download("xlsx") });
    if (shape.isDocument) {
      downloads.push({ key: "docx", label: i18n.t("alter:answer.getDocx"), icon: <AnswerIcon name="file" />, onSelect: () => void download("docx") });
      downloads.push({ key: "pdf", label: i18n.t("alter:answer.savePdf"), icon: <AnswerIcon name="print" />, onSelect: card ? () => setSheet("print") : print });
    }
    if (downloads.length) downloads[0].divided = true;
    items.push(...downloads);
  }

  const onMore = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    openMenu({ x: rect.right - 240, y: rect.bottom });
  };

  const cardTitle = layout.title;
  const cardMeta = answerCardMeta(layout);

  let main: ReactNode;
  if (withDocs) {
    main = <div ref={bodyRef}>{withCards}</div>;
  } else if (card) {
    main = (
      <>
        {layout.lead ? viewer(layout.lead) : null}
        <button type="button" className={answerStyle.card} onClick={() => setSheet("open")} aria-haspopup="dialog">
          <span className={answerStyle.cardIcon} aria-hidden>
            <AnswerIcon name="file" />
          </span>
          <span className={answerStyle.cardText}>
            <span className={answerStyle.cardTitle}>{cardTitle}</span>
            <span className={answerStyle.cardMeta}>{cardMeta}</span>
          </span>
          <span className={answerStyle.cardChevron} aria-hidden>
            <AnswerIcon name="chevron" />
          </span>
        </button>
      </>
    );
  } else {
    main = <div ref={bodyRef}>{viewer(normalized)}</div>;
  }

  return (
    <div
      className={`${answerStyle.answer} ${selecting ? answerStyle.selecting : ""} ${menuAt ? answerStyle.pressed : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={clearPress}
      onContextMenu={onContextMenu}
    >
      {main}
      <button type="button" className={answerStyle.moreBtn} onClick={onMore} aria-label={i18n.t("alter:answer.menuAria")} aria-haspopup="menu" title={i18n.t("alter:answer.copyDownload")}>
        <AnswerIcon name="more" size={18} />
      </button>
      {selecting ? (
        <div className={answerStyle.selectBar}>
          <span>{i18n.t("alter:answer.selectHint")}</span>
          <button type="button" className={answerStyle.linkBtn} onClick={() => setSelecting(false)}>
            {i18n.t("alter:answer.done")}
          </button>
        </div>
      ) : null}
      {notice ? (
        <div className={`${answerStyle.notice} ${notice.tone === "error" ? answerStyle.noticeError : ""}`} role={notice.tone === "error" ? "alert" : "status"}>
          {notice.text}
        </div>
      ) : null}
      {menuAt ? <AnswerMenu at={menuAt} items={items} onClose={() => setMenuAt(null)} /> : null}
      {sheet !== "closed" ? (
        <AnswerSheet title={cardTitle} meta={cardMeta} content={normalized} autoPrint={sheet === "print"} onClose={() => setSheet("closed")}>
          {fullBody}
        </AnswerSheet>
      ) : null}
    </div>
  );
};

export default AlterAssistantBody;
