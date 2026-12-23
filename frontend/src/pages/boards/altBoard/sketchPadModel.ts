import i18n from "i18n";
/**
 * 서명·손그림 패드의 순수 로직 (획 저장·되돌리기·그리기).
 * 획을 목록으로 들고 있다가 다시 그려서, 되돌리기와 화면 크기 변화에도 그림이 남는다.
 */

export type TSketchPoint = { x: number; y: number };

export type TSketchStroke = {
  color: string;
  /** CSS px 기준 굵기 */
  width: number;
  /** true면 지우개 (destination-out) */
  erase: boolean;
  points: TSketchPoint[];
};

/** 손그림 펜 색. 저장 이미지(흰 바탕)에 들어가는 내용 색이라 테마 변수를 쓰지 않는다. */
export const SKETCH_COLORS = [
  { value: "#1f1f1f" },
  { value: "#d93025" },
  { value: "#1a73e8" },
  { value: "#188038" },
  { value: "#f29900" },
] as const;

export const SKETCH_WIDTHS = [{ value: 2 }, { value: 4 }, { value: 8 }] as const;

/** 펜 색·굵기의 이름(화면 읽기 프로그램용). 순서대로 사전(forms:sketch.color/width)에서 찾는다. */
export const sketchColorLabel = (value: string): string =>
  i18n.t(`forms:sketch.color.${Math.max(0, SKETCH_COLORS.findIndex((c) => c.value === value)) as 0 | 1 | 2 | 3 | 4}`);
export const sketchWidthLabel = (value: number): string =>
  i18n.t(`forms:sketch.width.${Math.max(0, SKETCH_WIDTHS.findIndex((w) => w.value === value)) as 0 | 1 | 2}`);

export const SIGNATURE_PEN = { color: "#1f1f1f", width: 2.5 } as const;

/** 저장 이미지 바탕색 (투명 PNG는 어두운 테마에서 서명이 안 보인다) */
export const SKETCH_PAPER = "#ffffff";

export const SKETCH_ERASER_WIDTH = 18;

/** 획 하나를 캔버스에 그린다. 점 하나뿐이면 둥근 점으로 찍는다. */
const drawStroke = (
  ctx: CanvasRenderingContext2D,
  stroke: TSketchStroke
) => {
  const [first, ...rest] = stroke.points;
  if (!first) return;
  ctx.save();
  ctx.globalCompositeOperation = stroke.erase
    ? "destination-out"
    : "source-over";
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (rest.length === 0) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  // 두 점의 가운데를 끝점으로 하는 2차 곡선으로 이어 부드럽게 그린다
  for (let i = 0; i < rest.length - 1; i += 1) {
    const p = rest[i];
    const next = rest[i + 1];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
  }
  const last = rest[rest.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
};

/** 지우개가 아닌 획이 하나라도 있으면 그린 것으로 본다 */
export const hasInk = (strokes: TSketchStroke[]): boolean =>
  strokes.some((s) => !s.erase && s.points.length > 0);

/**
 * 획 목록을 흰 바탕 PNG용 캔버스에 다시 그린다.
 * 지우개 획이 바탕까지 지우지 않게, 획은 투명 레이어에 그린 뒤 바탕 위에 얹는다.
 */
export const renderStrokesToCanvas = (
  target: HTMLCanvasElement,
  strokes: TSketchStroke[],
  scale: number
) => {
  const ink = document.createElement("canvas");
  ink.width = target.width;
  ink.height = target.height;
  const inkCtx = ink.getContext("2d");
  const ctx = target.getContext("2d");
  if (!inkCtx || !ctx) return;
  inkCtx.scale(scale, scale);
  strokes.forEach((s) => drawStroke(inkCtx, s));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = SKETCH_PAPER;
  ctx.fillRect(0, 0, target.width, target.height);
  ctx.drawImage(ink, 0, 0);
  ctx.restore();
};

/** 캔버스 내용을 PNG Blob으로 */
export const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(i18n.t("forms:sketch.imageFailed")));
    }, "image/png");
  });
