/** 홈페이지와 웹앱의 「스타일」 판. 스타일이 커서 판을 열 때만 읽는다. */
import { useMemo } from "react";
import type { TSiteLook, TWornLook } from "components/sitePage/siteLook";
import type { TStyleId } from "./drawSample";
import LookPanel from "./LookPanel";
import LookThumb, { topOf } from "./LookThumb";
import { lookFor, looksOf } from "./siteLooks";
import { skinArt, SKINS, TSkinId } from "./skins";
import style from "./lookPanel.module.scss";

type Props = {
  worn: TWornLook;
  /** 판을 열 때의 글 */
  html: string;
  onTry: (look: TSiteLook | null) => void;
  onPick: (look: TSiteLook) => void;
  onClose: () => void;
};

const SiteLookPanel = ({ worn: { kind, id }, html, onTry, onPick, onClose }: Props) => {
  const top = useMemo(() => topOf(html), [html]);
  // 웹앱의 그림은 앱이 가진 것이다(사용자가 쓴 글이 섞이지 않는다)
  const thumb = (each: TStyleId) =>
    kind === "app" ? (
      <span className={style.thumb} aria-hidden dangerouslySetInnerHTML={{ __html: skinArt(SKINS[each as TSkinId]) }} />
    ) : (
      <LookThumb html={top} look={() => lookFor(kind, each)} />
    );
  return (
    <LookPanel
      ids={looksOf(kind)}
      worn={id as TStyleId | null}
      thumb={thumb}
      onTry={(each) => onTry(each && lookFor(kind, each))}
      onPick={(each) => onPick(lookFor(kind, each))}
      onClose={onClose}
    />
  );
};

export default SiteLookPanel;
