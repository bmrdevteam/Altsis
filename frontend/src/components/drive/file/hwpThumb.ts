/** 한글 파일의 첫 쪽을 그린다. 너비를 채우고 위에서부터 보인다. */
import { openHwp, paperOf, svgUrl } from "components/hwp/hwpPages";
import { blank, HEIGHT, isPlain, WIDTH } from "./imageThumb";

export const drawHwp = async (bytes: Uint8Array): Promise<HTMLCanvasElement | null> => {
  const pages = await openHwp(bytes);
  let url = "";
  try {
    const svg = await pages.draw(0);
    url = svgUrl(svg);
    const image = new Image();
    image.src = url;
    await image.decode();
    const { canvas, context } = blank();
    const paper = paperOf(svg);
    const height = (WIDTH * paper.height) / paper.width;
    // 가로로 긴 쪽은 가운데 둔다.
    context.drawImage(image, 0, Math.max(0, (HEIGHT - height) / 2), WIDTH, height);
    return isPlain(canvas) ? null : canvas;
  } finally {
    URL.revokeObjectURL(url);
    pages.close();
  }
};
