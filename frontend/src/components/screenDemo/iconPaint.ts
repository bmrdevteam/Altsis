/** svg 아이콘 글을 캔버스에 그린다. 화면의 아이콘(assets/svg)이 쓰는 모양만 안다. */
type TShape = {
  path: Path2D;
  fill: string | null;
  evenOdd: boolean;
  stroke: string | null;
  width: number;
  moves: string[];
  gradient?: { line: [number, number, number, number]; stops: [number, string][] };
};

const cache = new Map<string, TShape[]>();

const attribute = (source: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(source)?.[1] ?? null;

const readGradients = (icon: string) => {
  const found = new Map<string, NonNullable<TShape["gradient"]>>();
  const pattern = /<linearGradient id="([^"]*)"[^>]*x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)">([\s\S]*?)<\/linearGradient>/gi;
  for (let m = pattern.exec(icon); m; m = pattern.exec(icon)) {
    const stops: [number, string][] = [];
    m[6].replace(/offset="([\d.]+)%" stop-color="([^"]*)"/g, (all, at, color) => {
      stops.push([Number(at) / 100, color]);
      return all;
    });
    found.set(m[1], { line: [Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])], stops });
  }
  return found;
};

const shapePath = (tag: string, source: string): Path2D => {
  const n = (name: string) => Number(attribute(source, name) || 0);
  if (tag === "path") return new Path2D(attribute(source, "d") || "");
  const path = new Path2D();
  if (tag === "circle") path.arc(n("cx"), n("cy"), n("r"), 0, 2 * Math.PI);
  else if (tag === "ellipse") path.ellipse(n("cx"), n("cy"), n("rx"), n("ry"), 0, 0, 2 * Math.PI);
  else if (tag === "rect") path.roundRect(n("x"), n("y"), n("width"), n("height"), n("rx"));
  else if (tag === "line") {
    path.moveTo(n("x1"), n("y1"));
    path.lineTo(n("x2"), n("y2"));
  } else {
    const points = (attribute(source, "points") || "").trim().split(/[\s,]+/).map(Number);
    for (let i = 0; i + 1 < points.length; i += 2) {
      if (i) path.lineTo(points[i], points[i + 1]);
      else path.moveTo(points[i], points[i + 1]);
    }
  }
  return path;
};

const readIcon = (icon: string): TShape[] => {
  const gradients = readGradients(icon);
  const groups: string[] = [];
  const shapes: TShape[] = [];
  const pattern = /<(\/?)(g|path|circle|rect|line|polyline|polygon|ellipse)\b([^>]*?)(\/?)>/g;
  for (let m = pattern.exec(icon); m; m = pattern.exec(icon)) {
    const [, closing, tag, source] = m;
    if (tag === "g") {
      if (closing) groups.pop();
      else groups.push(attribute(source, "transform") || "");
      continue;
    }
    if (closing) continue;
    const fill = attribute(source, "fill");
    shapes.push({
      path: shapePath(tag, source),
      fill,
      evenOdd: attribute(source, "fill-rule") === "evenodd",
      stroke: attribute(source, "stroke"),
      width: Number(attribute(source, "stroke-width") || 1),
      moves: [...groups, attribute(source, "transform") || ""].filter(Boolean),
      gradient: gradients.get(/url\(#([^)]*)\)/.exec(fill || "")?.[1] ?? ""),
    });
  }
  return shapes;
};

const move = (ctx: CanvasRenderingContext2D, moves: string) =>
  moves.replace(/(\w+)\(([^)]*)\)/g, (all, kind: string, values: string) => {
    const [a, b, c] = values.split(/[\s,]+/).map(Number);
    if (kind === "translate") ctx.translate(a, b || 0);
    if (kind === "scale") ctx.scale(a, b ?? a);
    if (kind === "rotate") {
      ctx.translate(b || 0, c || 0);
      ctx.rotate((a * Math.PI) / 180);
      ctx.translate(-(b || 0), -(c || 0));
    }
    return all;
  });

/** 아이콘의 기본 검정은 글자색으로 바꿔 그린다 */
const BLACK = /^#(?:212121|000)/;

export const drawIcon = (ctx: CanvasRenderingContext2D, icon: string, color: string) => {
  let shapes = cache.get(icon);
  if (!shapes) {
    shapes = readIcon(icon);
    cache.set(icon, shapes);
  }
  shapes.forEach(({ path, fill, evenOdd, stroke, width, moves, gradient }) => {
    ctx.save();
    moves.forEach((one) => move(ctx, one));
    if (fill !== "none") {
      if (gradient) {
        const paint = ctx.createLinearGradient(...gradient.line);
        gradient.stops.forEach(([at, stop]) => paint.addColorStop(at, stop));
        ctx.fillStyle = paint;
      } else ctx.fillStyle = fill && fill !== "currentColor" && !BLACK.test(fill) ? fill : color;
      ctx.fill(path, evenOdd ? "evenodd" : "nonzero");
    }
    if (stroke && stroke !== "none") {
      ctx.strokeStyle = stroke === "currentColor" ? color : stroke;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke(path);
    }
    ctx.restore();
  });
};
