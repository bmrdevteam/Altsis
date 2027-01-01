/**
 * Alter가 쓴 글의 바깥 그림은 저절로 불러오지 않는다.
 * 그림은 보이는 순간 그 주소로 요청이 나간다. 남이 쓴 글이나 웹 문서에 숨은 말이 Alter에게 학생 정보를 주소에 붙인 그림을 쓰게 하면,
 * 사람이 아무것도 누르지 않아도 정보가 새어 나간다. 그래서 이 앱의 그림만 그리고, 나머지는 눌러야 열리는 링크로 바꾼다.
 */

const originOf = (url: string): string => {
  try {
    return new URL(url, window.location.href).origin;
  } catch {
    return "";
  }
};

/** 이 앱(화면·서버)에서 오거나 글 안에 담긴 그림인가 */
export const isOwnMedia = (src: string): boolean => {
  const url = src.trim();
  if (!url) return false;
  if (/^(?:data:image\/|blob:)/i.test(url)) return true;
  const origin = originOf(url);
  return origin !== "" && origin !== "null" && [window.location.origin, originOf(process.env.REACT_APP_SERVER_URL || "")].includes(origin);
};

/** 그림 대신 보일 링크의 글자. 임베드(embed·youtube)처럼 설명이 아닌 이름은 주소의 사이트 이름으로 보인다. */
export const mediaLabel = (src: string, alt?: string): string => {
  const label = (alt || "").trim();
  if (label && !/^(?:embed(?::\d+)?|youtube)$/i.test(label)) return label;
  try {
    return new URL(src, window.location.href).hostname;
  } catch {
    return src;
  }
};

const PICTURE = /!\[([^\]\n]*)\]\(\s*<?([^\s)>]+)[^)\n]*\)|<img\b([^<>]*)>/gi;
const attrOf = (attrs: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"']+))`, "i").exec(attrs)?.slice(1).find((value) => value !== undefined) ?? "";

/** 편집기로 그리는 초안 미리보기용: 글 속 바깥 그림을 링크로 바꾼다. */
export const linkOutsideMedia = (markdown: string): string =>
  markdown
    // 주소를 따로 적는 그림(![설명][이름])은 앞의 !를 떼면 링크가 된다
    .replace(/!(?=\[[^\]\n]*\]\s?\[)/g, "")
    .replace(PICTURE, (all: string, alt?: string, url?: string, attrs?: string) => {
      const src = (url ?? attrOf(attrs || "", "src")).replace(/&amp;/g, "&");
      if (src && isOwnMedia(src)) return all;
      return src ? `[${mediaLabel(src, alt ?? attrOf(attrs || "", "alt"))}](${src})` : "";
    });
