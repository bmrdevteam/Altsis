/**
 * 양식에 넣는 그림. 양식은 그림을 내용 안에 담아 저장하므로, 큰 사진 한 장이면 서버가 받는 크기(10MB)를 넘어 저장이 막힌다.
 * 큰 그림만 인쇄에 넉넉한 크기로 줄여 담고, 작은 그림은 받은 그대로 둔다.
 */
import i18n from "i18n";
import useEditorStore from "../store/useEditorStore";

const KEEP_BYTES = 1024 * 1024;
/** A4 가로를 200dpi로 찍고도 남는 크기 */
const MAX_SIDE = 2000;
/** 어느 브라우저나 그리는 형식. 휴대폰의 HEIC 같은 것은 작아도 바꿔 담는다. */
const SHOWN = /^image\/(?:jpeg|png|gif|webp|svg\+xml)$/;
/** 줄이면 달라지는 그림(움직이는 그림, 벡터) */
const AS_IS = /^image\/(?:gif|svg\+xml)$/;

const dataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** 투명한 곳이 있는가(도장, 로고). 있으면 JPEG로 바꾸지 않는다. */
const hasClearPixel = (context: CanvasRenderingContext2D, width: number, height: number) => {
  const { data } = context.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
};

/** 읽지 못하는 그림이면 던진다. */
export const formImageData = async (file: File): Promise<string> => {
  if (SHOWN.test(file.type) && (file.size <= KEEP_BYTES || AS_IS.test(file.type))) return dataUrl(file);
  const picture = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("NO_CANVAS");
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const clear = file.type !== "image/jpeg" && hasClearPixel(context, canvas.width, canvas.height);
    return clear ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    picture.close();
  }
};

/** 파일 고르는 칸에서 고른 그림을 양식에 넣는다. 같은 파일을 다시 골라도 들어가게 칸을 비운다. */
export const pickFormImage = async (input: HTMLInputElement, put: (data: string) => void) => {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const data = await formImageData(file);
    put(data);
  } catch {
    useEditorStore.getState().showToast(i18n.t("editor:form.imageUnreadable"), "error");
  } finally {
    input.value = "";
  }
};
