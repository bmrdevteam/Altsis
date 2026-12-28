import i18n from "i18n";
import { ReactNode, useCallback, useRef, useState } from "react";
import { printArea } from "utils/printArea";
import { copyAnswer } from "./answerExport";
import { AGENT_LOOK, type TCardLook } from "./cardTone";
import { buildDraftMenu, DraftMenuButton, DraftPrimaryButton } from "./DraftCardActionRow";
import { draftCardLabel, useDraftCardActions } from "./draftCardActions";
import { blockText, downloadMarkdown } from "./draftPreview";
import DraftRows, { type TDraftRow } from "./DraftRows";
import { fullscreenToggleLabel, sourceToggleLabel } from "./draftUi";
import DraftView from "./DraftView";
import { useSideView } from "./sideView";
import ToneCard from "./ToneCard";
import tone from "./ToneCard.module.scss";
import style from "../Alter.module.scss";
import own from "./DraftView.module.scss";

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
  /** 이름 줄 아래의 글 한 줄(점검 총평, 일부만 보인다는 알림) */
  summary?: ReactNode;
  /** 초안 종류가 정한 넣기 단추. 대화가 카드에 주된 일을 내려 주면 그것이 대신한다. */
  actions?: ReactNode;
  /** ⋯ 메뉴에 더할 받기 항목(표 CSV 등) */
  menu?: Array<{ key: string; label: string; onSelect: () => void }>;
  /** 넣기 전에 채울 것(예: 비워 둔 칸) 한 줄 */
  checkNote?: string;
  /** 확인할 것들. 카드에는 몇 가지인지만 보이고, 내용을 열면 맨 위에 모여 있다. */
  checks?: string[];
  /** 있으면 연 내용이 줄로 보인다(학생·칸·쪽). 없으면 children을 보인다. */
  rows?: TDraftRow[];
  /** 대화에서 바로 봐야 하는 결과(검색 표·그래프)만 카드 안에 미리보기를 둔다. */
  preview?: boolean;
  /** 연 내용과 PDF의 본문 */
  children: ReactNode | ((ctx: DraftPreviewContext) => ReactNode);
  source?: ReactNode;
  sourceCloseLabel?: string;
  printTitle?: string;
  onPrint?: (root: HTMLElement | null) => void | Promise<void>;
  showPrint?: boolean;
  fullscreenAriaLabel?: string;
  /** 마크다운으로도 받을 수 있는 결과물이면 파일 이름과 본문 */
  download?: { filename: string; text: string };
};

/**
 * 초안 카드 한 장: 머리 한 줄에 [그림 · 이름 · ⋯ · 넣기]만 있다. 누르면 내용이 옆(좁은 화면은 전체)에 열린다.
 * 넣고 나면 같은 자리에서 「넣었어요」와 되돌리기로 바뀐다. 모든 초안 종류가 이 카드를 쓰므로 단추의 자리와 ⋯ 메뉴의 순서가 늘 같다.
 */
const DraftPreviewShell = ({
  title,
  look = AGENT_LOOK,
  meta = [],
  summary,
  actions,
  menu,
  checkNote,
  checks = [],
  rows,
  preview,
  children,
  source,
  sourceCloseLabel,
  printTitle,
  onPrint,
  showPrint = true,
  fullscreenAriaLabel,
  download,
}: Props) => {
  const { host, open: fullscreen, setOpen: setFullscreen } = useSideView();
  const [sourceOpen, setSourceOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const printRef = useRef<HTMLDivElement>(null);
  const card = useDraftCardActions();
  const hasSource = source != null && source !== false;

  const close = useCallback(() => setFullscreen(false), [setFullscreen]);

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
  const toCheck = checks.length ? i18n.t("alter:draft.toCheck", { n: checks.length }) : "";
  const info = card.done ? card.done.text : [...meta, toCheck].filter(Boolean).join(" · ");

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

  const undo = card.done?.onUndo ? (
    <button type="button" className={tone.soft} onClick={card.done.onUndo}>
      {draftCardLabel("undo")}
    </button>
  ) : null;
  const sub = copied ? <span role="status">{copied}</span> : info;

  return (
    <>
      <ToneCard
        {...look}
        icon={card.done ? "check" : look.icon}
        title={title}
        sub={sub}
        ariaLabel={title}
        open={{ label: i18n.t("alter:draftMenu.fullNamed", { title }), onOpen: () => setFullscreen(!fullscreen) }}
        actions={
          <>
            <DraftMenuButton title={title} items={menuItems} />
            {card.done ? undo : primary}
          </>
        }
      >
        {summary && !card.done ? <p className={tone.note}>{summary}</p> : null}
        {checkNote && !card.done ? <p className={`${tone.note} ${tone.need}`}>{checkNote}</p> : null}
        {preview && !card.done ? (
          // 같은 일을 하는 단추가 머리에 있어 키보드는 그것을 쓴다.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div className={own.preview} onClick={() => setFullscreen(true)}>
            <div className={own.previewInner} aria-hidden>
              {typeof children === "function" ? children({ fullscreen: false, sourceOpen: false }) : children}
            </div>
          </div>
        ) : null}
        {/* PDF와 복사는 화면에 보이지 않는 전체 본문으로 만든다. */}
        <div className={style.fileCardPrintSource} ref={printRef}>
          <h2 className={style.searchPrintTitle}>{printTitle || title}</h2>
          <div>{typeof children === "function" ? children({ fullscreen: false, sourceOpen: false }) : children}</div>
        </div>
      </ToneCard>
      {fullscreen ? (
        <DraftView
          host={host}
          look={look}
          title={title}
          info={copied || info}
          ariaLabel={fullscreenAriaLabel || i18n.t("alter:draft.fullscreen", { title })}
          closeLabel={fullscreenToggleLabel(true)}
          onClose={close}
          actions={
            <>
              {hasSource && sourceOpen ? (
                <button type="button" className={tone.soft} onClick={() => setSourceOpen(false)}>
                  {sourceCloseLabel || sourceToggleLabel(true)}
                </button>
              ) : null}
              <DraftMenuButton title={title} items={menuItems} />
              {card.done ? undo : primary}
            </>
          }
        >
          {summary ? <p className={tone.note}>{summary}</p> : null}
          {checkNote ? <p className={`${tone.note} ${tone.need}`}>{checkNote}</p> : null}
          {checks.length ? (
            <div className={own.checks}>
              <strong>{toCheck}</strong>
              <ul>
                {checks.map((one, at) => (
                  <li key={at}>{one}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {sourceOpen && hasSource ? <div className={style.searchSql}>{source}</div> : null}
          {rows ? <DraftRows rows={rows} /> : <div className={`${style.draftPreviewBody} ${style.draftPreviewBodyTall}`}>{body}</div>}
        </DraftView>
      ) : null}
    </>
  );
};

export default DraftPreviewShell;
