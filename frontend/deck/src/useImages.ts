import type { RenderSlide } from "@genoffice/pptx-render";
import { useEffect, useMemo, useState } from "react";

const urlsOf = (value: unknown, found: Set<string>) => {
  if (typeof value === "string") {
    if (value.startsWith("blob:") || value.startsWith("data:image/")) found.add(value);
  } else if (value && typeof value === "object") Object.values(value).forEach((item) => urlsOf(item, found));
};
const slideUrls = ({ background, nodes }: RenderSlide) => {
  const found = new Set<string>();
  urlsOf([background, nodes], found);
  return Array.from(found).sort();
};

/** 여러 쪽이 함께 쓰는 그림 */
const ready = new Map<string, HTMLImageElement>();
const loading = new Map<string, Promise<void>>();
const load = (url: string) => {
  let wait = loading.get(url);
  if (!wait) {
    wait = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        ready.set(url, image);
        resolve();
      };
      image.onerror = () => resolve();
      image.src = url;
    });
    loading.set(url, wait);
  }
  return wait;
};

/** 아직 그리지 않은 쪽의 그림도 읽어 둔다 */
export const warmImages = (slides: readonly RenderSlide[]) => Promise.all(slides.flatMap(slideUrls).map(load));
/** 닫은 발표의 그림을 놓는다 */
export const dropImages = (urls: Iterable<string>) => {
  for (const url of urls) {
    ready.delete(url);
    loading.delete(url);
  }
};

const pick = (urls: string[]) => new Map(urls.flatMap((url) => (ready.has(url) ? [[url, ready.get(url)!] as const] : [])));

/** 쪽을 그리는 데 드는 그림들. 읽는 대로 하나씩 채워진다. */
export const useImages = (slide: RenderSlide): Map<string, HTMLImageElement> => {
  const key = useMemo(() => slideUrls(slide).join("\n"), [slide]);
  const urls = useMemo(() => key.split("\n").filter(Boolean), [key]);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let open = true;
    urls.filter((url) => !ready.has(url)).forEach((url) => load(url).then(() => open && setCount((now) => now + 1)));
    return () => void (open = false);
  }, [urls]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => pick(urls), [urls, count]);
};
