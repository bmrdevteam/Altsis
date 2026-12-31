/** 양식 저장: 보내기, 저장 표시, 다른 사람이 먼저 저장했을 때의 덮어쓰기와 사본. useEditorStore가 다른 동작과 함께 펼쳐 쓴다. */
import i18n from "i18n";
import { ALERT_ERROR } from "../../hooks/useAPIv2";
import type { EditorBlock, EditorStore, SaveConflict } from "../types";

type Set = (edit: (state: EditorStore) => void) => void;
type SaveActions = Pick<EditorStore, "saveForm" | "overwriteSaved" | "saveAsCopy" | "clearSaveConflict" | "markSaved">;

/**
 * Serialized title + blocks. Used both as an undo snapshot and to compare
 * against the last save, so "dirty" is one string comparison.
 */
export function contentFingerprint(title: string, blocks: EditorBlock[]) {
  return JSON.stringify({ title, blocks });
}

/** 다른 사람이 먼저 저장해 거절된 것이면 그 사람과 때, 다른 오류면 null */
function conflictOf(err: any): SaveConflict | null {
  const { status, data } = err?.response ?? {};
  if (status !== 409 || data?.message !== "FORM_SAVED_ELSEWHERE") return null;
  return { contentTag: data.contentTag, savedAt: data.savedAt, userName: data.userName };
}

export const createSaveActions = (set: Set, get: () => EditorStore): SaveActions => ({
  saveForm: async (FormAPI: any) => {
    const { formId, title, blocks, isSaving, contentTag } = get();
    if (isSaving) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      get().showToast(i18n.t("editor:form.titleBeforeSave"), "error");
      return;
    }

    set((state) => {
      state.isSaving = true;
      if (state.title !== trimmedTitle) {
        state.title = trimmedTitle;
      }
    });

    try {
      const saved = await FormAPI.UForm({
        params: { _id: formId },
        data: {
          title: trimmedTitle,
          data: blocks,
          ...(contentTag && { baseTag: contentTag }),
        },
      });
      if (saved === false) return; // 사본을 올리지 않고 돌아왔다(editorSource)
      if (get().formId !== formId) return; // 저장하는 사이 다른 양식을 열었다
      get().markSaved(contentFingerprint(trimmedTitle, blocks), saved?.form?.contentTag);
    } catch (err) {
      const conflict = conflictOf(err);
      if (conflict) {
        set((state) => {
          if (state.formId === formId) state.saveConflict = conflict;
        });
        return;
      }
      // 그림이 많아 서버가 받는 크기를 넘었다
      if ((err as any)?.response?.status === 413) {
        get().showToast(i18n.t("editor:form.tooBig"), "error");
        return;
      }
      console.error("Failed to save form:", err);
      ALERT_ERROR(err);
    } finally {
      set((state) => {
        if (state.formId === formId) state.isSaving = false;
      });
    }
  },

  overwriteSaved: async (FormAPI) => {
    set((state) => {
      if (!state.saveConflict) return;
      // 알린 내용을 보고 덮는 것이다. 그 뒤에 또 저장한 사람이 있으면 다시 알린다.
      state.contentTag = state.saveConflict.contentTag;
      state.saveConflict = null;
    });
    await get().saveForm(FormAPI);
  },

  saveAsCopy: async (FormAPI) => {
    const { formId, title, blocks, isSaving } = get();
    if (isSaving) return null;
    const setSaving = (saving: boolean) =>
      set((state) => {
        if (state.formId === formId) state.isSaving = saving;
      });
    setSaving(true);
    try {
      const { form } = await FormAPI.CCopyForm({ params: { _id: formId }, data: { title: title.trim(), data: blocks } });
      if (get().formId !== formId) return null;
      // 고치던 것이 사본에 다 있으니, 사본으로 옮겨 갈 때 「저장 안 함」을 묻지 않는다.
      get().markSaved(contentFingerprint(title, blocks));
      get().clearSaveConflict();
      return get().isDirty ? null : String(form._id);
    } catch (err) {
      ALERT_ERROR(err);
      return null;
    } finally {
      setSaving(false);
    }
  },

  clearSaveConflict: () => {
    set((state) => {
      state.saveConflict = null;
    });
  },

  markSaved: (sent, contentTag) => {
    set((state) => {
      if (contentTag) state.contentTag = contentTag;
      state.savedFingerprint = sent;
      state.isDirty = contentFingerprint(state.title, state.blocks) !== sent;
      state.lastSavedAt = Date.now();
    });
  },
});
