import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { isSourceMode } from "components/editorModes/editorModes";
import type { TAltFormField } from "types/altForm";
import { editorOf, editorPatch, FIELD_EDITORS, losesTemplate, modesOf, TFieldEditor } from "./fieldEditor";
import SourceTemplate from "./SourceTemplate";
import style from "./editorField.module.scss";

type Props = {
  field: TAltFormField;
  onChange: (patch: Partial<TAltFormField>) => void;
  /** 이 칸은 두고 다음 자리에 새 칸을 만든다 */
  onAddNext: (patch: Partial<TAltFormField>) => void;
  /** 문서 템플릿을 고치는 칸 */
  documentTemplate: ReactNode;
  /** 참고 자료(파일·링크) */
  resources: ReactNode;
};

/** 활동 편집 화면의 에디터 칸: 에디터를 고정하거나 자유로 두고, 모드마다 템플릿을 만든다 */
const EditorFieldSettings = ({ field, onChange, onAddNext, documentTemplate, resources }: Props) => {
  const { t } = useTranslation("editor");
  const editor = editorOf(field) ?? "document";
  const modes = modesOf(editor);

  const pick = (next: TFieldEditor) => {
    if (next === editor) return;
    if (!losesTemplate(field, next)) return onChange(editorPatch(field, next));
    // 만들어 둔 템플릿을 지우지 않는다: 이 칸은 그대로 두고 새 칸을 만든다
    onAddNext({ ...editorPatch({ type: field.type }, next), label: field.label, required: field.required });
  };

  return (
    <div className={style.settings}>
      <div className={style.editors} role="radiogroup" aria-label={t("mode.label")}>
        {FIELD_EDITORS.map((item) => (
          <button key={item} type="button" role="radio" aria-checked={item === editor} onClick={() => pick(item)}>
            {t(`mode.${item}`)}
          </button>
        ))}
      </div>
      {modes.includes("document") && (
        <div>
          {modes.length > 1 && <div className={style.templateHead}>{t("mode.document")}</div>}
          {documentTemplate}
        </div>
      )}
      {modes.filter(isSourceMode).map((mode) => (
        <SourceTemplate key={mode} mode={mode} field={field} onChange={(attachments) => onChange({ attachments })} />
      ))}
      {resources}
    </div>
  );
};

export default EditorFieldSettings;
