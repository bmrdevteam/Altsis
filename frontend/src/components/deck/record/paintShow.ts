/**
 * 발표 화면을 영상의 한 장으로 옮겨 그린다. 화면에 있는 쪽의 캔버스와 지금 움직임을 그대로 읽으므로,
 * 청중이 보는 것과 같고 단추나 알림은 담기지 않는다.
 */

/** 얼굴의 자리. 쪽의 너비와 높이에 견준 몫이고, 화면(RecordFace)도 이 값을 쓴다 */
export const FACE = { size: 0.19, side: 0.025, bottom: 0.04, line: 0.003 };

type TMoving = Pick<CSSStyleDeclaration, "opacity" | "transform" | "clipPath">;

const numbersIn = (text: string, name: string): string[] => {
  const inside = new RegExp(`${name}\\(([^)]*)\\)`).exec(text)?.[1];
  return inside?.split(/[\s,]+/).filter(Boolean) ?? [];
};

/** 쪽이 바뀌는 움직임의 지금 모습: 진하기, 아래로 밀린 길이(px), 왼쪽에서 가린 몫(0~1) */
export const movingOf = ({ opacity, transform, clipPath }: TMoving) => {
  const shift = Number(numbersIn(transform, "matrix")[5]);
  const edges = numbersIn(clipPath, "inset");
  const left = parseFloat(edges[3] ?? edges[1] ?? edges[0]);
  const alpha = parseFloat(opacity);
  return { alpha: Number.isNaN(alpha) ? 1 : alpha, down: shift || 0, hidden: left / 100 || 0 };
};

/** 얼굴을 동그랗게, 가운데를 채워 그린다 */
const paintFace = (context: CanvasRenderingContext2D, face: HTMLVideoElement, left: boolean) => {
  const { width, height } = context.canvas;
  const { videoWidth, videoHeight } = face;
  const side = Math.min(videoWidth, videoHeight);
  if (!side) return;
  const size = width * FACE.size;
  const x = left ? width * FACE.side : width * (1 - FACE.side) - size;
  const y = height * (1 - FACE.bottom) - size;
  context.save();
  context.beginPath();
  context.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  context.save();
  context.clip();
  context.drawImage(face, (videoWidth - side) / 2, (videoHeight - side) / 2, side, side, x, y, size, size);
  context.restore();
  context.lineWidth = width * FACE.line;
  context.strokeStyle = "white";
  context.stroke();
  context.restore();
};

/** @param screen 쪽들이 담긴 칸. 쪽에는 data-page가 있고, 뒤에 있는 것이 위에 보인다 */
export const paintShow = (context: CanvasRenderingContext2D, screen: HTMLElement, face: { video: HTMLVideoElement | null; left: boolean }) => {
  const { width, height } = context.canvas;
  context.fillStyle = "black";
  context.fillRect(0, 0, width, height);
  screen.querySelectorAll<HTMLElement>(":scope > [data-page]").forEach((page) => {
    const { alpha, down, hidden } = movingOf(window.getComputedStyle(page));
    const y = page.clientHeight ? (down / page.clientHeight) * height : 0;
    context.save();
    context.globalAlpha = alpha;
    context.beginPath();
    context.rect(width * hidden, 0, width, height);
    context.clip();
    page.querySelectorAll("canvas").forEach((layer) => {
      if (layer.width && layer.height) context.drawImage(layer, 0, y, width, height);
    });
    context.restore();
  });
  if (face.video) paintFace(context, face.video, face.left);
};
