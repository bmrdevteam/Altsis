/**
 * @file 양식 관리 화면의 템플릿 고르기(#2787): 시간표·강의계획서·출력·꾸러미 템플릿을 보고 적용한다.
 * 첫 화면·미리 보기·삭제는 공용 창(components/template/TemplatePicker)이 한다. 종류가 곧 묶음이라(#2813)
 * 종류를 따로 고르지 않고 한 화면에서 묶음마다 본다. 열려 있던 탭의 종류가 맨 앞에 온다.
 * 같은 종류에 같은 이름의 양식이 있으면 파일 올리기와 같은 규칙(utils/formImport)으로 겹치지 않는 이름을 붙인다.
 *
 * 꾸러미(#2791)도 같은 창의 한 묶음이다: 소개, 담긴 것, 들어갈 것·건너뛸 것(미리 보기), 적용, 꾸러미 만들기.
 * 꾸러미는 지금 학교에 적용하고, 이미 있는 이름은 서버가 건너뛴다(이름을 바꿔 넣지 않는다).
 *
 * 작성자의 「수정」(#2818)에서 내용을 바꿀 때: 양식 템플릿은 같은 종류의 양식 하나를, 꾸러미는 담을 것들을 다시 고른다.
 */
import { useCallback, useEffect, useState } from "react";
import FormTemplateLook from "./FormTemplateLook";
import i18n from "i18n";
import TemplatePicker from "components/template/TemplatePicker";
import PackPreview from "components/template/PackPreview";
import PackCreateDialog from "components/template/PackCreateDialog";
import {
  TPackSource,
  TPackSourceForm,
  TPackSourceSeason,
} from "components/template/PackContentPicker";
import PackEditContent from "components/template/PackEditContent";
import SourceSelect from "components/template/SourceSelect";
import pickerStyle from "components/template/template.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  PACK_PARTS,
  TPackMatch,
  TPackPlan,
  TPackTarget,
  TTemplate,
  TTemplateDetail,
} from "types/template";
import { freeImportTitle } from "utils/formImport";
import {
  FORM_TEMPLATE_KINDS,
  TFormTemplateKind,
  formTemplateApplyData,
  formTemplatePreviewRows,
  isFormTemplateKind,
} from "./formTemplates";

/** 창이 보여 주는 종류: 양식 세 종류와 꾸러미 */
const PICKER_KINDS = [...FORM_TEMPLATE_KINDS, "pack"] as const;

const renderLook = (detail: TTemplateDetail) => (
  <FormTemplateLook payload={detail.payload} />
);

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

/** 꾸러미 만들기 창에 넘길, 지금 학교의 설정(학기는 따로 읽는다) */
type TSchoolSource = { recordForms: string[]; forms: TPackSourceForm[] };

type TSeasonLike = {
  _id: string;
  year?: string;
  term?: string;
  formEvaluation?: { label: string }[];
};
const packSeasonsOf = (found: TSeasonLike[]): TPackSourceSeason[] =>
  found.map((season) => ({
    _id: season._id,
    year: season.year,
    term: season.term,
    evaluation: (season.formEvaluation ?? []).map((item) => item.label),
  }));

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

  // ── 꾸러미(#2791) ──
  /** 지금 학교의 학기들. null이면 아직 읽지 않았다 */
  const [seasons, setSeasons] = useState<TPackSourceSeason[] | null>(null);
  const [target, setTarget] = useState<TPackTarget>({
    school: schoolId,
    season: currentSeason?._id,
    parts: [...PACK_PARTS],
  });
  /** 맞추기(#2808)는 꾸러미마다 다르다. 고른 꾸러미의 것만 미리 보기·적용에 보낸다 */
  const [picked, setPicked] = useState<{
    templateId: string;
    match: TPackMatch;
  } | null>(null);
  const packTargetOf = (templateId: string): TPackTarget =>
    picked?.templateId === templateId
      ? { ...target, match: picked.match }
      : target;
  /** 방금 적용한 꾸러미와 그 결과 */
  const [applied, setApplied] = useState<{
    templateId: string;
    result: TPackPlan;
  } | null>(null);
  const [canApplyPack, setCanApplyPack] = useState(false);
  const [packSource, setPackSource] = useState<TSchoolSource | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  /** 꾸러미를 고르거나 만들 때에야 학기를 읽는다(양식 템플릿만 볼 때는 읽지 않는다) */
  const [packWanted, setPackWanted] = useState(false);
  /** 「꾸러미 만들기」를 눌렀는데 학기를 아직 읽는 중이면, 읽은 뒤에 창을 연다 */
  const [createAsked, setCreateAsked] = useState(false);

  useEffect(() => {
    if (!packWanted || seasons !== null || !schoolId) return;
    let alive = true;
    SeasonAPI.RSeasons({ query: { school: schoolId } })
      .then(({ seasons: found }) => {
        if (!alive) return;
        setSeasons(packSeasonsOf(found));
        // 지금 학기가 이 학교의 학기가 아니면(학원 관리자 등) 가장 최근 학기로 시작한다. 학기는 창에서 바꿀 수 있다
        setTarget((prev) =>
          found.some((season) => season._id === prev.season)
            ? prev
            : { ...prev, season: found[0]?._id },
        );
      })
      .catch((err) => {
        if (!alive) return;
        setSeasons([]);
        ALERT_ERROR(err);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- SeasonAPI는 그릴 때마다 새로 만들어지지만 하는 일은 같다
  }, [packWanted, seasons, schoolId]);

  const changeTarget = useCallback(
    (templateId: string, { match, ...next }: TPackTarget) => {
      setTarget(next);
      setPicked(match ? { templateId, match } : null);
      setApplied(null);
    },
    [],
  );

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

  /** 꾸러미는 창을 닫지 않고 결과(들어간 것·건너뛴 것·실패)를 그 자리에 보여 준다 */
  const applyPack = async (template: TTemplate) => {
    const { result } = await TemplateAPI.CApplyPack({
      params: { _id: template._id },
      data: packTargetOf(template._id),
    });
    setApplied({ templateId: template._id, result });
    // 뒤의 양식 목록에 새 양식이 보이게
    await loadForms();
  };

  const apply = (template: TTemplate) =>
    isFormTemplateKind(template.kind)
      ? applyForm(template, template.kind)
      : applyPack(template);

  /** 양식 목록에서 템플릿으로 담을 수 있는 것(보관하지 않은 시간표·강의계획서·출력) */
  const listForms = async (): Promise<TPackSourceForm[]> =>
    ((await loadForms()) || []).flatMap((form) =>
      form._id && form.title && isFormTemplateKind(form.type) && !form.archived
        ? [{ _id: form._id, title: form.title, type: form.type }]
        : [],
    );

  /** 지금 학교의 기록 양식 이름과 양식들 */
  const readSchoolSource = async (): Promise<TSchoolSource> => {
    const [{ school }, forms] = await Promise.all([
      SchoolAPI.RSchool({ params: { _id: schoolId } }),
      listForms(),
    ]);
    return {
      recordForms: (school.formArchive ?? []).map((item) => item.label),
      forms,
    };
  };

  const openPackCreate = async () => {
    try {
      setPackSource(await readSchoolSource());
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  /** 꾸러미의 「내용 바꾸기」가 쓸 지금 학교의 설정. 학기는 이미 읽었으면 그것을 쓴다 */
  const readPackSource = async (): Promise<TPackSource> => {
    const [source, known] = await Promise.all([
      readSchoolSource(),
      seasons
        ? seasons
        : SeasonAPI.RSeasons({ query: { school: schoolId } }).then(
            ({ seasons: found }) => packSeasonsOf(found),
          ),
    ]);
    return {
      schoolId,
      ...source,
      seasons: known,
      defaultSeasonId: target.season,
    };
  };

  const seasonsPending = seasons === null && !!schoolId;

  useEffect(() => {
    if (!createAsked || seasons === null) return;
    setCreateAsked(false);
    openPackCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 학기를 다 읽었을 때 한 번 연다
  }, [createAsked, seasons]);

  /** 꾸러미만 미리 보기를 따로 그린다. 그 밖의 종류는 공용 창의 두 보기(양식 · 칸 목록)를 쓴다 */
  const renderPack = (detail: TTemplateDetail) => {
    if (detail.kind !== "pack") return undefined;
    // 학기를 읽은 뒤에 미리 보기를 묻는다(읽기 전의 학기로 한 번 더 묻지 않게)
    if (seasonsPending)
      return (
        <div className={pickerStyle.empty}>
          {i18n.t("common:template.loading")}
        </div>
      );
    return (
      <PackPreview
        key={detail._id}
        templateId={detail._id}
        payload={detail.payload}
        seasons={seasons ?? []}
        target={packTargetOf(detail._id)}
        onTarget={(next) => changeTarget(detail._id, next)}
        result={applied?.templateId === detail._id ? applied.result : null}
        onCanApply={setCanApplyPack}
      />
    );
  };

  return (
    <>
      <TemplatePicker
        kinds={PICKER_KINDS}
        firstGroup={initialKind}
        previewRows={formTemplatePreviewRows}
        renderLook={renderLook}
        renderPreview={renderPack}
        editContent={(template, onChange) =>
          template.kind === "pack" ? (
            <PackEditContent load={readPackSource} onChange={onChange} />
          ) : (
            <SourceSelect
              load={async () =>
                (await listForms()).filter(
                  (form) => form.type === template.kind,
                )
              }
              onChange={onChange}
            />
          )
        }
        canApply={(template) =>
          template.kind !== "pack" || (canApplyPack && !seasonsPending)
        }
        reloadKey={reloadKey}
        onApply={apply}
        onSelect={(template) => {
          if (template.kind === "pack") setPackWanted(true);
        }}
        onClose={onClose}
        toolbar={
          <button
            type="button"
            className={pickerStyle.outlineBtn}
            disabled={!schoolId || createAsked}
            onClick={() => {
              setPackWanted(true);
              setCreateAsked(true);
            }}
          >
            {i18n.t("common:template.pack.create")}
          </button>
        }
      />
      {packSource && (
        <PackCreateDialog
          schoolId={schoolId}
          recordForms={packSource.recordForms}
          seasons={seasons ?? []}
          defaultSeasonId={currentSeason?._id}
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
