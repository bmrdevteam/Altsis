import { useEffect } from "react";

/** 보는 동안만 문서 머리에 두는 표시. 값이 null이면 두지 않는다. */
const useHeadTag = (tag: "meta" | "link", key: string, value: string | null) => {
  useEffect(() => {
    if (value === null) return undefined;
    const element = document.createElement(tag);
    element.setAttribute(tag === "meta" ? "name" : "rel", key);
    element.setAttribute(tag === "meta" ? "content" : "href", value);
    document.head.appendChild(element);
    return () => element.remove();
  }, [tag, key, value]);
};

/** 주소를 받은 사람만 보게, 검색에는 나오지 않게 한다 */
export const useHidden = (hidden: boolean) => useHeadTag("meta", "robots", hidden ? "noindex, nofollow" : null);
export const useCanonical = (url: string | null) => useHeadTag("link", "canonical", url);
/** 그 화면에서만 쓰는 스타일시트 */
export const useHeadLink = (rel: string, url: string | null) => useHeadTag("link", rel, url);
