import { useState } from "react";
import type { TItemValues } from "utils/subjectItems";

/** 한 줄: 교과목 칸들과 그 이름에 붙은 항목 값 */
export type TRow = { cells: string[]; values: TItemValues };
export type TDraft = TRow;

/** 줄을 고치는 두 모양(PC의 표 안, 휴대폰의 창)이 함께 받는 것 */
export type TEditorProps = {
  /** 교과목 칸의 머리글 */
  heads: string[];
  /** 항목 이름 */
  labels: string[];
  /** 이름은 두고 항목 값만 고친다(교과) */
  fixed: boolean;
  busy: boolean;
  onSave: (draft: TDraft) => void;
  onCancel: () => void;
};

export const useDraft = (row: TRow | undefined, columns: number) => {
  const [draft, setDraft] = useState<TDraft>(() => ({ cells: row?.cells ?? Array(columns).fill(""), values: row?.values ?? {} }));
  return {
    draft,
    setCell: (index: number, text: string) => setDraft((prev) => ({ ...prev, cells: prev.cells.map((cell, i) => (i === index ? text : cell)) })),
    setValue: (label: string, text: string) => setDraft((prev) => ({ ...prev, values: { ...prev.values, [label]: text } })),
    /** 칸이 모두 비면 저장하지 않는다. 마지막 칸(과목)이 비면 항목을 붙일 이름이 없다. */
    ready: draft.cells.some((cell) => cell.trim()) && (draft.cells[draft.cells.length - 1].trim() !== "" || !Object.values(draft.values).some((v) => v.trim())),
  };
};
