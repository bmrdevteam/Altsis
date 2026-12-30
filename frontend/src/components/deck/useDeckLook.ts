import { useMemo, useRef, useState } from "react";
import type { TDeckLookId } from "components/samples/deckLooks";
import { wornDeckLook } from "components/samples/docWorn";
import type { TSlide } from "./deckBundle";

/** 쪽에 쓰인 색들. 고치지 않은 쪽은 다시 읽지 않는다 */
const known = new WeakMap<TSlide, string>();
const colorsOf = (slide: TSlide): string => {
  const found = known.get(slide) ?? (JSON.stringify(slide).match(/#[0-9a-f]{6}\b/gi) ?? []).join(" ");
  known.set(slide, found);
  return found;
};

/** 발표가 입은 스타일과 「스타일」 판 */
const useDeckLook = (slides: readonly TSlide[]) => {
  const [open, setOpen] = useState(false);
  const [trying, setTrying] = useState<TDeckLookId | null>(null);
  const kept = useRef<TDeckLookId | null>(null);
  const seen = useMemo(() => wornDeckLook(slides.map(colorsOf).join(" ")), [slides]);
  // 입혀 보는 동안에는 입고 있던 이름을 보인다
  if (!trying) kept.current = seen;
  const worn = kept.current;
  return {
    worn,
    open: open && !!worn,
    trying,
    setTrying,
    toggle: () => setOpen((on) => !on),
    close: () => setOpen(false),
  };
};

export default useDeckLook;
