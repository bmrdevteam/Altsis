/** 문서(가정통신문 등)의 「스타일」 판. 고르면 갈아입힌 글을 넘긴다. 판을 열 때만 읽는다. */
import { useState } from "react";
import MarkdownWysiwygView from "components/markdown/MarkdownWysiwygView";
import LookPanel from "./LookPanel";
import { LOOK_IDS, LOOKS, TLookId } from "./looks";
import { dressDoc } from "./render/docDress";
import style from "./lookPanel.module.scss";

type Props = {
  worn: TLookId;
  content: string;
  /** 갈아입힌 글. 벗으면 둘 다 null */
  onTry: (id: TLookId | null, text: string | null) => void;
  onPick: (text: string) => void;
  onClose: () => void;
};

/** 작은 그림에는 문서 위쪽만 그린다 */
const TOP_BLOCKS = 9;
const quiet = (node: HTMLElement | null) => node?.setAttribute("inert", "");

const DocLookPanel = ({ worn, content, onTry, onPick, onClose }: Props) => {
  const [top] = useState(() => {
    const short = content
      .split(/\n{2,}/)
      .slice(0, TOP_BLOCKS)
      .join("\n\n");
    return Object.fromEntries(LOOK_IDS.map((id) => [id, id === worn ? short : dressDoc(short, LOOKS[worn], LOOKS[id])]));
  });
  const dress = (id: TLookId) => dressDoc(content, LOOKS[worn], LOOKS[id]);
  return (
    <LookPanel
      ids={LOOK_IDS}
      worn={worn}
      thumb={(id) => (
        <span className={`${style.thumb} ${style.page}`} aria-hidden ref={quiet}>
          <MarkdownWysiwygView content={top[id]} className={style.sheet} />
        </span>
      )}
      onTry={(id) => onTry(id, id && dress(id))}
      onPick={(id) => onPick(dress(id))}
      onClose={onClose}
    />
  );
};

export default DocLookPanel;
