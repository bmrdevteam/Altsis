/**
 * 홈페이지에 담는 그림. 파일로 따로 올리지 않고 문서 안에 넣는다(data:).
 * 문서 파일 하나로 끝나야 내려받거나, 복제하거나, 활동 답으로 낼 때 그림이 빠지지 않는다.
 */

/** 이보다 작은 그림과, 줄이면 달라지는 그림(움직이는 그림·벡터)은 그대로 담는다 */
const KEEP_BYTES = 400 * 1024;
const MAX_SIDE = 1600;
/** 어느 브라우저나 그리는 형식. 아이폰·갤럭시의 HEIC 같은 것은 작아도 바꿔 담고, 읽지 못하면 던진다. */
const SHOWN = /^image\/(?:jpeg|png|gif|webp|svg\+xml)$/;

const dataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** 그림 파일을 문서에 담을 주소로. 큰 그림은 줄인다. 읽지 못하는 그림이면 던진다. */
export const imageData = async (file: File): Promise<string> => {
  if (SHOWN.test(file.type) && (file.size <= KEEP_BYTES || /gif|svg/.test(file.type))) return dataUrl(file);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("NO_CANVAS");
  context.fillStyle = "white"; // JPEG에는 투명이 없다
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
};

/** 문서 글에 담긴 그림. 아주 작은 것(점·아이콘)은 그대로 둔다. */
const EMBEDDED = /data:image\/[^"'\s)&]{200,}/g;

const blobOf = (data: string): Blob | null => {
  const [, type, body] = /^data:([^;,]+);base64,(.*)$/.exec(data) || [];
  if (!body) return null;
  return new Blob([Uint8Array.from(atob(body), (char) => char.charCodeAt(0))], { type });
};

/**
 * 고치는 동안 쓰는 짧은 주소(blob:). 되돌리기가 문서 전체를 여러 번 담아 두므로, 그림까지 담으면 메모리가 금방 찬다.
 */
export const shortImages = () => {
  const held = new Map<string, string>();
  const short = (data: string): string => {
    const known = Array.from(held.entries()).find(([, original]) => original === data);
    if (known) return known[0];
    const blob = blobOf(data);
    if (!blob) return data;
    const url = URL.createObjectURL(blob);
    held.set(url, data);
    return url;
  };
  return {
    /** 글에 담긴 그림을 모두 짧은 주소로 */
    shorten: (html: string): string => html.replace(EMBEDDED, short),
    full: (html: string): string => html.replace(/blob:[^"'\s)]+/g, (url) => held.get(url) ?? url),
    dispose: () => Array.from(held.keys()).forEach((url) => URL.revokeObjectURL(url)),
  };
};

export const imageHtml = (src: string, alt: string): string => {
  const image = document.createElement("img");
  image.setAttribute("src", src);
  image.setAttribute("alt", alt);
  return image.outerHTML;
};

/** 코드로 볼 때는 문서에 담긴 그림을 짧은 이름(photo:1)으로 접는다. 그대로 두면 한 줄이 수십만 글자다. */
export const foldImages = (html: string) => {
  const held: string[] = [];
  return {
    code: html.replace(EMBEDDED, (data) => `photo:${held.push(data)}`),
    unfold: (code: string): string => code.replace(/\bphoto:(\d+)/g, (name, n: string) => held[Number(n) - 1] ?? name),
  };
};
