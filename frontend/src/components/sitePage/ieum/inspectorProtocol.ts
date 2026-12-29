/** From ieumoffice (apps/html/src/renderer/preview/inspector-protocol.ts), changed for Altsis. See NOTICE. */

/** effective styles of the selected element (px numbers without unit, colours as #rrggbb, '' when transparent) */
export interface ComputedSnapshot {
  color: string;
  fontSize: string;
  fontWeight: string;
  fontStyle: string;
  textAlign: string;
  background: string;
  /** computed `background-image` ('none', gradients, url(...) layers) */
  backgroundImage: string;
  width: string;
  height: string;
  borderRadius: string;
  padding: string;
  opacity: string;
  /** authored inline values (what set_style writes back), not the resolved matrix / px */
  transform: string;
  marginLeft: string;
  marginRight: string;
  objectFit: string;
  /** only on <img> */
  image?: { src: string; alt: string; naturalWidth: number; naturalHeight: number };
}

export interface ElementRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ElementFingerprint {
  sid: number;
  tag: string;
  className: string;
  rect: ElementRect;
  computed: ComputedSnapshot;
  /** the element's text edits in place (single run, or text mixed with phrasing children) */
  inlineEditable: boolean;
}

/** a range inside one direct text run of an element, counted in decoded characters */
export interface TextRange {
  sid: number;
  /** index among the element's direct child text nodes */
  textNodeIndex: number;
  start: number;
  end: number;
}

export type InspectorCommand =
  "delete" | "parent" | "next" | "prev" | "child" | "bold" | "italic" | "escape" | "undo" | "redo" | "moveUp" | "moveDown" | "duplicate";

/** what a text edit writes to the source when it ends */
export type TextEditCommit =
  | { type: "gx:textEditCommit"; sid: number; textNodeIndex: number; newText: string }
  /** rich inline edit (text mixed with <strong> / <a> / <br> children): the whole inner HTML, data-gx-sid stripped */
  | { type: "gx:htmlEditCommit"; sid: number; html: string };

export type FromInspector =
  | TextEditCommit
  | { type: "gx:hover"; sid: number | null }
  | { type: "gx:rect"; sid: number; rect: ElementRect; computed?: ComputedSnapshot; inlineEditable?: boolean }
  | { type: "gx:select"; element: ElementFingerprint | null; dynamic: boolean }
  /** shift / ctrl+click changed what is selected alongside the gx:select element */
  | { type: "gx:multiSelect"; sids: number[] }
  /** sid null: no words are selected any more */
  | ({ type: "gx:textSelect" } & (TextRange | { sid: null }))
  /** a key or an IME changed the text that is being edited; the commit follows when the edit ends */
  | { type: "gx:typing" }
  | { type: "gx:keyCommand"; command: InspectorCommand }
  /** the selected element was put somewhere else on the page (../freeMove.ts) */
  | { type: "gx:free"; sid: number; styles: Record<string, string | null> }
  /** a resize handle was released: the frame already shows these inline styles */
  | { type: "gx:resize"; sid: number; styles: Record<string, string> }
  /** the selected element was dropped next to another one */
  | { type: "gx:moveTo"; sid: number; position: "before" | "after"; ref_sid: number }
  /** a resize or reorder drag started / ended (the host hides its chrome meanwhile) */
  | { type: "gx:drag"; active: boolean };

export interface Inspector {
  select(sid: number | null): ElementFingerprint | null;
  /** the rest of a multiple selection, after select named its first element */
  selectExtra(sids: number[]): void;
  previewStyle(sid: number, styles: Record<string, string | null>): void;
  beginTextEdit(sid: number): void;
  finishEdit(): void;
  editResult(): TextEditCommit | null;
  elementOf(sid: number): HTMLElement | null;
  refresh(): void;
  dispose(): void;
}
