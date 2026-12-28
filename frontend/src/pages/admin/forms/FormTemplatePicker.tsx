/**
 * @file 양식 관리 화면의 「템플릿」(#2787): 공용 템플릿 창을 양식이 먼저 보이게 연다. 열려 있던 탭의 종류가 맨 앞에 온다.
 * 같은 종류에 같은 이름의 양식이 있으면 파일 올리기와 같은 규칙(utils/formImport)으로 겹치지 않는 이름을 붙인다.
 *
 * 양식 세트(#2791)는 넣기 전에 들어갈 것·건너뛸 것을 보이는 창(components/template/page/ApplyDialog)이 적용한다. 여기서는 만들기만 더한다.
 *
 * 작성자의 「수정」(#2818)에서 내용을 바꿀 때: 양식 템플릿은 같은 종류의 양식 하나를, 꾸러미는 담을 것들을 다시 고른다.
 */
import { useState } from "react";
import i18n from "i18n";
import TemplatePage from "components/template/page/TemplatePage";
import PackCreateDialog from "components/template/PackCreateDialog";
import {
  TPackSource,
  TPackSourceForm,
} from "components/template/PackContentPicker";
import PackEditContent from "components/template/PackEditContent";
import SourceSelect from "components/template/SourceSelect";
import { packSeasonsOf } from "components/template/usePackApply";
import pickerStyle from "components/template/template.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate } from "types/template";
import { freeImportTitle } from "utils/formImport";
import {
  FORM_TEMPLATE_KINDS,
  TFormTemplateKind,
  formTemplateApplyData,
  isFormTemplateKind,
} from "./formTemplates";

type TListedForm = {
  _id?: string;
  title?: string;
  type?: string;
  archived?: boolean;
};

type Props = {
  /** 맨 앞에 놓을 종류(열려 있던 탭) */
  initialKind: TFormTemplateKind;
  /** 양식 목록을 다시 읽어 돌려준다. 이름이 겹치는지 볼 때 쓴다 */
  loadForms: () => Promise<TListedForm[] | undefined>;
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
  const { currentSchool, currentSeason } = useAuth();
  const { SchoolAPI, SeasonAPI } = useAPIv2();
  const TemplateAPI = useTemplateAPI();
  const schoolId: string = currentSchool?._id ?? "";

  const [packSource, setPackSource] = useState<TPackSource | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  /** 양식 세트를 만들 자료(지금 학교의 설정)를 읽는 중 */
  const [reading, setReading] = useState(false);

  const applyForm = async (
    template: TTemplate,
    formKind: TFormTemplateKind,
  ) => {
    const forms = (await loadForms()) || [];
    const title = freeImportTitle(template.title, formKind, forms);
    const { form } = await TemplateAPI.CApplyTemplate({
      params: { _id: template._id },
      data: formTemplateApplyData(formKind, title, currentSchool?._id),
    });
    onApplied(form || { title }, formKind);
  };

  /** 양식 목록에서 템플릿으로 담을 수 있는 것(보관하지 않은 시간표·강의계획서·출력) */
  const listForms = async (): Promise<TPackSourceForm[]> =>
    ((await loadForms()) || []).flatMap((form) =>
      form._id && form.title && isFormTemplateKind(form.type) && !form.archived
        ? [{ _id: form._id, title: form.title, type: form.type }]
        : [],
    );

  /** 양식 세트에 담을 수 있는 지금 학교의 설정: 기록 양식 이름, 양식들, 학기마다의 평가 양식 */
  const readPackSource = async (): Promise<TPackSource> => {
    const [{ school }, forms, { seasons }] = await Promise.all([
      SchoolAPI.RSchool({ params: { _id: schoolId } }),
      listForms(),
      SeasonAPI.RSeasons({ query: { school: schoolId } }),
    ]);
    return {
      schoolId,
      recordForms: (school.formArchive ?? []).map((item) => item.label),
      forms,
      seasons: packSeasonsOf(seasons),
      defaultSeasonId: seasons.some(({ _id }) => _id === currentSeason?._id)
        ? currentSeason?._id
        : seasons[0]?._id,
    };
  };

  const openPackCreate = async () => {
    setReading(true);
    try {
      setPackSource(await readPackSource());
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setReading(false);
    }
  };

  return (
    <>
      <TemplatePage
        tab="form"
        firstGroup={initialKind}
        reloadKey={reloadKey}
        here={{
          kinds: FORM_TEMPLATE_KINDS,
          apply: async (template) => {
            if (isFormTemplateKind(template.kind))
              await applyForm(template, template.kind);
          },
          editContent: (template, onChange) => (
            <SourceSelect
              load={async () =>
                (await listForms()).filter(
                  (form) => form.type === template.kind,
                )
              }
              onChange={onChange}
            />
          ),
        }}
        packContent={(onChange) => (
          <PackEditContent load={readPackSource} onChange={onChange} />
        )}
        // 양식 세트를 넣으면 뒤의 양식 목록에 새 양식이 보이게
        onApplied={({ kind }) => {
          if (kind === "pack") loadForms();
        }}
        extra={{
          tab: "pack",
          node: (
            <button
              type="button"
              className={pickerStyle.outlineBtn}
              disabled={!schoolId || reading}
              onClick={openPackCreate}
            >
              {i18n.t("common:template.pack.create")}
            </button>
          ),
        }}
        onClose={onClose}
      />
      {packSource && (
        <PackCreateDialog
          schoolId={schoolId}
          recordForms={packSource.recordForms}
          seasons={packSource.seasons}
          defaultSeasonId={packSource.defaultSeasonId}
          forms={packSource.forms}
          onSaved={() => {
            setPackSource(null);
            setReloadKey((n) => n + 1);
            alert(i18n.t("common:template.pack.saved"));
          }}
          onClose={() => setPackSource(null)}
        />
      )}
    </>
  );
};

export default FormTemplatePicker;
