import type { TCropRect } from "components/pictureCrop/cropRect";

/** 문서에 담긴 사진에서 남길 부분만 새 사진으로. 잘린 만큼 파일도 가벼워진다. 읽지 못하는 그림이면 던진다. */
export const cropPicture = async (data: string, { l, t, r, b }: TCropRect): Promise<string> => {
  const image = new Image();
  image.src = data;
  await image.decode();
  const [width, height] = [image.naturalWidth, image.naturalHeight];
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * (1 - l - r)));
  canvas.height = Math.max(1, Math.round(height * (1 - t - b)));
  const context = canvas.getContext("2d");
  if (!context || !width || !height) throw new Error("NO_CANVAS");
  context.drawImage(image, -Math.round(width * l), -Math.round(height * t), width, height);
  // 투명한 곳이 있을 수 있는 그림은 PNG로
  return data.startsWith("data:image/jpeg") ? canvas.toDataURL("image/jpeg", 0.9) : canvas.toDataURL("image/png");
};
