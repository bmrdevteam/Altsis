import { useEffect, useRef, useState } from "react";
import FindBox from "components/editorRibbon/FindBox";
import type { TSiteEngine } from "./siteEngine";
import { countIn } from "./siteFind";
import type { TSiteState } from "./siteState";

type Props = { engine: () => TSiteEngine | null; /** 문서가 바뀌면 다시 찾는다 */ state: TSiteState | null; onClose: () => void };

/** 홈페이지의 찾기·바꾸기. 모든 쪽에서 찾고, 다른 쪽에 있으면 그 쪽을 펼친다. */
const SiteFind = ({ engine, state, onClose }: Props) => {
  const [query, setQuery] = useState("");
  const [to, setTo] = useState("");
  const [at, setAt] = useState(0);
  const [total, setTotal] = useState(0);
  const latest = useRef(engine);
  latest.current = engine;

  useEffect(() => setTotal(latest.current()?.finder.look(query, at) ?? 0), [query, at, state]);
  useEffect(() => () => latest.current()?.finder.stop(), []);

  const now = Math.min(at, Math.max(0, total - 1));
  const go = (next: number, found = total) => {
    if (!found) return;
    const place = (next + found) % found;
    setAt(place);
    engine()?.finder.go(place);
  };
  const type = (next: string) => {
    setQuery(next);
    const found = engine()?.finder.look(next, 0) ?? 0;
    setTotal(found);
    setAt(0);
    go(0, found);
  };
  const replaceOne = () => {
    if (!engine()?.finder.put(query, now, to)) return go(now + 1);
    const next = now + countIn(to, query);
    go(next, engine()?.finder.look(query, next) ?? 0);
  };

  return (
    <FindBox
      query={query}
      to={to}
      total={total}
      at={now}
      onQuery={type}
      onTo={setTo}
      onStep={(step) => go(now + step)}
      onReplace={replaceOne}
      onAll={() => engine()?.finder.put(query, "all", to)}
      onClose={onClose}
    />
  );
};

export default SiteFind;
