import type { Node as PMNode } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";

/**
 * 본문에 base64(`data:image/...`)로 들어온 이미지를 업로드 URL로 바꾸는 헬퍼.
 * 웹·한글·워드 등에서 붙여 넣은 HTML의 <img src="data:..."> 와 클립보드 스크린샷이
 * 그대로 저장되면 기안문 한 건이 수백 KB가 되어 목록·검색·인쇄가 모두 느려진다.
 */

export type ImageUploader = (file: File) => Promise<string | null>;

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const isInlineImageSrc = (src: unknown): src is string =>
  typeof src === "string" && /^data:image\//i.test(src);

/** 문서 안 image 노드의 base64 src (중복 제거, 문서 순서) */
export const collectInlineImageSrcs = (doc: PMNode): string[] => {
  const srcs = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name === "image" && isInlineImageSrc(node.attrs.src)) {
      srcs.add(node.attrs.src);
    }
  });
  return Array.from(srcs);
};

/** 업로드 가능한 형식(png/jpeg/webp/gif)만 File로 만든다. svg·깨진 데이터는 null */
export const dataUrlToFile = (
  dataUrl: string,
  baseName = "pasted-image"
): File | null => {
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl
  );
  if (!m) return null;
  const mime = m[1].toLowerCase();
  const ext = MIME_EXT[mime];
  if (!ext) return null;
  let binary: string;
  try {
    binary = atob(m[2].replace(/\s+/g, ""));
  } catch {
    return null;
  }
  if (!binary.length) return null;
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], `${baseName}.${ext}`, {
    type: mime === "image/jpg" ? "image/jpeg" : mime,
  });
};

/**
 * 클립보드에 이미지 파일만 있을 때(스크린샷·이미지 복사) 그 파일들.
 * 글이나 HTML이 함께 있으면(워드는 선택 영역 그림도 같이 넣는다) 기본 붙여넣기에 맡긴다.
 */
export const pastedImageFiles = (data: DataTransfer | null): File[] => {
  if (!data) return [];
  const files = Array.from(data.files || []).filter((f) =>
    f.type.startsWith("image/")
  );
  if (!files.length) return [];
  if (data.getData("text/html") || data.getData("text/plain")) return [];
  return files;
};

/** src가 from인 image 노드를 모두 to로 바꾼다. 바꿨으면 true */
export const replaceInlineImageSrc = (
  doc: PMNode,
  tr: Transaction,
  from: string,
  to: string
): boolean => {
  let changed = false;
  doc.descendants((node, pos) => {
    if (node.type.name === "image" && node.attrs.src === from) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: to });
      changed = true;
    }
  });
  return changed;
};

type EditorLike = {
  isDestroyed: boolean;
  state: { doc: PMNode; tr: Transaction };
  view: { dispatch: (tr: Transaction) => void };
};

/**
 * 같은 이미지는 세션 동안 한 번만 올린다(템플릿 로고가 응답마다 다시 올라가지 않게).
 * 실패도 기억해 갱신마다 재시도·오류 알림이 반복되지 않게 한다.
 */
const uploadCache = new Map<string, Promise<string | null>>();

export const resetInlineImageUploadCache = () => uploadCache.clear();

/** 문서의 base64 이미지를 올리고 src를 URL로 교체. 교체한 개수 */
export const uploadInlineImages = async (
  editor: EditorLike,
  upload: ImageUploader
): Promise<number> => {
  const srcs = collectInlineImageSrcs(editor.state.doc);
  let replaced = 0;
  await Promise.all(
    srcs.map(async (src) => {
      let pending = uploadCache.get(src);
      if (!pending) {
        const file = dataUrlToFile(src);
        if (!file) return;
        pending = upload(file).catch(() => null);
        uploadCache.set(src, pending);
      }
      const url = await pending;
      if (!url || url === src || editor.isDestroyed) return;
      // 문서 안에 담는 곳(자료의 문서)에서는 줄인 그림도 data:다. 그것을 다시 줄이지 않는다.
      if (isInlineImageSrc(url)) uploadCache.set(url, Promise.resolve(url));
      const tr = editor.state.tr;
      if (replaceInlineImageSrc(editor.state.doc, tr, src, url)) {
        editor.view.dispatch(tr.setMeta("addToHistory", false));
        replaced += 1;
      }
    })
  );
  return replaced;
};
