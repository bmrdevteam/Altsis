/** 쓰고 있는 문서·시트·발표가 어느 스타일인지. 파일에는 표시를 남길 수 없어 쓰인 색으로 알아본다. */
import { DECK_LOOK_IDS, DECK_LOOKS, TDeckLookId } from "./deckLooks";
import { LOOK_IDS, LOOKS, TLook, TLookId } from "./looks";

const ENOUGH = 3;
const WHITE = "#ffffff";

export const hexOf = (text: string): string =>
  text.replace(/rgb\((\d+), ?(\d+), ?(\d+)\)/g, (_all, ...rgb) => `#${rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`);

type TPalette<Id> = Pick<TLook, "soft" | "line" | "ink" | "dim" | "deep" | "main" | "spark" | "art"> & { id: Id };
const signs = ({ soft, line, ink, dim, deep, main, spark, art }: TPalette<string>): string[] =>
  Array.from(new Set([soft, line, ink, dim, deep, main, spark, ...art])).filter((color) => color !== WHITE);

/** 스타일의 색이 셋 넘게 쓰였으면 그 스타일, 아니면 null. 색이 적힌 글이면 무엇이든 받는다 */
const wornAmong = <Id extends string>(looks: readonly TPalette<Id>[]) => {
  const known = looks.map((look) => [look.id, signs(look)] as const);
  return (text: string): Id | null => {
    const used = new Set(text.toLowerCase().match(/#[0-9a-f]{6}/g));
    if (used.size < ENOUGH) return null;
    const [count, id] = known.map(([each, colors]) => [colors.filter((color) => used.has(color)).length, each] as const).reduce((best, next) => (next[0] > best[0] ? next : best));
    return count >= ENOUGH ? id : null;
  };
};

/** 문서와 시트가 입은 스타일 */
export const wornLook = wornAmong<TLookId>(LOOK_IDS.map((id) => LOOKS[id]));
/** 발표가 입은 스타일 */
export const wornDeckLook = wornAmong<TDeckLookId>(DECK_LOOK_IDS.map((id) => DECK_LOOKS[id]));

export const wornDocLook = (markdown: string): TLookId | null => wornLook(hexOf(markdown));
