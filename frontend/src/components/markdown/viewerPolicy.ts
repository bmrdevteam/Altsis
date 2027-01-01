/** 읽는 화면에 그려도 되는 태그와 속성. 글자를 거르는 곳(preprocessMarkdownForViewer)과 그리기 직전에 거르는 곳(rehypeViewerPolicy)이 함께 쓴다. */

export const PURIFY_CONFIG = {
  ADD_TAGS: ["iframe", "math", "semantics", "mrow", "mi", "mn", "mo", "msup", "msub", "mfrac", "annotation", "svg", "path"],
  ADD_ATTR: [
    "allow",
    "allowfullscreen",
    "frameborder",
    "scrolling",
    "sandbox",
    "referrerpolicy",
    "style",
    "data-youtube-video",
    "data-html-embed",
    "data-embed-type",
    "data-embed-content",
    "data-embed-height",
    "data-mention",
    "data-id",
    "data-color",
    "data-align",
    "data-inline-checkbox",
    "data-checked",
    "data-callout",
    "viewBox",
    "xmlns",
    "fill",
    "d",
    "aria-hidden",
    "aria-label",
    "title",
  ],
};

/** 끼워도 되는 틀은 유튜브 영상뿐이다. */
export const isTrustedYouTubeFrame = (src: string): boolean => {
  try {
    const url = new URL(src, "https://altsis.invalid");
    return (
      url.protocol === "https:" &&
      (url.hostname === "www.youtube.com" || url.hostname === "www.youtube-nocookie.com") &&
      /^\/embed\/[A-Za-z0-9_-]{11}$/.test(url.pathname)
    );
  } catch {
    return false;
  }
};

export const FRAME_SANDBOX = "allow-scripts allow-same-origin allow-presentation";
export const FRAME_REFERRER = "strict-origin-when-cross-origin";
