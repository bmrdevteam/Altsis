import type { OpenedPptx } from "@genoffice/pptx-engine";
import { dropImages } from "./useImages";

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp",
  svg: "image/svg+xml",
};

/** 발표 파일 속 그림을 화면에서 쓸 주소로. 같은 그림은 한 번만 만들고, 닫을 때 한꺼번에 거둔다. */
export const deckMedia = (opened: OpenedPptx) => {
  const urls = new Map<Uint8Array, string>();
  return {
    url: (name: string): string | undefined => {
      const type = TYPES[name.split(".").pop()!.toLowerCase()];
      const bytes = type && opened.archive.readBytes(name);
      if (!bytes) return undefined;
      let url = urls.get(bytes);
      if (!url) {
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
        urls.set(bytes, url);
      }
      return url;
    },
    dispose: () => {
      dropImages(urls.values());
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    },
  };
};
