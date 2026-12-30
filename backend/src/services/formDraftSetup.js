/**
 * 설정 카드에서 고른 형태(shape)와 스타일(formLook)을 양식 초안에 쓴다. 양식 스킬(aiSkills.js)이 부른다. No DB.
 *
 * - 형태는 새로 만들 때만 본다. 열린 양식이 있으면 그 종류가 먼저다: 종류가 다른 형태는 쓰지 않고 답에서 알린다. 열린 양식이 없으면 형태가 종류를 정한다.
 * - 스타일을 고르지 않았으면("auto"·"plain"·없음) 전과 같다. 다만 스타일을 입은 양식을 다듬을 때 "auto"면 새로 넣은 블록과 칸을 그 스타일에 맞춘다.
 */
import { draftShape, formExemplarNote, formShapeType } from "./aiAlterPublic.js";
import { DOC_LOOKS, findLook } from "./aiDrafts/kernel/sampleLooks.js";
import { FORM_DRAFT_TYPE_LABELS } from "./formDraft.js";
import { applyFormOps } from "./formDraftApply.js";
import { formDressOps, wornFormLook } from "./formDress.js";

const idsIn = (blocks) => new Set(blocks.flatMap(({ id, data }) => [id, ...(Array.isArray(data?.table) ? data.table.flat().map((cell) => cell?.id) : [])]).map(String));

/**
 * @param {object} context 카드가 보낸 shape·formLook과 지금 양식(formId·formType·currentBlocks)
 * @param {{ refine: boolean, blocks: object[] }} turn
 */
export const readFormSetup = (context, { refine, blocks }) => {
  const shape = refine ? null : draftShape("form", context.shape);
  const type = shape ? formShapeType(shape.id) : "";
  const isOpen = Boolean(context.formType) && Boolean(context.formId || blocks.length);
  const look = findLook(DOC_LOOKS, context.formLook);
  const worn = !look && refine && context.formLook === "auto" ? wornFormLook(blocks) : "";
  const lookId = look?.id || worn;

  return {
    /** 고른 스타일이 있는가(글을 고칠 곳이 없어도 입힌다) */
    look,
    /** 형태가 정하는 양식 종류. 열린 양식이 있으면 "" */
    formType: isOpen ? "" : type,
    /** 지시문에 덧붙일 견본. 형태를 고르지 않았거나 종류가 다르면 "" */
    note: (formType) => (shape && type === formType ? `\n\n${formExemplarNote(shape.id)}` : ""),
    /** 답에 덧붙일 말 */
    says: (formType) =>
      [
        shape && type !== formType && `열려 있는 양식은 ${FORM_DRAFT_TYPE_LABELS[formType]} 양식이라 「${shape.name}」 형태를 쓰지 않았습니다. 이 형태는 ${FORM_DRAFT_TYPE_LABELS[type]} 양식에서 만들 수 있습니다.`,
        look && `「${look.name}」 스타일을 입혔습니다.`,
      ]
        .filter(Boolean)
        .join(" "),
    /** 다 만든 초안에 스타일을 입힌다. 글과 자료 칸의 내용은 그대로다. */
    dress: (draft) => {
      if (!lookId) return draft;
      if (draft.writeMode !== "refine") return { ...draft, blocks: applyFormOps(draft, { ops: formDressOps(draft.blocks, lookId) }).blocks };
      const after = applyFormOps({ title: "", blocks }, { ops: draft.ops }).blocks;
      const known = idsIn(blocks);
      const ops = formDressOps(after, lookId, look ? undefined : (id) => !known.has(String(id)));
      return { ...draft, ops: [...draft.ops, ...ops] };
    },
  };
};
