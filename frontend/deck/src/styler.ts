import type { Op } from "@genoffice/pptx-ops";
import type { TableRenderNode } from "@genoffice/pptx-render";
import {
  buildPatchedCellParagraphs,
  type CellParagraphPatch,
  type TableCellSelection,
} from "ieum/apps/slides/src/renderer/table-selection.ts";
import {
  applySelectionFontFamily,
  applySelectionParagraphFormat,
  resizeSelectionFont,
  restoreEditSelection,
  setSelectionFontSizePt,
} from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";
import { DeckDesk } from "./desk";
import type { TAlign } from "./pick";
import { markBullet, stepAhead, styleAhead } from "./typing";

const EMU_PER_PT = 12700;
const COMMANDS = { bold: "bold", italic: "italic", underline: "underline", strike: "strikeThrough" } as const;

/** 고른 것의 모양을 바꾸는 일 */
export class DeckStyler extends DeckDesk {
  /** 글을 치는 동안이면 고른 글자나 앞으로 칠 글에, 칸을 골랐으면 그 칸에, 아니면 고른 요소 전체에 */
  private format(typing: () => void, cell: CellParagraphPatch, op: Op) {
    const { cells, pick } = this.state;
    if (pick?.typing) {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement && active.isContentEditable)) restoreEditSelection();
      typing();
      return this.set({});
    }
    if (cells) return this.patchCells(cells, cell);
    const { op: name, ...fields } = op;
    return void this.each(name, fields);
  }
  protected patchCells({ sourceId, cells }: TableCellSelection, patch: CellParagraphPatch) {
    const table = this.node(sourceId) as TableRenderNode | undefined;
    const ops = cells.flatMap(({ row, col }): Op[] => {
      const cell = table?.cells.find((item) => item.row === row && item.col === col);
      const paragraphs = cell && buildPatchedCellParagraphs(cell, this.slide!.scale, patch);
      return paragraphs ? [{ op: "setTableCell", ...this.at(sourceId), row, col, paragraphs }] : [];
    });
    this.deck.run(ops);
  }

  toggle(name: keyof typeof COMMANDS) {
    const on = !this.state.pick?.[name];
    this.format(() => document.execCommand(COMMANDS[name]), { [name]: on }, { op: "setFont", font: { [name]: on } });
  }
  resizeText(step: 1 | -1) {
    const fontSizeStep = { dir: step, mode: "ladder" as const };
    this.format(() => stepAhead(step) || resizeSelectionFont(step), { fontSizeStep }, { op: "setFont", font: { fontSizeStep } });
  }
  setSize(size: number) {
    this.format(
      () => styleAhead({ size: () => size }) || setSelectionFontSizePt(size),
      { fontSizePt: size },
      { op: "setFont", font: { fontSizePt: size } },
    );
  }
  setFont(fontFamily: string) {
    this.format(
      () => styleAhead({ font: fontFamily }) || applySelectionFontFamily(fontFamily),
      { fontFamily },
      { op: "setFont", font: { fontFamily } },
    );
  }
  setColor(color: string) {
    const paint = () => {
      if (styleAhead({ color })) return;
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand("foreColor", false, color);
    };
    this.format(paint, { color }, { op: "setFont", font: { color } });
  }
  setAlign(align: TAlign) {
    const command = { left: "justifyLeft", center: "justifyCenter", right: "justifyRight", justify: "justifyFull" }[align];
    this.format(() => document.execCommand(command), { align }, { op: "setParagraphFormat", format: { align } });
  }
  /** 글머리 점(char)이나 번호(number)를 켜고 끈다 */
  toggleBullet(kind: "char" | "number" = "char") {
    const { pick } = this.state;
    const bullet = pick?.bullet && pick.numbered === (kind === "number") ? "none" : kind;
    this.format(() => markBullet(bullet), { bullet }, { op: "setParagraphFormat", format: { bullet } });
  }
  /** 줄 간격(%). 100이 한 줄 */
  setLineSpacing(lineSpacingPct: number) {
    const format = { lineSpacingPct };
    this.format(() => applySelectionParagraphFormat(format), format, { op: "setParagraphFormat", format });
  }
  /** 칸을 골랐으면 그 칸만 칠한다 */
  setFill(color: string | null) {
    this.settle();
    const { cells, selected, pick } = this.state;
    if (pick?.kind === "table") {
      const target = cells?.sourceId ?? selected[0]!;
      this.deck.run([{ op: "setTableStyle", ...this.at(target), shadingColor: color ?? "none", ...(cells && { cells: cells.cells }) }]);
    } else this.each("setFill", { fill: color ?? "none" });
  }
  setStroke(color: string | null, points = 1.5) {
    this.settle();
    this.each("setStroke", { stroke: color && { color, widthEmu: Math.round(points * EMU_PER_PT) } });
  }
}
