/**
 * 템플릿 본문 하나를 고치는 화면. 새로 만들 때와 같은 편집기를 쓴다: 활동은 활동 만들기, 양식은 양식 편집기, 문서는 글 편집기.
 * 편집기들은 서버 대신 여기서 준 본문을 읽고, 저장을 누르면 고친 본문을 돌려준다(FormSource, EditorSource).
 */
import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Loading from "components/loading/Loading";
import base from "components/template/template.module.scss";
import { EditorSource, TEditorForm } from "editor/editorSource";
import useEditorStore from "editor/store/useEditorStore";
import useLeaveGuard, { leaveMessage } from "hooks/useLeaveGuard";
import { COPY_FORM_ID, FormSource, TFormBody } from "pages/boards/altBoard/formSource";
import { TBoard } from "types/board";
import { TTemplateKind } from "types/template";
import CopyBar from "./CopyBar";
import { TITLE_MAX } from "./copyDraft";
import style from "./copy.module.scss";

/** 편집기는 무겁다. 사본을 고칠 때 비로소 불러온다 */
const AltFormBuilder = lazy(() => import("pages/boards/altBoard/AltFormBuilder"));
const FormEditor = lazy(() => import("editor/Editor"));
const MarkdownEditor = lazy(() => import("components/markdown/MarkdownEditor"));

/** 템플릿에는 보드가 없다. 결재할 사람도 고르지 않는다 */
const NO_BOARD = { _id: "", name: "", circulationCandidates: [] } as unknown as TBoard;

type Props = {
  kind: TTemplateKind;
  payload: any;
  /** 고친 본문을 받는다. false면 저장하지 않은 것으로 남는다 */
  onSave: (payload: any) => Promise<boolean>;
  saveLabel: string;
  onClose: () => void;
};

type TSaveProps = { onClick: () => void; disabled: boolean };
const SaveButton = ({ label, onClick, disabled }: TSaveProps & { label: string }) => (
  <button type="button" className={base.primaryBtn} disabled={disabled} onClick={onClick}>
    {label}
  </button>
);

const ActivityEditor = ({ payload, onSave, saveLabel, onClose }: Props) => {
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const dirty = useRef(false);
  const source = useMemo(
    () => ({
      // 활동 만들기는 이 칸들이 늘 있다고 본다. 본문에 없는 것은 비워 둔다
      form: { title: "", description: "", fields: [], rubrics: [], approvalGroups: [], settings: { allowResubmit: false }, ...payload } as TFormBody,
      save: ({ title, description, fields, rubrics, approvalGroups, settings, output }: TFormBody) => onSave({ ...payload, title, description, fields, rubrics, approvalGroups, settings, output: output ?? undefined }),
      saveButton: (props: TSaveProps) => <SaveButton label={saveLabel} {...props} />,
      bar,
      dirty,
    }),
    [payload, onSave, saveLabel, bar],
  );
  return (
    <>
      <CopyBar title={payload?.title} slotRef={setBar} onBack={() => (!dirty.current || window.confirm(leaveMessage())) && onClose()} />
      <div className={style.scroll}>
        <FormSource.Provider value={source}>
          <AltFormBuilder board={NO_BOARD} formId={COPY_FORM_ID} onBack={onClose} />
        </FormSource.Provider>
      </div>
    </>
  );
};

const AdminFormEditor = ({ payload, onSave, saveLabel, onClose }: Props) => {
  const source = useMemo(
    () => ({
      form: payload as TEditorForm,
      save: (form: TEditorForm) => onSave(form),
      onBack: () => (!useEditorStore.getState().getIsDirty() || window.confirm(leaveMessage())) && onClose(),
      saveButton: (props: TSaveProps) => <SaveButton label={saveLabel} {...props} />,
    }),
    [payload, onSave, saveLabel, onClose],
  );
  return (
    <EditorSource.Provider value={source}>
      <FormEditor id={COPY_FORM_ID} />
    </EditorSource.Provider>
  );
};

const DocEditor = ({ payload, onSave, saveLabel, onClose }: Props) => {
  const { t } = useTranslation("common");
  const [title, setTitle] = useState(String(payload?.title ?? ""));
  const [content, setContent] = useState(String(payload?.content ?? ""));
  const [busy, setBusy] = useState(false);
  /** 저장한 뒤의 글. 편집기가 글을 다시 적어 돌려주는 것은 고친 것이 아니다(onUserEdit) */
  const [edited, setEdited] = useState(false);
  useLeaveGuard(() => edited);
  const save = async () => {
    setBusy(true);
    if (await onSave({ ...payload, title: title.trim(), content })) setEdited(false);
    setBusy(false);
  };
  return (
    <>
      <CopyBar title={title} onBack={() => (!edited || window.confirm(leaveMessage())) && onClose()}>
        <SaveButton label={saveLabel} disabled={busy || !title.trim() || !content.trim()} onClick={save} />
      </CopyBar>
      <div className={style.doc}>
        <input
          className={style.docTitle}
          value={title}
          maxLength={TITLE_MAX}
          aria-label={t("template.name")}
          onChange={(e) => {
            setTitle(e.target.value);
            setEdited(true);
          }}
        />
        <MarkdownEditor value={content} onChange={setContent} onUserEdit={() => setEdited(true)} fill pageViewDefault title={title} />
      </div>
    </>
  );
};

const PartEditor = (props: Props) => {
  const Editor = props.kind === "boardPost" ? DocEditor : props.kind === "boardActivity" ? ActivityEditor : AdminFormEditor;
  return (
    <Suspense fallback={<Loading />}>
      <Editor {...props} />
    </Suspense>
  );
};

export default PartEditor;
