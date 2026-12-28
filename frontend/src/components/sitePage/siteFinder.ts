import { HtmlOp } from "./ieum/ops";
import { replaceOps, siteMarks, siteMatches, TSiteMatch } from "./siteFind";
import { TSiteSource } from "./siteSource";

type Options = {
  frame: Window;
  site: TSiteSource;
  settle: () => void;
  /** 찾은 것이 다른 쪽에 있으면 그 쪽을 펼친다 */
  reach: (element: Element | null) => void;
  replace: (ops: HtmlOp[]) => boolean;
};

/** 고치는 화면의 찾아 바꾸기 */
export const siteFinder = ({ frame, site, settle, reach, replace }: Options) => {
  const marks = siteMarks(frame);
  let matches: TSiteMatch[] = [];
  return {
    /** 다시 찾아 칠하고 찾은 수를 준다 */
    look: (query: string, at: number): number => {
      const { body } = frame.document;
      // 글을 치는 동안에는 조각을 합치지 않는다. 치던 자리를 잃는다.
      if (!body.querySelector("[contenteditable]")) body.normalize();
      matches = siteMatches(frame.document, query);
      marks.paint(matches, Math.min(at, matches.length - 1));
      return matches.length;
    },
    /** 찾은 것 하나를 화면에 보인다 */
    go: (at: number) => {
      const match = matches[at];
      if (!match) return;
      reach(match[0].node.parentElement);
      marks.reveal(match);
      marks.paint(matches, at);
    },
    /** 하나(at)나 모두("all")를 바꾼다 */
    put: (query: string, at: number | "all", to: string): boolean => {
      settle();
      frame.document.body.normalize();
      matches = siteMatches(frame.document, query);
      const ops = replaceOps(site.map(), at === "all" ? matches : matches.slice(at, at + 1), to);
      return ops.length > 0 && replace(ops);
    },
    stop: () => {
      matches = [];
      marks.paint([], 0);
    },
  };
};
