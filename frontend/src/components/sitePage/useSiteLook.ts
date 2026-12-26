import { RefObject, useRef, useState } from "react";
import { TSiteEngine } from "./siteEngine";
import { dressSite, TSiteLook, wearLook } from "./siteLook";
import { TSiteSource } from "./siteSource";

type Props = {
  frame: RefObject<HTMLIFrameElement | null>;
  engine: RefObject<TSiteEngine | null>;
  site: TSiteSource;
};

/** 「스타일」 판: 화면에만 입혀 보기와 갈아입히기 */
const useSiteLook = ({ frame, engine, site }: Props) => {
  /** 판을 열 때의 글. 작은 그림들이 이 글을 그린다 */
  const [shown, setShown] = useState<string | null>(null);
  const [trying, setTrying] = useState<string | null>(null);
  const undress = useRef<(() => void) | null>(null);

  const tryLook = (look: TSiteLook | null) => {
    undress.current?.();
    undress.current = null;
    setTrying(look?.id ?? null);
    const doc = frame.current?.contentDocument;
    if (!look || !doc || !engine.current) return;
    engine.current.settle();
    undress.current = wearLook(doc, look);
  };
  const setLook = (look: TSiteLook) => {
    tryLook(null);
    engine.current?.settle();
    engine.current?.rewrite(dressSite(site.text(), look));
  };
  const close = () => {
    tryLook(null);
    setShown(null);
  };
  const toggle = () => {
    if (shown !== null) return close();
    engine.current?.settle();
    setShown(site.text());
  };
  return { shown, trying, tryLook, setLook, toggle, close };
};

export default useSiteLook;
