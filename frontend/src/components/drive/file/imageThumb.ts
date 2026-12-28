/** 작은 그림의 바탕과 보내기, 그리고 업로드한 그림 파일의 작은 그림. 발표·시트 엔진을 부르지 않는다. */
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";

/** 그리는 자리의 크기. 실제 점은 RATIO배라 선명한 화면에서도 흐리지 않다. */
export const WIDTH = 320;
export const HEIGHT = 200;
const RATIO = 2.1;
/** 이보다 좁은 그림은 예전 방식으로 만든 것이라 새로 만든다(흐린 것, 한글 파일을 글자만 그린 것). 그리는 법을 크게 바꾸면 RATIO를 조금 올린다. */
export const THUMB_PIXELS = WIDTH * RATIO;
/** 서버가 받는 크기(limits.js thumbBytes) */
const MAX_BYTES = 60 * 1024;
const IMAGE = /\.(png|jpe?g|webp|gif|bmp)$/i;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

export const blank = () => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * RATIO;
  canvas.height = HEIGHT * RATIO;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("NO_CANVAS");
  context.scale(RATIO, RATIO);
  context.fillStyle = "white";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  return { canvas, context, ratio: RATIO };
};

/** 화질을 낮춰 가며 받는 크기에 맞춘다. WebP가 작고 선명하지만 만들지 못하는 브라우저가 있다. */
const pictureOf = async (canvas: HTMLCanvasElement): Promise<Blob | null> => {
  for (const type of ["image/webp", "image/jpeg"]) {
    for (const quality of [0.85, 0.6, 0.35]) {
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, type, quality);
      });
      if (blob?.type !== type) break;
      if (blob.size <= MAX_BYTES) return blob;
    }
  }
  return null;
};

/** 한 색뿐인 그림인가(빈 파일, 스크립트가 그리는 홈페이지). 그때는 종류 그림이 낫다. */
export const isPlain = (canvas: HTMLCanvasElement): boolean => {
  const { data } = (canvas.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, canvas.width, canvas.height);
  for (let at = 4; at < data.length; at += 4) {
    if (Math.abs(data[at] - data[0]) + Math.abs(data[at + 1] - data[1]) + Math.abs(data[at + 2] - data[2]) > 24) return false;
  }
  return true;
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

export const isPicture = (name: string): boolean => IMAGE.test(name);
export const drawPicture = async (file: Blob): Promise<HTMLCanvasElement> => {
  const bitmap = await createImageBitmap(file);
  try {
    return cover(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
};

/** 업로드한 그림 파일로. */
export const sendImageThumb = async (item: TDriveItem, file: File) => {
  if (!isPicture(file.name) || file.size > MAX_IMAGE_BYTES || typeof createImageBitmap !== "function") return;
  try {
    await sendThumb(item, await drawPicture(file));
  } catch (error) {
    console.warn("DRIVE_THUMB", error);
  }
};
