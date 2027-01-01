/**
 * 사진을 올리지 않은 사람의 기본 프로필 그림.
 * 이름 두 글자(한글 이름은 성을 뺀 이름, 영문은 두 낱말의 첫 글자)를
 * 사람마다 정해진 연한 색 동그라미 위에 그린 SVG 주소를 돌려준다.
 * <img src>에 그대로 넣을 수 있어 기존 사진 자리를 바꾸지 않아도 된다.
 */

/** [바탕, 글자] 연한 색 짝. 글자는 바탕 위에서 4.5:1을 넘는다. */
const AVATAR_TINTS: ReadonlyArray<readonly [string, string]> = [
  ["#dbe7fb", "#1f4e9c"],
  ["#d5f0eb", "#0f5f56"],
  ["#fbe8cc", "#8a4b0a"],
  ["#e9e1fb", "#5b2fb0"],
  ["#fadbe2", "#9f1239"],
  ["#ddf0d5", "#3f6212"],
  ["#e2e8f0", "#334155"],
  ["#fde2d3", "#9a3412"],
];

const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;

const isHangulSyllables = (text: string) =>
  Array.from(text).every((ch) => {
    const code = ch.charCodeAt(0);
    return code >= HANGUL_FIRST && code <= HANGUL_LAST;
  });

/** 동그라미에 넣을 글자(최대 두 글자) */
export function avatarInitials(name?: string | null): string {
  const text = (name || "").trim();
  if (!text) return "?";
  const chars = Array.from(text);
  if (isHangulSyllables(text)) {
    // 세 글자 이상이면 성을 빼고 뒤 두 글자(구본길 → 본길), 두 글자 이하는 그대로
    return chars.length >= 3 ? chars.slice(-2).join("") : chars.join("");
  }
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
  }
  const word = Array.from(words[0]);
  return (word[0].toUpperCase() + (word[1] || "")).slice(0, 2);
}

function hashIndex(seed: string, max: number): number {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33) ^ seed.charCodeAt(i);
  }
  return Math.abs(hash) % max;
}

/** 사람마다 늘 같은 [바탕, 글자] 색 */
export function avatarTint(seed?: string | null): readonly [string, string] {
  return AVATAR_TINTS[hashIndex((seed || "").trim() || "?", AVATAR_TINTS.length)];
}

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const cache = new Map<string, string>();

/**
 * 기본 프로필 그림 주소. seed는 사용자 id처럼 바뀌지 않는 값이 좋고,
 * 없으면 이름으로 색을 고른다.
 */
export function avatarFallback(name?: string | null, seed?: string | null): string {
  const initials = avatarInitials(name);
  const [bg, fg] = avatarTint(seed || name);
  const key = `${initials}|${bg}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const fontSize = Array.from(initials).length > 1 ? 15 : 18;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">` +
    `<circle cx="20" cy="20" r="20" fill="${bg}"/>` +
    `<text x="20" y="20" dy=".35em" text-anchor="middle" fill="${fg}" font-size="${fontSize}" font-weight="700" ` +
    `font-family="-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif" letter-spacing="-0.5">` +
    `${escapeXml(initials)}</text></svg>`;
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  cache.set(key, src);
  return src;
}

/** 올린 사진이 있으면 그 사진, 없으면 기본 프로필 그림 */
export function profileSrc(
  profile: string | null | undefined,
  name?: string | null,
  seed?: string | null
): string {
  return profile || avatarFallback(name, seed);
}

/** 사진을 배경으로 까는 동그라미의 style. 사진이 없으면 기본 프로필 그림을 깐다. */
export const profileBackground = (profile: string | null | undefined, name?: string | null, seed?: string | null) => ({
  backgroundImage: `url("${profileSrc(profile, name, seed)}")`,
});
