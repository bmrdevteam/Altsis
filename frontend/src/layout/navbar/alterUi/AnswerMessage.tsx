import i18n from "i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import usePrefersReducedMotion from "hooks/usePrefersReducedMotion";
import normalizeAlterMarkdown from "utils/normalizeAlterMarkdown";
import { AlterMarkdown } from "./AlterAssistantBody";
import { formatAlt, tokensToAlts } from "pages/admin/schools/tab/dashboardFormat";
import AnswerSheet from "./AnswerSheet";
import AnswerIcon from "./answerIcons";
import { answerCardMeta, answerLayout, answerShape } from "./answerExport";
import { DraftMenuButton } from "./DraftCardActionRow";
import DraftRichBody from "./DraftRichBody";
import { hasInteractiveFence, looksLikeDocumentHtml } from "./draftPreview";
import MessageActions, { ActionRow, type TMessageAction } from "./MessageActions";
import LiveText from "./LiveText";
import ToneCard from "./ToneCard";
import tone from "./ToneCard.module.scss";
import useAnswerActions from "./useAnswerActions";
import WebDocCard from "./WebDocCard";
import { hasWebDoc, splitWebDocs } from "./webDoc";
import style from "./AnswerActions.module.scss";

type Props = {
  content: string;
  /** 글 위에 놓을 표시(사용자 스킬·학교 맥락). 없으면 이름 줄이 없다. */
  mark?: ReactNode;
  /** 글 앞에 놓을 것(생각 과정) */
  before?: ReactNode;
  /** 글 뒤에 놓을 것(원문 보기·상태 줄) */
  after?: ReactNode;
  time?: string;
  /** 이 답에 쓴 Alt(토큰 단위). 시각 옆에 적는다. */
  altTokens?: number;
  /** 「다시」: 같은 말로 한 번 더 묻는다. 마지막 답에만 있다. */
  onAgain?: () => void;
  /** 이 답에 딸린 카드들. 글과 단추 줄 사이에 놓인다. */
  children?: ReactNode;
  /** 방금 받은 답이면, 쓰는 동안 이미 보인 앞부분과 받은 때. 나머지를 짧게 펼친 뒤 카드와 단추를 보인다. */
  arrived?: { said: string; at: number };
  /** 펼치는 동안 글이 자랄 때마다 */
  onGrow?: () => void;
};

/** 받은 지 이보다 오래된 답은 펼치지 않는다(대화를 떠났다 돌아왔을 때). */
const FRESH_MS = 1500;
/** 이보다 짧게 남은 글은 한 번에 보인다. */
const WORTH_REVEALING = 40;

/**
 * Alter의 답 하나. 글은 상자 없이 그대로 놓고, 웹 문서와 긴 문서는 카드로 놓는다(상자 속 상자를 두지 않는다).
 * 순서는 한 일(회색 한 줄) → 글 → 딸린 카드 → 복사·다시·⋯ 단추 줄이다.
 */
const AnswerMessage = ({ content, mark, before, after, time, altTokens, onAgain, children, arrived, onGrow }: Props) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const stamp = [time, altTokens == null ? "" : `${formatAlt(tokensToAlts(altTokens))} Alt`].filter(Boolean).join(" · ");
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
  // 쓰는 동안 읽던 글은 다 왔다고 카드로 접지 않는다. 대화를 다시 열면 긴 답은 접혀 있다.
  const folded = !hasFence && layout.mode === "card" && !arrived?.said;
  const calm = usePrefersReducedMotion();
  // 이미 보인 글이 끝난 답의 앞부분이 아니면(끝에 고친 답) 이어 붙이지 않고 바로 보인다.
  const seen = !arrived || !content.startsWith(arrived.said) ? content.length : arrived.said.length;
  const [revealing, setRevealing] = useState(() => !!arrived && !calm && !folded && !hasFence && !isDoc && Date.now() - arrived.at < FRESH_MS && content.length - seen >= WORTH_REVEALING);
  const grew = useRef(onGrow);
  grew.current = onGrow;
  const opened = useRef(!revealing);
  useEffect(() => {
    if (!revealing && !opened.current) grew.current?.(); // 다 펼치고 나온 카드와 단추까지 보이게
  }, [revealing]);
  // 접힌 카드와 여러 조각으로 나뉜 답은 한 본문이 없으므로 복사 글을 답 글에서 만든다.
  const { notice, copy, download, print } = useAnswerActions(normalized, bodyRef, !folded && !withDocs);

  const fullBody: ReactNode = revealing ? <LiveText text={content} from={seen} star onDraw={onGrow} onEnd={() => setRevealing(false)} /> : isDoc && !hasFence ? <DraftRichBody content={normalized} /> : <AlterMarkdown content={normalized} raw={isDoc} />;
  const said = notice && notice.tone !== "error" ? notice.text : "";
  const copied = said === i18n.t("alter:ui.copied");

  const startSelecting = () => {
    setSelecting(true);
    const selection = window.getSelection?.();
    if (!bodyRef.current || !selection) return;
    selection.removeAllRanges();
    selection.selectAllChildren(bodyRef.current);
  };

  const shape = answerShape(normalized);
  const items: TMessageAction[] = [{ key: "copy", label: i18n.t(copied ? "alter:ui.copied" : "alter:ui.copy"), icon: <AnswerIcon name="copy" size={18} />, onSelect: () => void copy(), quick: true, done: copied, tile: true }];
  if (!folded && !withDocs) items.push({ key: "select", label: i18n.t("alter:answer.selectText"), icon: <AnswerIcon name="select" size={18} />, onSelect: startSelecting, tile: true });
  if (onAgain) items.push({ key: "again", label: i18n.t("alter:answer.again"), icon: <AnswerIcon name="replay" size={18} />, onSelect: onAgain, quick: true, tile: true });
  if (!hasFence) {
    const files: TMessageAction[] = [];
    if (shape.hasTable) files.push({ key: "xlsx", label: i18n.t("alter:answer.getXlsx"), icon: <AnswerIcon name="grid" size={18} />, onSelect: () => void download("xlsx"), quick: true });
    if (shape.isDocument) {
      files.push({ key: "docx", label: i18n.t("alter:answer.getDocx"), icon: <AnswerIcon name="file" size={18} />, onSelect: () => void download("docx") });
      files.push({ key: "pdf", label: i18n.t("alter:answer.savePdf"), icon: <AnswerIcon name="print" size={18} />, onSelect: folded ? () => setSheet("print") : print });
    }
    if (files.length) files[0].divided = true;
    items.push(...files);
  }

  const texts = withDocs ? segments.flatMap((part) => (part.type === "text" && part.text.trim() ? [part.text] : [])) : folded ? [layout.lead].filter(Boolean) : normalized.trim() ? [normalized] : [];
  const lone = !texts.length && (before || after || mark);
  const plain = (body: ReactNode, first: boolean, last: boolean) => (
    <div className={style.plain}>
      <span className={style.srOnly}>Alter</span>
      {first && mark ? <div className={style.mark}>{mark}</div> : null}
      {first ? before : null}
      {body}
      {last && !revealing ? after : null}
    </div>
  );

  let nth = 0;
  const textPart = (text: string, key: string) => {
    const at = nth;
    nth += 1;
    const drawn = plain(<div ref={at === 0 ? bodyRef : undefined}>{withDocs || folded ? <AlterMarkdown content={text} /> : fullBody}</div>, at === 0, at === texts.length - 1);
    // 길게 누르기는 첫 글 하나에만 붙고 답 전체에 듣는다. 접힌 긴 답은 카드에 있다.
    return at === 0 && !folded ? (
      <MessageActions key={key} still label={i18n.t("alter:answer.name")} items={items} off={selecting}>
        {drawn}
      </MessageActions>
    ) : (
      <div key={key} className={style.answer}>{drawn}</div>
    );
  };

  return (
    <>
      {lone ? <div className={style.answer}>{plain(null, true, true)}</div> : null}
      {withDocs
        ? segments.map((part, i) => (part.type === "doc" ? <WebDocCard key={`doc-${i}`} doc={part.doc} /> : part.text.trim() ? textPart(part.text, `text-${i}`) : null))
        : texts.map((text) => textPart(text, "text"))}
      {folded ? (
        <ToneCard
          tone="document"
          icon="file"
          title={layout.title}
          sub={said ? <span role="status">{said}</span> : answerCardMeta(layout)}
          ariaLabel={layout.title}
          actions={
            <>
              <DraftMenuButton title={layout.title} items={items} />
              <button type="button" className={tone.primary} aria-haspopup="dialog" aria-label={i18n.t("alter:answer.openNamed", { title: layout.title })} onClick={() => setSheet("open")}>
                {i18n.t("alter:answer.open")}
              </button>
            </>
          }
        />
      ) : null}
      {selecting ? (
        <button type="button" className={style.selectDone} onClick={() => setSelecting(false)}>
          {i18n.t("alter:answer.done")}
        </button>
      ) : null}
      {/* 복사는 단추의 체크로 보이고, 파일 만들기와 실패만 글로 알린다. */}
      {notice && !folded && !copied ? (
        <div className={`${style.notice} ${notice.tone === "error" ? style.noticeError : ""}`} role={notice.tone === "error" ? "alert" : "status"}>
          {notice.text}
        </div>
      ) : null}
      {folded && notice?.tone === "error" ? <div className={`${style.notice} ${style.noticeError}`} role="alert">{notice.text}</div> : null}
      {copied && !folded ? <span className={style.srOnly} role="status">{said}</span> : null}
      {revealing ? null : children}
      {texts.length && !folded && !selecting && !revealing ? (
        <ActionRow label={i18n.t("alter:answer.name")} items={items}>
          {stamp ? <span className={style.time}>{stamp}</span> : null}
        </ActionRow>
      ) : null}
      {sheet !== "closed" ? (
        <AnswerSheet title={layout.title} meta={answerCardMeta(layout)} content={normalized} autoPrint={sheet === "print"} onClose={() => setSheet("closed")}>
          {fullBody}
        </AnswerSheet>
      ) : null}
    </>
  );
};

export default AnswerMessage;
