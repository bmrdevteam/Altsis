import type { TDeckLook } from "../deckLooks";
import type { TLook } from "../looks";
import { drawPage } from "./deck";
import { coverArt } from "./deckArt";
import { PAGE, rect, TPart, TPoint } from "./deckShapes";

type TShape = { shape: string; x: number; y: number; w: number; h: number; fill?: string | TShade; stroke?: { color: string; widthPt: number; dash?: string }; geometry?: { commands: { op: TPoint[0]; points: number[] }[] } };
type TShade = { angleDeg: number; stops: { offset: number; color: string }[] };

const PX_PER_PT = 4 / 3;

const svgOf = (name: string, parts: TPart[]): string => {
  const defs: string[] = [];
  const paint = (fill: TShape["fill"]) => {
    if (!fill || typeof fill === "string") return fill ?? "none";
    const id = `art-${name}-${defs.length}`;
    const stops = fill.stops.map(({ offset, color }) => `<stop offset="${offset}" stop-color="${color}"/>`).join("");
    defs.push(`<linearGradient id="${id}" gradientTransform="rotate(${fill.angleDeg})">${stops}</linearGradient>`);
    return `url(#${id})`;
  };
  const draw = (part: TPart) => {
    const { shape, x, y, w, h, fill, stroke, geometry } = part as TShape;
    const look = `fill="${paint(fill)}"${stroke ? ` stroke="${stroke.color}" stroke-width="${Math.round(stroke.widthPt * PX_PER_PT)}"${stroke.dash ? ' stroke-dasharray="12 9"' : ""}` : ""}`;
    if (geometry) return `<path transform="translate(${x} ${y})" d="${geometry.commands.map(({ op, points }) => op + points.map((n) => Math.round(n * 10) / 10).join(" ")).join("")}" ${look}/>`;
    if (shape === "ellipse") return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" ${look}/>`;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${look}/>`;
  };
  const body = parts.map(draw).join("");
  return `<svg class="art" viewBox="0 0 ${PAGE.w} ${PAGE.h}" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${body}</svg>`;
};

/** 발표 표지의 그림을 SVG로. 홈페이지 첫머리와 고르는 창의 작은 그림이 같은 그림을 쓴다. */
export const artSvg = (look: TLook): string => svgOf(look.id, coverArt(look));

/** 발표에만 있는 스타일의 표지에서 글을 뺀 그림 */
export const deckArtSvg = (look: TDeckLook): string => {
  const { background, elements } = drawPage({ kind: "cover", kicker: "", title: "", sub: "", foot: "" }, look, 0);
  return svgOf(`deck-${look.id}`, [rect(0, 0, PAGE.w, PAGE.h, background), ...elements]);
};
