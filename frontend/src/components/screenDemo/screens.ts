/**
 * 시연 화면 자료(public/altsis/screens.json, 원본은 altsis-site/screens.json. 영어판은 그 옆의 en/)를 읽는다.
 * 같은 줄과 아이콘이 여러 화면에 되풀이되어, 자료에는 한 번만 담고 번호로 가리킨다.
 */
import { Film, TScreens } from "./film";
import { TMark, TRect } from "./screenPaint";
import { wake } from "./stage";

export type TScreenPack = {
  /** 아이콘 글 */
  ic: string[];
  /** 그리는 줄. 아이콘 줄의 둘째 칸은 ic의 번호 */
  L: TMark[];
  S: Record<string, { w: number; h: number; l: number[]; r: Record<string, TRect> }>;
};

export const unpackScreens = ({ ic, L, S }: TScreenPack): TScreens => {
  const marks = L.map((mark): TMark => (mark[0] === "s" ? ["s", ic[mark[1]], ...mark.slice(2)] : mark));
  return Object.fromEntries(Object.entries(S).map(([id, screen]) => [id, { ...screen, l: screen.l.map((i) => marks[i]) }]));
};

/**
 * 휴대폰은 그려 둔 화면을 적게 남긴다.
 * 캔버스는 글꼴을 기다리지 않고 그 기기의 글꼴로 그린다. 글꼴은 쓰는 글자만 나눠 오므로, 올 때마다 그려 둔 것을 버리고 다시 그린다.
 */
export const newFilm = (screens: TScreens) => {
  const film = new Film(screens, window.innerWidth < 860 ? 5 : 8);
  document.fonts?.addEventListener?.("loadingdone", () => {
    film.forget();
    wake();
  });
  return film;
};

/** 언어마다 자료가 다르므로 주소로 가른다 */
const loading = new Map<string, Promise<Film>>();

export const loadFilm = (address: string): Promise<Film> => {
  const before = loading.get(address);
  if (before) return before;
  const film = (async () => {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(`${address} ${answer.status}`);
    return newFilm(unpackScreens((await answer.json()) as TScreenPack));
  })().catch((err) => {
    loading.delete(address);
    throw err;
  });
  loading.set(address, film);
  return film;
};
