import i18n from "i18n";
import { useEffect, useMemo, useRef } from "react";
import { useAlterLibs } from "./alterLibs";
import { WEB_DOC_ALLOW, WEB_DOC_SANDBOX, canRunWebDoc, lockDownHtml, type TWebDoc } from "./webDoc";
import { readWebDocStore, saveWebDocStore, storeFromMessage, webDocStoreKey, withStorageBridge } from "./webDocStorage";

type Props = {
  doc: TWebDoc;
  className?: string;
  /**
   * 문서가 처음 뜬 뒤 다른 주소로 옮겨 가려 하면 부른다(링크·location 바꾸기).
   * 부르는 쪽은 창을 멈춰 없앤다. sandbox·CSP로 막지 못하는 유일한 길이라 따로 지킨다.
   */
  onLeave?: () => void;
};

/**
 * Alter 웹 문서를 실행하는 유일한 창. 웹 문서 실행 창은 이 부품으로만 만든다.
 * - sandbox="allow-scripts"만: 학교 화면과 다른 출처라 로그인·저장소·자료에 닿지 않는다.
 * - 문서 맨 앞 CSP: 바깥 통신·외부 파일을 막는다.
 * - 기기 기능(카메라·위치·클립보드 등)은 allow로 끈다.
 * - 저장소는 다리로만: 문서가 보낸 저장 내용을 문서 이름별 칸에 글자로 둔다(webDocStorage.ts).
 * - Altsis 라이브러리(<script data-alter-lib>)는 문서 안에 넣어서 돌린다(alterLibs.ts). 넣는 동안은 창을 그리지 않는다.
 * 멈추기는 이 부품을 화면에서 빼는 것이다(빼면 안의 스크립트도 끝난다).
 */
export const WebDocFrame = ({ doc, className, onLeave }: Props) => {
  const storeKey = webDocStoreKey(doc.title);
  // 막힌 창은 저장소를 못 쓴다. 저장소 다리(webDocStorage.ts)가 메모리 저장소를 끼우고, 바뀐 내용은 이 창이 받아 둔다.
  const html = useAlterLibs(doc.html);
  const srcDoc = useMemo(() => (html === null ? "" : lockDownHtml(withStorageBridge(html, readWebDocStore(storeKey)))), [html, storeKey]);
  const loads = useRef(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const items = storeFromMessage(event.data);
      if (items) saveWebDocStore(storeKey, items);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [storeKey]);
  if (!canRunWebDoc(doc) || html === null) return null;
  return (
    <iframe
      ref={frameRef}
      className={className}
      title={i18n.t("alter:web.frameTitle", { title: doc.title })}
      srcDoc={srcDoc}
      sandbox={WEB_DOC_SANDBOX}
      allow={WEB_DOC_ALLOW}
      referrerPolicy="no-referrer"
      onLoad={() => {
        loads.current += 1;
        if (loads.current > 1) onLeave?.();
      }}
    />
  );
};

export default WebDocFrame;
