import { useEffect } from "react";
import { useAuth } from "contexts/authContext";
import { hasAnySchoolManagerRole } from "utils/schoolManager";
import useRegisterAlterForm from "hooks/useRegisterAlterForm";
import useUnsavedChangesGuard from "./functions/useUnsavedChangesGuard";
import useEditorShortcuts from "./functions/useEditorShortcuts";

import style from "./editor.module.scss";
import useEditorStore from "./store/useEditorStore";
import { typingProps } from "./store/typingStep";
import { useEditorSource } from "./editorSource";
import Loading from "../components/loading/Loading";
import Content from "./layout/Content";
import Header from "./layout/Header";
import Sidebar from "./layout/sidebar/Sidebar";
import { useAppNavigate } from "hooks/useAppNavigate";
import useNarrow from "hooks/useNarrow";
import InlineToolbar from "./layout/InlineToolbar";
import EditorToast from "./layout/EditorToast";
import SaveConflictPopup from "./layout/SaveConflictPopup";

type Props = { id: string };

function Editor(props: Props) {
  const { FormAPI, source } = useEditorSource();
  const { currentUser } = useAuth();
  const navigate = useAppNavigate();
  const mode = useEditorStore((s) => s.mode);
  const sidebarOpen = useEditorStore((s) => s.sidebarOpen);
  const setSidebarOpen = useEditorStore((s) => s.setSidebarOpen);
  const isLoading = useEditorStore((s) => s.isLoading);
  const loadForm = useEditorStore((s) => s.loadForm);
  const formType = useEditorStore((s) => s.formType);
  const title = useEditorStore((s) => s.title);
  const canManage = hasAnySchoolManagerRole(currentUser);

  useRegisterAlterForm({
    enabled: !isLoading && canManage && !source,
    formId: props.id,
    formType,
    label: title || "양식 문서",
    getForm: () => {
      const s = useEditorStore.getState();
      return {
        formId: s.formId || props.id,
        title: s.title,
        formType: s.formType,
        blocks: s.blocks,
        dirty: s.getIsDirty(),
      };
    },
    applyFormDraft: (next) =>
      useEditorStore.getState().applyFormDraft(next),
  });

  useUnsavedChangesGuard(!isLoading);

  // 휴대폰에서는 옆 칸이 본문을 덮으므로 접어 둔 채로 연다
  const narrow = useNarrow();
  useEffect(() => setSidebarOpen(!narrow), [narrow, setSidebarOpen]);

  /** 양식을 열지 못하면 빈 편집 화면에 두지 않고 온 곳으로 돌아간다. */
  const leave = () => (source ? source.onBack() : navigate("/admin/forms"));

  useEffect(() => {
    let gone = false;
    loadForm(props.id, FormAPI).then((opened) => {
      if (!opened && !gone) leave();
    });
    return () => {
      gone = true;
    };
  }, [props.id]);

  useEditorShortcuts(FormAPI);

  if (isLoading) {
    return (
      <div className={style.editor}>
        <Loading />
      </div>
    );
  }

  return (
    <div className={style.editor} {...typingProps}>
      <Header />
      <div style={{ position: "relative", display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
        <Content />
        {mode === "edit" && sidebarOpen && <Sidebar />}
      </div>
      {mode === "edit" && <InlineToolbar />}
      <EditorToast />
      <SaveConflictPopup />
    </div>
  );
}

export default Editor;
