/**
 * MarkdownEditor의 props와 편집 판단 도우미.
 */
import type { Transaction } from "@tiptap/pm/state";
import type { AnyExtension } from "@tiptap/core";
import type { ExtraTool } from "./InsertTools";

export type MathDialogState =
  | null
  | { kind: "insert" }
  | {
      kind: "edit";
      latex: string;
      mathMode: "inline" | "block";
      pos: number;
    };

export type MarkdownEditorProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minHeight?: string;
  onImageUpload?: (file: File) => Promise<string | null>;
  onFileDrop?: (files: File[]) => void;
  draftKey?: string;
  title?: string;
  /** 문서 한 편을 쓰는 편집기(보드 글쓰기 등)면 쪽 보기로 연다. */
  pageViewDefault?: boolean;
  /** 도구 줄에 말로 쓰기를 둔다(문서 한 편을 쓰는 화면) */
  voice?: boolean;
  /** 담긴 칸의 높이를 채운다. 도구 줄은 제자리에 두고 본문만 스크롤한다. */
  fill?: boolean;
  onDraftRestore?: (data: { content: string; title?: string }) => void;
  searchMentionUsers?: (query: string) => Promise<any[]>;
  /** 화면이 「삽입」에 더하는 도구 */
  toolbarMoreItems?: ExtraTool[];
  /** 그 화면에서만 쓰는 노드. 처음 준 것을 끝까지 쓴다 */
  extraExtensions?: AnyExtension[];
  /**
   * 사용자가 직접 내용을 고쳤을 때 부른다(입력, 붙여넣기, 마크다운 창 입력, 임시 저장 복원).
   * 불러온 값을 넣거나 유튜브·수식 변환처럼 프로그램이 바꾼 경우는 부르지 않는다.
   * 나가기 경고처럼 "고친 게 있는지"를 알아야 하는 곳에서 쓴다.
   */
  onUserEdit?: () => void;
};

/**
 * 사용자가 직접 고친 거래인지. 불러온 값 넣기·특수 노드 변환·이미지 업로드 치환처럼
 * 프로그램이 바꾼 거래는 addToHistory=false로 표시되므로 빼고 센다.
 */
export const isUserEditTransaction = (tr?: Transaction | null) =>
  !!tr?.docChanged && tr.getMeta("addToHistory") !== false;
