/** 학교 로고로 올릴 그림을 작은 정사각형 PNG로 만든다. 투명한 곳은 그대로 두고, 자르지 않고 가운데에 맞춘다. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const SIDE = 256;

/** 열 수 없는 그림이면 던진다 */
export const logoImage = async (file: File): Promise<Blob> => {
  if (!LOGO_TYPES.includes(file.type)) throw new Error("LOGO_TYPE");
  const picture = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("NO_CANVAS");
    const scale = SIDE / Math.max(picture.width, picture.height);
    const [width, height] = [picture.width * scale, picture.height * scale];
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, (SIDE - width) / 2, (SIDE - height) / 2, width, height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/png");
    });
    if (!blob) throw new Error("LOGO_EMPTY");
    return blob;
  } finally {
    picture.close();
  }
};
