import { atDocStart, siteDocCsp, withCsp } from "components/markdown/canvas/sandboxCsp";
import { instrumentForPreview } from "./ieum/instrument";
import { compileOps, HtmlOp } from "./ieum/ops";
import { buildParseMap, ElementEntry } from "./ieum/parseMap";
import { applyPatches, invertPatches } from "./ieum/patch";
import { shortImages } from "./siteImages";
import { cleanSite, tidySite } from "./sitePage";

/** 되돌릴 자리: 그때의 글과 고르고 있던 요소의 자리 */
type TStep = { text: string; path: string | null };

const MAX_STEPS = 100;

/** 고치는 동안에는 끼운 영상·지도가 누르는 것을 가져가지 않게 한다. 그래야 그 칸을 골라 옮기고 지운다. */
const EDIT_STYLE = "<style>iframe { pointer-events: none; }</style>";

/**
 * 고치고 있는 홈페이지의 글(HTML)과 되돌리기. 글이 원본이고, 화면은 이 글을 그린 것이다.
 * 고치기는 모두 작업(HtmlOp) 묶음으로 들어와 글의 그 자리만 바꾼다. 그래서 손대지 않은 곳은 글자 그대로 남는다.
 */
export const openSource = (html: string) => {
  const images = shortImages();
  let text = images.shorten(tidySite(html));
  let map = buildParseMap(text, 0);
  const past: TStep[] = [];
  const future: TStep[] = [];

  const put = (next: string) => {
    text = next;
    map = buildParseMap(next, map.version + 1, map);
  };
  const change = (next: string, path: string | null) => {
    past.push({ text, path });
    if (past.length > MAX_STEPS) past.shift();
    future.length = 0;
    put(next);
  };
  const travel = (from: TStep[], to: TStep[], path: string | null): TStep | null => {
    const step = from.pop();
    if (!step) return null;
    to.push({ text, path });
    put(step.text);
    return step;
  };

  return {
    text: () => text,
    map: () => map,
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    /** 고치는 iframe에 그릴 문서. 요소마다 번호가 붙고, 스크립트는 멈춰 있다. */
    page: () => withCsp(atDocStart(cleanSite(instrumentForPreview(text, map)), EDIT_STYLE), siteDocCsp()),
    /** 고친 자리(글에서의 시작 위치)를 준다. 할 수 없는 작업이거나 달라지는 것이 없으면 null. */
    run: (ops: HtmlOp[], path: string | null): number | null => {
      const { patches, errors } = compileOps(text, map, ops);
      if (errors.length) {
        console.error("SITE_OPS", errors);
        return null;
      }
      const next = applyPatches(text, patches);
      if (next === text) return null;
      const widest = invertPatches(text, patches).reduce((best, patch) => (patch.to - patch.from > best.to - best.from ? patch : best));
      change(next, path);
      return widest.from + /^\s*/.exec(next.slice(widest.from, widest.to))![0].length;
    },
    /** 작업 묶음을 차례로 했을 때의 글. 문서는 그대로다. */
    preview: (batches: HtmlOp[][]): string =>
      batches.reduce(
        (now, ops) => {
          const { patches, errors } = compileOps(now.text, now.map, ops);
          if (errors.length) return now;
          const next = applyPatches(now.text, patches);
          return { text: next, map: buildParseMap(next, 0, now.map) };
        },
        { text, map },
      ).text,
    undo: (path: string | null) => travel(past, future, path),
    redo: (path: string | null) => travel(future, past, path),
    /** 코드로 고친 문서로 바꾼다 */
    replace: (next: string) => {
      const cleaned = images.shorten(tidySite(next));
      if (cleaned !== text) change(cleaned, null);
    },
    /** id로 찾은 요소의 번호 */
    sidOf: (id: string | null): number | undefined =>
      id === null ? undefined : map.elements.find(({ startTag }) => text.slice(...startTag).includes(` id="${id}"`))?.sid,
    entryAt: (path: string | null): ElementEntry | undefined => map.elements.find((entry) => entry.path === path),
    /** 그림을 원래 주소로 돌려놓은 글 */
    full: images.full,
    shorten: images.shorten,
    dispose: images.dispose,
  };
};

export type TSiteSource = ReturnType<typeof openSource>;
