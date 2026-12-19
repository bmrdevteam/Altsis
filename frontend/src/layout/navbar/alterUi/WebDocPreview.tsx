import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useAlterLibs } from "./alterLibs";
import AnswerIcon from "./answerIcons";
import { WEB_DOC_ALLOW, WEB_DOC_SANDBOX, canRunWebDoc, webDocId, type TWebDoc } from "./webDoc";
import {
  PREVIEW_HEIGHT,
  PREVIEW_TIMEOUT_MS,
  PREVIEW_WIDTH,
  previewFromMessage,
  previewSrcDoc,
  readPreview,
  savePreview,
  takePreviewTurn,
  withPreviewCapture,
} from "./webDocPreview";
import { readWebDocStore, webDocStoreKey, withStorageBridge } from "./webDocStorage";
import style from "./WebDoc.module.scss";

/** 상자가 화면에 보이기 시작하면 true. 지켜볼 수 없는 곳(테스트 등)에서는 바로 true. */
const useSeen = (ref: RefObject<HTMLElement>, active: boolean) => {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!active || seen) return undefined;
    if (typeof IntersectionObserver === "undefined" || !ref.current) {
      setSeen(true);
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [active, seen, ref]);
  return seen;
};

/** 상자 폭에 맞춘 줄임 비율. */
const useScale = (ref: RefObject<HTMLElement>) => {
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => setScale(el.clientWidth / PREVIEW_WIDTH);
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return scale;
};

type Props = {
  doc: TWebDoc;
  /** card: PC 카드 몸통(H1), thumb: 휴대폰 한 줄 카드의 작은 그림(H2) */
  variant: "card" | "thumb";
};

/**
 * 웹 문서 미리보기(시안 H1·H2). 저장해 둔 모습이 없으면 보일 때 한 번 막힌 창에서 돌려 뜬다(webDocPreview.ts).
 * 보이는 미리보기는 아무 권한 없는 창이라 스크립트가 돌지 않고, 누르기·포커스도 받지 않는다.
 */
export const WebDocPreview = ({ doc, variant }: Props) => {
  const boxRef = useRef<HTMLSpanElement>(null);
  const runnerRef = useRef<HTMLIFrameElement>(null);
  const id = useMemo(() => webDocId(doc), [doc]);
  const [shot, setShot] = useState<string | null>(() => readPreview(id));
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<(() => void) | null>(null);
  const wanted = !shot && !failed && canRunWebDoc(doc);
  const seen = useSeen(boxRef, wanted);
  const scale = useScale(boxRef);

  useEffect(() => {
    if (!wanted || !seen) return undefined;
    let mine: (() => void) | null = null;
    const cancel = takePreviewTurn((finish) => {
      mine = finish;
      setDone(() => finish);
    });
    return () => {
      cancel();
      mine?.();
    };
  }, [wanted, seen]);

  // 이미 떠 둔 모습이 있으면 라이브러리 파일을 읽지 않는다.
  const html = useAlterLibs(wanted ? doc.html : "");
  const running = !!done && wanted && html !== null;
  const runnerDoc = useMemo(
    () => (running && html !== null ? withPreviewCapture(withStorageBridge(html, readWebDocStore(webDocStoreKey(doc.title)))) : ""),
    [running, html, doc.title],
  );

  useEffect(() => {
    if (!running || !done) return undefined;
    const end = (next: string) => {
      if (next) {
        savePreview(id, next);
        setShot(next);
      } else setFailed(true);
      setDone(null);
      done();
    };
    const onMessage = (event: MessageEvent) => {
      if (!runnerRef.current || event.source !== runnerRef.current.contentWindow) return;
      const next = previewFromMessage(event.data);
      if (next !== undefined) end(next);
    };
    window.addEventListener("message", onMessage);
    const timer = window.setTimeout(() => end(""), PREVIEW_TIMEOUT_MS);
    // 뜨는 창은 포커스를 가져가지 못하게 한다(앱이 스스로 입력칸에 포커스를 줘도 학교 화면 입력이 끊기지 않게).
    runnerRef.current?.setAttribute("inert", "");
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, [running, done, id]);

  const frameStyle: CSSProperties = {
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    transform: `scale(${scale || 0.01})`,
  };
  return (
    <span ref={boxRef} className={variant === "thumb" ? style.thumb : style.preview} aria-hidden>
      {shot ? (
        <iframe className={style.previewFrame} style={frameStyle} title="" tabIndex={-1} sandbox="" srcDoc={previewSrcDoc(shot)} referrerPolicy="no-referrer" />
      ) : (
        <span className={style.previewEmpty}>
          <AnswerIcon name="web" size={variant === "thumb" ? 20 : 28} />
        </span>
      )}
      {running ? (
        <iframe
          ref={runnerRef}
          className={`${style.previewFrame} ${style.previewRunner}`}
          style={frameStyle}
          title=""
          tabIndex={-1}
          srcDoc={runnerDoc}
          sandbox={WEB_DOC_SANDBOX}
          allow={WEB_DOC_ALLOW}
          referrerPolicy="no-referrer"
        />
      ) : null}
    </span>
  );
};

export default WebDocPreview;
