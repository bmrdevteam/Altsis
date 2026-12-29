/** 발표에 담는 그림. 파워포인트가 여는 형식(PNG·JPEG·GIF)만 그대로 두고, 나머지와 큰 그림은 다시 만든다. */
const KEEP_BYTES = 600 * 1024;
const MAX_SIDE = 1920;
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpeg", "image/gif": "gif" };

export type TPicture = { bytes: Uint8Array; ext: string; width: number; height: number };

const elementOf = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("IMAGE_UNREADABLE"));
    };
    image.src = url;
  });
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** 읽지 못하는 그림이면 던진다 */
export const readPicture = async (file: File): Promise<TPicture> => {
  const image = await elementOf(file);
  // 크기를 적지 않은 벡터 그림은 0으로 읽힌다
  const [width, height] = [image.naturalWidth || 800, image.naturalHeight || 600];
  const ext = EXT[file.type];
  if (ext && (ext === "gif" || file.size <= KEEP_BYTES)) return { bytes: await bytesOf(file), ext, width, height };
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const photo = file.type === "image/jpeg";
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, photo ? "image/jpeg" : "image/png", 0.88));
  if (!blob) throw new Error("NO_CANVAS");
  return { bytes: await bytesOf(blob), ext: photo ? "jpeg" : "png", width: canvas.width, height: canvas.height };
};

/** 찾은 그림의 내용을 파일로. 서버가 PNG와 JPEG만 보낸다. */
export const pictureFile = (id: string, bytes: ArrayBuffer): File => {
  const png = new Uint8Array(bytes, 0, 1)[0] === 0x89;
  return new File([bytes], `${id}.${png ? "png" : "jpg"}`, { type: png ? "image/png" : "image/jpeg" });
};
