/**
 * @file 양식 관리 화면의 템플릿 고르기(#2787): 종류(시간표·강의계획서·출력)를 골라 목록·미리 보기를 보고 적용한다.
 * 목록·미리 보기·삭제는 공용 창(components/template/TemplatePicker)이 한다.
 * 같은 종류에 같은 이름의 양식이 있으면 파일 올리기와 같은 규칙(utils/formImport)으로 겹치지 않는 이름을 붙인다.
 */
import { useState } from "react";
import i18n from "i18n";
import TemplatePicker from "components/template/TemplatePicker";
import pickerStyle from "components/template/template.module.scss";
import { useAuth } from "contexts/authContext";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate } from "types/template";
import { freeImportTitle } from "utils/formImport";
import {
  FORM_TEMPLATE_KINDS,
  TFormTemplateKind,
  formTemplateApplyData,
  formTemplatePreviewRows,
} from "./formTemplates";

/** 종류 단추: 긴 이름(영어 Timetable)이 줄바꿈되지 않게 글 길이만큼 차지한다 */
const KIND_BUTTON_STYLE = {
  flex: "1 1 auto",
  padding: "0 10px",
  whiteSpace: "nowrap",
} as const;

type Props = {
  /** 처음 보일 종류(열려 있던 탭) */
  initialKind: TFormTemplateKind;
  /** 양식 목록을 다시 읽어 돌려준다. 이름이 겹치는지 볼 때 쓴다 */
  loadForms: () => Promise<{ title?: string; type?: string }[] | undefined>;
  /** 양식을 만든 뒤. 부르는 쪽이 창을 닫고 목록을 다시 그린다 */
  onApplied: (form: { title?: string }, kind: TFormTemplateKind) => void;
  onClose: () => void;
};

const FormTemplatePicker = ({
  initialKind,
  loadForms,
  onApplied,
  onClose,
}: Props) => {
  const { currentSchool } = useAuth();
  const TemplateAPI = useTemplateAPI();
  const [kind, setKind] = useState<TFormTemplateKind>(initialKind);

  const apply = async (template: TTemplate) => {
    const forms = (await loadForms()) || [];
    const title = freeImportTitle(template.title, kind, forms);
    const { form } = await TemplateAPI.CApplyTemplate({
      params: { _id: template._id },
      data: formTemplateApplyData(kind, title, currentSchool?._id),
    });
    onApplied(form || { title }, kind);
  };

  return (
    <TemplatePicker
      kind={kind}
      previewRows={formTemplatePreviewRows}
      onApply={apply}
      onClose={onClose}
      toolbar={
        <div
          className={pickerStyle.scopeGroup}
          role="radiogroup"
          aria-label={i18n.t("admin:forms.tplKind")}
        >
          {FORM_TEMPLATE_KINDS.map((one) => (
            <button
              key={one}
              type="button"
              role="radio"
              aria-checked={kind === one}
              className={`${pickerStyle.scopeBtn} ${kind === one ? pickerStyle.scopeBtnOn : ""}`}
              style={KIND_BUTTON_STYLE}
              onClick={() => setKind(one)}
            >
              {i18n.t(`admin:forms.type.${one}`)}
            </button>
          ))}
        </div>
      }
    />
  );
};

export default FormTemplatePicker;
