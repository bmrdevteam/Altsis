/**
 * @file 양식 세트(#2791)를 지금 학교에 적용하는 일: 학기 읽기, 들어갈 것·건너뛸 것 미리 보기, 맞추기(#2808), 적용과 그 결과.
 * 양식 관리의 고르기 창(FormTemplatePicker)과 템플릿 창(components/template/page)이 함께 쓴다.
 * 이미 있는 이름은 서버가 건너뛴다(이름을 바꿔 넣지 않는다).
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { TPackSourceSeason } from "./PackContentPicker";
import PackPreview from "./PackPreview";
import style from "./template.module.scss";

type TSeasonLike = {
  _id: string;
  year?: string;
  term?: string;
  formEvaluation?: { label: string }[];
};
export const packSeasonsOf = (found: TSeasonLike[]): TPackSourceSeason[] =>
  found.map((season) => ({
    _id: season._id,
    year: season.year,
    term: season.term,
    evaluation: (season.formEvaluation ?? []).map((item) => item.label),
  }));

const usePackApply = (schoolId: string, seasonId?: string) => {
  const { t } = useTranslation("common");
  const { SeasonAPI } = useAPIv2();
  const TemplateAPI = useTemplateAPI();
  /** 지금 학교의 학기들. null이면 아직 읽지 않았다 */
  const [seasons, setSeasons] = useState<TPackSourceSeason[] | null>(null);
  /** 양식 세트를 고르거나 만들 때에야 학기를 읽는다(want) */
  const [wanted, setWanted] = useState(false);
  const [target, setTarget] = useState<TPackTarget>({
    school: schoolId,
    season: seasonId,
    parts: [...PACK_PARTS],
  });
  /** 맞추기는 양식 세트마다 다르다. 고른 것의 것만 미리 보기·적용에 보낸다 */
  const [picked, setPicked] = useState<{
    templateId: string;
    match: TPackMatch;
  } | null>(null);
  /** 방금 적용한 양식 세트와 그 결과 */
  const [applied, setApplied] = useState<{
    templateId: string;
    result: TPackPlan;
  } | null>(null);
  const [hasWork, setHasWork] = useState(false);

  useEffect(() => {
    if (!wanted || seasons !== null || !schoolId) return undefined;
    let alive = true;
    SeasonAPI.RSeasons({ query: { school: schoolId } })
      .then(({ seasons: found }) => {
        if (!alive) return;
        setSeasons(packSeasonsOf(found));
        // 지금 학기가 이 학교의 학기가 아니면(학원 관리자 등) 가장 최근 학기로 시작한다. 학기는 화면에서 바꿀 수 있다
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
  }, [wanted, seasons, schoolId]);

  const targetOf = (templateId: string): TPackTarget =>
    picked?.templateId === templateId
      ? { ...target, match: picked.match }
      : target;

  const changeTarget = useCallback(
    (templateId: string, { match, ...next }: TPackTarget) => {
      setTarget(next);
      setPicked(match ? { templateId, match } : null);
      setApplied(null);
    },
    [],
  );

  const want = useCallback(() => setWanted(true), []);
  const pending = seasons === null && !!schoolId;

  /** 끝난 뒤에도 창을 닫지 않고 결과(들어간 것·건너뛴 것·실패)를 미리 보기 자리에 보여 준다 */
  const apply = async (template: TTemplate): Promise<TPackPlan> => {
    const { result } = await TemplateAPI.CApplyPack({
      params: { _id: template._id },
      data: targetOf(template._id),
    });
    setApplied({ templateId: template._id, result });
    return result;
  };

  const render = (detail: TTemplateDetail) =>
    // 학기를 읽은 뒤에 미리 보기를 묻는다(읽기 전의 학기로 한 번 더 묻지 않게)
    pending ? (
      <div className={style.empty}>{t("template.loading")}</div>
    ) : (
      <PackPreview
        key={detail._id}
        templateId={detail._id}
        payload={detail.payload}
        seasons={seasons ?? []}
        target={targetOf(detail._id)}
        onTarget={(next) => changeTarget(detail._id, next)}
        result={applied?.templateId === detail._id ? applied.result : null}
        onCanApply={setHasWork}
      />
    );

  return {
    seasons,
    /** 고른 학기 */
    season: target.season,
    want,
    pending,
    canApply: hasWork && !pending,
    apply,
    render,
  };
};

export default usePackApply;
