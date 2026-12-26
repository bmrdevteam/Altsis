/** 작은 그림의 바탕과 보내기, 그리고 업로드한 그림 파일의 작은 그림. 발표·시트 엔진을 부르지 않는다. */
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";

export const WIDTH = 320;
export const HEIGHT = 200;
/** 서버가 받는 크기(limits.js thumbBytes) */
const MAX_BYTES = 60 * 1024;
const IMAGE = /\.(png|jpe?g|webp|gif|bmp)$/i;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

export const blank = () => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("NO_CANVAS");
  context.fillStyle = "white";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  return { canvas, context };
};

/** 화질을 낮춰 가며 받는 크기에 맞춘다. */
const pictureOf = async (canvas: HTMLCanvasElement): Promise<Blob | null> => {
  for (const quality of [0.85, 0.6, 0.35]) {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", quality);
    });
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  return null;
};

/** 가운데를 채워 그린다. */
const cover = (source: CanvasImageSource, width: number, height: number) => {
  const { canvas, context } = blank();
  const scale = Math.max(WIDTH / width, HEIGHT / height);
  context.drawImage(source, (WIDTH - width * scale) / 2, (HEIGHT - height * scale) / 2, width * scale, height * scale);
  return canvas;
};

export const sendThumb = async (item: TDriveItem, canvas: HTMLCanvasElement | null) => {
  const picture = canvas && (await pictureOf(canvas));
  if (picture && item.version) await DriveAPI.UThumb(item.id, item.version, picture);
};

/** 업로드한 그림 파일로. */
export const sendImageThumb = async (item: TDriveItem, file: File) => {
  if (!IMAGE.test(file.name) || file.size > MAX_IMAGE_BYTES || typeof createImageBitmap !== "function") return;
  try {
    const bitmap = await createImageBitmap(file);
    await sendThumb(item, cover(bitmap, bitmap.width, bitmap.height));
    bitmap.close();
  } catch (error) {
    console.warn("DRIVE_THUMB", error);
  }
};
