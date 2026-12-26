import type { TLook } from "../looks";
import { coverArt } from "./deckArt";
import { PAGE, TPart, TPoint } from "./deckShapes";

type TShape = { shape: string; x: number; y: number; w: number; h: number; fill?: string | TShade; stroke?: { color: string; widthPt: number }; geometry?: { commands: { op: TPoint[0]; points: number[] }[] } };
type TShade = { angleDeg: number; stops: { offset: number; color: string }[] };

const PX_PER_PT = 4 / 3;

/** 발표 표지의 그림을 SVG로. 홈페이지 첫머리와 고르는 창의 작은 그림이 같은 그림을 쓴다. */
export const artSvg = (look: TLook): string => {
  const defs: string[] = [];
  const paint = (fill: TShape["fill"]) => {
    if (!fill || typeof fill === "string") return fill ?? "none";
    const id = `art-${look.id}-${defs.length}`;
    const stops = fill.stops.map(({ offset, color }) => `<stop offset="${offset}" stop-color="${color}"/>`).join("");
    defs.push(`<linearGradient id="${id}" gradientTransform="rotate(${fill.angleDeg})">${stops}</linearGradient>`);
    return `url(#${id})`;
  };
  const draw = (part: TPart) => {
    const { shape, x, y, w, h, fill, stroke, geometry } = part as TShape;
    const look = `fill="${paint(fill)}"${stroke ? ` stroke="${stroke.color}" stroke-width="${Math.round(stroke.widthPt * PX_PER_PT)}"` : ""}`;
    if (geometry) return `<path transform="translate(${x} ${y})" d="${geometry.commands.map(({ op, points }) => op + points.map((n) => Math.round(n * 10) / 10).join(" ")).join("")}" ${look}/>`;
    if (shape === "ellipse") return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" ${look}/>`;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${look}/>`;
  };
  const body = coverArt(look).map(draw).join("");
  return `<svg class="art" viewBox="0 0 ${PAGE.w} ${PAGE.h}" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${body}</svg>`;
};
