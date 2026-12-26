import i18n from "i18n";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { saveToMine } from "components/drive/SaveToDrive";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { requestCompose } from "layout/navbar/chatUi/composeRequest";
import { useAuthMaybe } from "contexts/authContext";
import AnswerMenu, { type TAnswerMenuItem } from "./AnswerMenu";
import AnswerIcon from "./answerIcons";
import { resolveAlterLibs } from "./alterLibs";
import { copyPlainText, saveBlob } from "./answerExport";
import { sharedAppClient, sharedAppError, sharedAppUrl } from "./sharedAppClient";
import WebDocFrame from "./WebDocFrame";
import WebDocPreview from "./WebDocPreview";
import WebDocStage, { type TWebDocTab } from "./WebDocStage";
import {
  ALTER_COMPOSE_CHANNEL,
  COMPACT_MAX_VIEW,
  canRunWebDoc,
  runSpot,
  isWebDocDismissed,
  setWebDocDismissed,
  sidePlace,
  webDocFileName,
  webDocId,
  webDocVersionLabel,
  type TSidePlace,
  type TWebDoc,
} from "./webDoc";
import style from "./WebDoc.module.scss";

type TMode = "idle" | "inline" | "side";
type TNotice = { tone: "done" | "error"; text: string } | null;

/** 카드를 품은 고정 위치 창(Alter 창). 옆 칸은 이 창 왼쪽에 붙인다. */
const fixedPanel = (el: HTMLElement | null) => {
  let node = el?.parentElement || null;
  while (node && node !== document.body) {
    if (window.getComputedStyle(node).position === "fixed") return node;
    node = node.parentElement;
  }
  return null;
};

const measureSide = (el: HTMLElement | null) => {
  const panel = fixedPanel(el);
  if (!panel) return null;
  const rect = panel.getBoundingClientRect();
  return sidePlace({ left: rect.left, top: rect.top, height: rect.height }, window.innerWidth);
};

/** 옆 칸 자리를 지켜본다. 창 크기가 바뀌어 자리가 없어지면 onLost를 부른다. */
const useSidePlace = (active: boolean, cardRef: RefObject<HTMLElement>, onLost: () => void) => {
  const [place, setPlace] = useState<TSidePlace | null>(null);
  const lost = useRef(onLost);
  lost.current = onLost;
  useLayoutEffect(() => {
    if (!active) {
      setPlace(null);
      return undefined;
    }
    const update = () => {
      const next = measureSide(cardRef.current);
      if (next) setPlace(next);
      else lost.current();
    };
    update();
    window.addEventListener("resize", update);
    const panel = fixedPanel(cardRef.current);
    const observer = panel && typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (panel && observer) observer.observe(panel);
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [active, cardRef]);
  return place;
};

const isCompactView = () => typeof window !== "undefined" && window.innerWidth < COMPACT_MAX_VIEW;

/** 휴대폰 폭인지 지켜본다. 휴대폰에서는 한 줄 카드만 두고 실행은 화면 전체에서 한다(시안 G2·G3). */
const useCompactView = () => {
  const [compact, setCompact] = useState(isCompactView);
  useEffect(() => {
    const update = () => setCompact(isCompactView());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return compact;
};

/**
 * Alter 답 속 웹 문서 카드(시안 F·H, 휴대폰은 시안 G·H2). 이름과 몇 판인지만 적고, 몸통은 미리보기다.
 * 미리보기는 막힌 창에서 한 번 떠 둔 정지 화면이고(WebDocPreview), 실행은 누를 때만 한다.
 * 휴대폰은 카드 안에서, 넓은 PC 화면은 Alter 창 옆 칸에서 돌리고, 전체 화면에서는 실행과 코드를 오간다.
 * 멈추기·닫기는 실행 창을 화면에서 뺀다.
 */
type TCardProps = {
  doc: TWebDoc;
  /** 서버가 저장한 웹 앱 초안(문서 초안 카드)일 때만 학교 안 링크를 만든다. 답 글 속 코드 블록은 링크가 없다. */
  shareable?: boolean;
};

export const WebDocCard = ({ doc, shareable = false }: TCardProps) => {
  const auth = useAuthMaybe();
  const driveEnabled = useDriveEnabled();
  const cardRef = useRef<HTMLDivElement>(null);
  const id = useMemo(() => webDocId(doc), [doc]);
  const [dismissed, setDismissed] = useState(() => isWebDocDismissed(id));
  const [mode, setMode] = useState<TMode>("idle");
  const [stage, setStage] = useState<TWebDocTab | null>(null);
  const [resume, setResume] = useState<TMode>("idle");
  const [runKey, setRunKey] = useState(0);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const [notice, setNotice] = useState<TNotice>(null);
  const timer = useRef<number>();
  const runnable = canRunWebDoc(doc);
  const compact = useCompactView();
  const place = useSidePlace(mode === "side", cardRef, () => setMode(isCompactView() ? "idle" : "inline"));

  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = useCallback((next: TNotice) => {
    window.clearTimeout(timer.current);
    setNotice(next);
    if (next?.tone === "done") timer.current = window.setTimeout(() => setNotice(null), 2500);
  }, []);

  const run = () => {
    setNotice(null);
    setRunKey((k) => k + 1);
    const spot = runSpot(window.innerWidth, measureSide(cardRef.current));
    if (spot === "full") {
      setResume("idle");
      setMode("idle");
      setStage("run");
      return;
    }
    setMode(spot);
  };
  const stop = () => {
    setMode("idle");
    setStage(null);
  };
  const openStage = (tab: TWebDocTab) => {
    setResume(stage ? resume : mode);
    setMode("idle");
    setStage(tab);
  };
  const closeStage = () => {
    setStage(null);
    setRunKey((k) => k + 1);
    const back = resume === "side" && !measureSide(cardRef.current) ? "inline" : resume;
    setMode(back === "inline" && isCompactView() ? "idle" : back);
  };
  const onLeave = () => {
    stop();
    flash({ tone: "error", text: i18n.t("alter:web.leftStopped") });
  };
  const copyCode = async () => {
    const ok = await copyPlainText(doc.source);
    flash(ok ? { tone: "done", text: i18n.t("alter:web.codeCopied") } : { tone: "error", text: i18n.t("alter:web.codeCopyFailed") });
  };
  // 받은 파일은 Altsis 밖에서도 열리도록 라이브러리를 문서 안에 넣어 둔다(alterLibs.ts).
  const htmlFile = async () => new File([await resolveAlterLibs(doc.html)], webDocFileName(doc.title), { type: "text/html;charset=utf-8" });
  const download = async () => {
    saveBlob(await htmlFile(), webDocFileName(doc.title));
    flash({ tone: "done", text: i18n.t("alter:web.htmlDone") });
  };
  const saveToDrive = async () => {
    try {
      const { name } = await saveToMine(await htmlFile());
      flash({ tone: "done", text: i18n.t("alter:web.driveSaved", { name }) });
    } catch (err) {
      ALERT_ERROR(err);
    }
  };
  // 학교 안 링크(2026-12-19 사용자): 같은 학교에 로그인한 사람이 여는 주소를 만들어 복사한다.
  const school = auth?.currentSchool;
  const prefix = auth?.currentUser?.academyId && school?.schoolId ? `/${auth.currentUser.academyId}/${school.schoolId}` : "";
  const canShare = shareable && runnable && !!school?._id && !!prefix;
  const share = async () => {
    try {
      const { _id } = await sharedAppClient.create({ school: String(school?._id || ""), title: doc.title, html: doc.source });
      const ok = await copyPlainText(sharedAppUrl(prefix, _id));
      flash(
        ok
          ? { tone: "done", text: i18n.t("alter:web.linkCopied") }
          : { tone: "error", text: i18n.t("alter:web.linkNotCopied", { url: sharedAppUrl(prefix, _id) }) },
      );
    } catch (err) {
      flash({ tone: "error", text: sharedAppError(err, i18n.t("alter:web.linkFailed")) });
    }
  };
  const askFix = () => {
    requestCompose(ALTER_COMPOSE_CHANNEL, `「${doc.title}」에서 고칠 점: `);
    flash({ tone: "done", text: i18n.t("alter:web.fixNoted") });
  };
  const dismiss = (next: boolean) => {
    if (next) stop();
    setWebDocDismissed(id, next);
    setDismissed(next);
  };

  if (dismissed) {
    return (
      <div className={style.dismissed}>
        <span>{i18n.t("alter:web.dismissed", { title: doc.title })}</span>
        <button type="button" className={style.linkBtn} onClick={() => dismiss(false)}>
          {i18n.t("alter:web.showAgain")}
        </button>
      </div>
    );
  }

  const items: TAnswerMenuItem[] = [];
  if (runnable) items.push({ key: "full", label: i18n.t("alter:web.openFull"), icon: <AnswerIcon name="fullscreen" />, onSelect: () => openStage("run") });
  items.push({ key: "code", label: i18n.t("alter:web.viewCode"), icon: <AnswerIcon name="code" />, onSelect: () => openStage("code") });
  items.push({ key: "copy", label: i18n.t("alter:web.copyCode"), icon: <AnswerIcon name="copy" />, onSelect: () => void copyCode() });
  items.push({ key: "download", label: i18n.t("alter:web.getHtmlFile"), icon: <AnswerIcon name="download" />, onSelect: () => void download() });
  if (shareable && driveEnabled) items.push({ key: "drive", label: i18n.t("boards:drive.save.go"), icon: <AnswerIcon name="file" />, onSelect: () => void saveToDrive() });
  if (canShare) items.push({ key: "share", label: i18n.t("alter:web.copyLink"), icon: <AnswerIcon name="link" />, onSelect: () => void share() });
  items.push({ key: "fix", label: i18n.t("alter:draftMenu.revise"), icon: <AnswerIcon name="edit" />, onSelect: askFix });
  items.push({ key: "dismiss", label: i18n.t("alter:web.discard"), icon: <AnswerIcon name="trash" />, onSelect: () => dismiss(true), divided: true, danger: true });

  const onMore = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenuAt({ x: rect.right - 240, y: rect.bottom });
  };

  // 고친 웹 문서는 같은 문서의 새 판으로 보인다(이름이 같고, 저장한 내용도 이어진다: webDocStorage.ts).
  // 글자 수·실행 여부·막힌 창 안내 같은 설명 줄은 두지 않는다(2026-12-19 사용자: 설명이 너무 많음, 시안 H).
  const version = webDocVersionLabel(doc);
  const meta = !runnable ? [version, i18n.t("alter:web.tooBig")].filter(Boolean).join(" · ") : mode === "idle" ? version : i18n.t("alter:web.running");
  const moreBtn = (
    <button type="button" className={`${style.btn} ${style.square} ${style.more}`} onClick={onMore} aria-label={i18n.t("alter:answer.namedMenu", { title: doc.title })} aria-haspopup="menu" title={i18n.t("alter:web.more")}>
      <AnswerIcon name="more" size={18} />
    </button>
  );

  const stageView = stage ? (
    <WebDocStage
      doc={doc}
      variant="full"
      tab={stage}
      onTab={setStage}
      runKey={runKey}
      onRerun={() => setRunKey((k) => k + 1)}
      onCopyCode={() => void copyCode()}
      onDownload={() => void download()}
      onLeave={onLeave}
      onClose={closeStage}
    />
  ) : null;
  const menu = menuAt ? <AnswerMenu at={menuAt} items={items} title={doc.title} onClose={() => setMenuAt(null)} /> : null;
  const noticeLine = notice ? (
    <div className={`${style.notice} ${notice.tone === "error" ? style.noticeError : ""}`} role={notice.tone === "error" ? "alert" : "status"}>
      {notice.text}
    </div>
  ) : null;

  // 휴대폰: 대화에는 한 줄 카드만(겹 하나). 실행하면 화면 전체에서 돈다(시안 G2·G3).
  if (compact) {
    return (
      <div ref={cardRef} className={`${style.card} ${style.compact}`}>
        <div className={style.head}>
          <WebDocPreview doc={doc} variant="thumb" />
          <span className={style.text}>
            <span className={style.title}>{doc.title}</span>
            {meta ? <span className={style.meta}>{meta}</span> : null}
          </span>
          <button type="button" className={`${style.btn} ${style.primary} ${style.runBtn}`} onClick={runnable ? run : () => openStage("code")}>
            <AnswerIcon name={runnable ? "play" : "code"} size={16} />
            {runnable ? i18n.t("alter:web.run") : i18n.t("alter:web.code")}
          </button>
          {moreBtn}
        </div>
        {noticeLine}
        {menu}
        {stageView}
      </div>
    );
  }

  return (
    <div ref={cardRef} className={`${style.card} ${mode === "inline" ? "" : style.narrow}`}>
      <div className={style.head}>
        <span className={style.icon} aria-hidden>
          <AnswerIcon name="web" />
        </span>
        <span className={style.text}>
          <span className={style.title}>{doc.title}</span>
          {meta ? <span className={style.meta}>{meta}</span> : null}
        </span>
        {moreBtn}
      </div>
      {!runnable ? (
        <>
          <div className={style.placeholder}>{i18n.t("alter:web.over300")}</div>
          <div className={style.actions}>
            <button type="button" className={`${style.btn} ${style.primary}`} onClick={() => openStage("code")}>
              <AnswerIcon name="code" size={18} />
              {i18n.t("alter:web.viewCode")}
            </button>
          </div>
        </>
      ) : mode === "idle" ? (
        // 미리보기 어디를 눌러도 실행된다. 단추는 키보드·화면 읽기 프로그램을 위한 것(미리보기 창은 누름을 받지 않는다).
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <div className={style.previewBtn} onClick={run}>
          <WebDocPreview doc={doc} variant="card" />
          <button type="button" className={style.runPill}>
            <AnswerIcon name="play" size={16} />
            {i18n.t("alter:web.run")}
          </button>
        </div>
      ) : (
        <>
          {mode === "inline" ? (
            <WebDocFrame key={runKey} doc={doc} className={style.inlineFrame} onLeave={onLeave} />
          ) : (
            <div className={style.placeholder}>{i18n.t("alter:web.runningAside")}</div>
          )}
          <div className={style.actions}>
            {mode === "inline" ? (
              <button type="button" className={style.btn} onClick={() => openStage("run")}>
                <AnswerIcon name="fullscreen" size={18} />
                {i18n.t("alter:web.fullscreen")}
              </button>
            ) : null}
            <button type="button" className={style.btn} onClick={stop}>
              <AnswerIcon name="stop" size={18} />
              {i18n.t("alter:web.stop")}
            </button>
          </div>
        </>
      )}
      {noticeLine}
      {menu}
      {mode === "side" && place ? (
        <WebDocStage
          doc={doc}
          variant="side"
          tab="run"
          onTab={(tab) => (tab === "code" ? openStage("code") : undefined)}
          runKey={runKey}
          onRerun={() => setRunKey((k) => k + 1)}
          onCopyCode={() => void copyCode()}
          onDownload={() => void download()}
          onLeave={onLeave}
          onClose={stop}
          onExpand={() => openStage("run")}
          place={place}
        />
      ) : null}
      {stageView}
    </div>
  );
};

export default WebDocCard;
