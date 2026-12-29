/**
 * 홈페이지에 끼우는 영상과 지도. 주소를 정해 둔 두 곳(유튜브, 구글 지도)의 끼우는 화면만 받는다.
 * 끼운 칸(iframe)은 div에 담는다. 고치는 화면에서는 iframe이 누르는 것을 가져가지 못하게 하므로 이 div가 골라진다.
 */
import { SITE_EMBEDS } from "components/markdown/canvas/sandboxCsp";
import { extractYouTubeId } from "utils/youtubeId";

export const EMBED_KINDS = ["video", "map"] as const;
export type TEmbedKind = (typeof EMBED_KINDS)[number];

const VIDEO = SITE_EMBEDS.video;
const GOOGLE_MAP = /https:\/\/www\.google\.com\/maps\/embed\?pb=[^\s"'<>]+/;

const videoUrl = (typed: string): string | null => {
  const id = extractYouTubeId(typed.trim());
  return id && `${VIDEO}${id}`;
};

/** 주소나 장소 이름, 또는 구글 지도의 「지도 퍼가기」 코드. 다른 웹 주소는 끼울 수 없어 null */
const mapUrl = (typed: string): string | null => {
  const text = typed.trim();
  const given = GOOGLE_MAP.exec(text)?.[0];
  if (given) return given.replace(/&amp;/g, "&");
  if (!text || /https?:|[<>]|^www\./i.test(text)) return null;
  return `${SITE_EMBEDS.map}?q=${encodeURIComponent(text)}&output=embed`;
};

/** 적은 것으로 끼울 주소. 끼울 수 없으면 null */
export const embedUrl = (kind: TEmbedKind, typed: string): string | null => (kind === "video" ? videoUrl(typed) : mapUrl(typed));

/** 이 주소를 홈페이지 안에 끼워도 되는가 */
export const isEmbedUrl = (src: string | null | undefined): src is string => !!src && (src.startsWith(VIDEO) || /^https:\/\/www\.google\.com\/maps[/?]/.test(src));

/** 끼운 화면을 새 창에서 볼 주소 */
export const embedLink = (src: string): string => {
  const id = src.startsWith(VIDEO) ? extractYouTubeId(src) : null;
  if (id) return `https://www.youtube.com/watch?v=${id}`;
  const place = new URL(src).searchParams.get("q");
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : src;
};

/** 스타일을 갈아입혀도 모양이 남게 꾸밈을 요소에 바로 적는다 */
export const embedHtml = (src: string, title: string): string => {
  const box = document.createElement("div");
  box.setAttribute("style", "position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden;");
  const frame = document.createElement("iframe");
  Object.entries({ src, title, loading: "lazy", allowfullscreen: "", style: "position: absolute; inset: 0; width: 100%; height: 100%; border: 0;" }).forEach(([name, value]) =>
    frame.setAttribute(name, value),
  );
  box.append(frame);
  return box.outerHTML;
};

/**
 * 스크립트가 있는 홈페이지는 출처 없는 틀에서 돌아 그 안의 유튜브도 출처를 잃는다. 틀지 못할 수 있으므로
 * 끼운 자리를 새 창으로 여는 링크로 바꾼다. 영상은 첫 장면을 보인다.
 */
export const linkEmbeds = (html: string, words: Record<TEmbedKind, string>): string => {
  if (!/<iframe[\s>]/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const frames = Array.from(doc.querySelectorAll("iframe")).filter((frame) => isEmbedUrl(frame.getAttribute("src")));
  if (!frames.length) return html;
  frames.forEach((frame) => {
    const src = frame.getAttribute("src") as string;
    const id = src.startsWith(VIDEO) ? extractYouTubeId(src) : null;
    const link = doc.createElement("a");
    link.href = embedLink(src);
    link.textContent = `${frame.title || words[id ? "video" : "map"]} \u2197`;
    const scene = id ? `linear-gradient(#0006, #0006), url(https://i.ytimg.com/vi/${id}/hqdefault.jpg) center / cover` : "#334155";
    link.setAttribute("style", `${(frame.getAttribute("style") || "").replace(/;?\s*$/, ";")} display: grid; place-items: center; min-height: 160px; background: ${scene}; color: #fff; font-weight: 700;`);
    frame.replaceWith(link);
  });
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
};
