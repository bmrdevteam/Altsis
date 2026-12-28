/**
 * 지은 편집기에서 글꼴을 고르는 자리 둘을 고친다. 원본이 달라져 자리를 못 찾으면 멈춘다.
 * build.mjs가 짓고 나서 부른다. 글꼴 규칙만 바꿀 때는 repack.mjs가 있던 묶음에 다시 건다.
 */
const KOREAN = /[가-힣]|Batang|Dotum|Myeongjo|Nanum|KoPub|HCR|ROKG|Hankc|Noto Sans KR/;
const SERIF = /바탕|명조|Batang|Myeongjo/;
const BOLD = /Bold/;

/** 편집기는 바깥 주소를 부르지 않는다. 거기서 받던 한국어 글꼴(함초롬바탕 등)은 실은 것 가운데 닮은 것으로 그린다. */
const OUTSIDE = /external:!0,fontFamily:"([^"]+)",format:"\w+",kind:"canvas2d-webfont",sourceUrl:"https:[^"]+"/g;
const inside = (all, name) =>
  KOREAN.test(name)
    ? `external:!1,fontFamily:"${name}",format:"woff2",kind:"canvas2d-webfont",sourceUrl:"fonts/Noto${SERIF.test(name) ? "Serif" : "Sans"}KR-${BOLD.test(name) ? "Bold" : "Regular"}.woff2"`
    : all;

/** 이모지 글꼴에는 숫자도 들어 있어, 기본 글꼴보다 앞에 두면 숫자가 넓은 이모지 꼴로 그려진다. 뒤로 보낸다. */
const EMOJI_FIRST = /"Segoe UI Emoji","Noto Emoji","Noto Color Emoji",(\w+\.at\(-1\))/g;
const EMOJI_LAST = /\w+\.at\(-1\),"Segoe UI Emoji","Noto Emoji","Noto Color Emoji"/;

export const withFonts = (files) => {
  let supplied = 0;
  let ordered = 0;
  const next = new Map(
    [...files].map(([name, bytes]) => {
      if (!/^studio\/assets\/.*\.js$/.test(name)) return [name, bytes];
      const code = bytes.toString("utf8");
      const fixed = code.replace(OUTSIDE, inside).replace(EMOJI_FIRST, '$1,"Segoe UI Emoji","Noto Emoji","Noto Color Emoji"');
      if (/external:!1,fontFamily:"함초롬바탕",format:"woff2"/.test(fixed)) supplied += 1;
      if (EMOJI_LAST.test(fixed)) ordered += 1;
      return [name, fixed === code ? bytes : Buffer.from(fixed)];
    }),
  );
  if (!supplied || !ordered) throw new Error("편집기에서 글꼴을 고르는 자리를 못 찾았습니다");
  return next;
};
