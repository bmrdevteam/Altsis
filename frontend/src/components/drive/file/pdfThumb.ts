/** PDF의 첫 쪽을 그린다 */
import { openPdf } from "components/pdf/pdfLib";
import { blank, HEIGHT, WIDTH } from "./imageThumb";

export const drawPdf = async (bytes: ArrayBuffer): Promise<HTMLCanvasElement> => {
  const task = await openPdf(bytes);
  try {
    const page = await (await task.promise).getPage(1);
    const { canvas, context, ratio } = blank();
    // 너비를 채우고 위에서부터 보인다. 가로로 긴 쪽은 가운데 둔다.
    const scale = (WIDTH / page.getViewport({ scale: 1 }).width) * ratio;
    const viewport = page.getViewport({ scale });
    const layer = document.createElement("canvas");
    layer.width = Math.ceil(viewport.width);
    layer.height = Math.min(Math.ceil(viewport.height), canvas.height);
    await page.render({ canvasContext: layer.getContext("2d"), viewport }).promise;
    const height = layer.height / ratio;
    context.drawImage(layer, 0, (HEIGHT - height) / 2, WIDTH, height);
    return canvas;
  } finally {
    await task.destroy();
  }
};
