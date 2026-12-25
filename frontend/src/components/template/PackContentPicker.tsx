/**
 * @file 꾸러미에 담을 것 고르기(#2791): 지금 학교의 설정에서 기록 양식·평가 항목·양식(시간표·강의계획서·출력)을 고른다.
 * 「꾸러미 만들기」 창과 「템플릿 수정」의 「내용 바꾸기」(#2818)가 함께 쓴다.
 * 기록 양식은 학교에서, 평가 항목은 고른 학기에서, 양식은 양식 목록에서 고른다. 무엇이 있는지는 부르는 쪽이 읽어 넘겨 준다.
 * 고른 것이 바뀔 때마다 서버에 보낼 값으로 알린다(하나도 고르지 않았으면 null).
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { PACK_PARTS, TPackPart, TTemplateContent } from "types/template";
import style from "./template.module.scss";

export type TPackSourceSeason = {
  _id: string;
  year?: string;
  term?: string;
  /** 그 학기의 평가 항목 이름 */
  evaluation: string[];
};
export type TPackSourceForm = { _id: string; title: string; type: string };

/** 꾸러미를 만들 학교의 설정 */
export type TPackSource = {
  /** 기록 양식을 고를 학교의 _id */
  schoolId: string;
  /** 그 학교의 기록 양식 이름 */
  recordForms: string[];
  seasons: TPackSourceSeason[];
  /** 처음 고를 학기 */
  defaultSeasonId?: string;
  /** 시간표·강의계획서·출력 양식 */
  forms: TPackSourceForm[];
};

type Props = TPackSource & {
  onChange: (content: TTemplateContent | null) => void;
};

/** 고를 것 하나: 서버에 보낼 값(이름 또는 _id)과 보여 줄 이름 */
type TChoice = { value: string; label: string };
type TPicked = Record<TPackPart, string[]>;

const NOTHING: TPicked = {
  formArchive: [],
  formEvaluation: [],
  timetable: [],
  syllabus: [],
  print: [],
};

const PackContentPicker = ({
  schoolId,
  recordForms,
  seasons,
  defaultSeasonId,
  forms,
  onChange,
}: Props) => {
  const { t } = useTranslation("common");
  const seasonSelectId = useId();
  const [seasonId, setSeasonId] = useState(
    seasons.some((season) => season._id === defaultSeasonId)
      ? (defaultSeasonId as string)
      : (seasons[0]?._id ?? ""),
  );
  const [picked, setPicked] = useState<TPicked>(NOTHING);

  const choices = useMemo<Record<TPackPart, TChoice[]>>(() => {
    const named = (names: string[]) =>
      names.map((name) => ({ value: name, label: name }));
    const formsOf = (type: string) =>
      forms
        .filter((form) => form.type === type)
        .map((form) => ({ value: form._id, label: form.title }));
    return {
      formArchive: named(recordForms),
      formEvaluation: named(
        seasons.find((season) => season._id === seasonId)?.evaluation ?? [],
      ),
      timetable: formsOf("timetable"),
      syllabus: formsOf("syllabus"),
      print: formsOf("print"),
    };
  }, [recordForms, seasons, seasonId, forms]);

  // 부르는 쪽이 그릴 때마다 새 함수를 줘도, 고른 것이 바뀔 때만 알린다
  const notify = useRef(onChange);
  notify.current = onChange;
  useEffect(() => {
    // 고른 순서가 아니라 화면에 보이는 순서로 담는다
    const inOrder = (part: TPackPart) =>
      choices[part]
        .map((choice) => choice.value)
        .filter((value) => picked[part].includes(value));
    const total = PACK_PARTS.reduce(
      (sum, part) => sum + inOrder(part).length,
      0,
    );
    notify.current(
      total === 0
        ? null
        : {
            school: schoolId,
            season: picked.formEvaluation.length > 0 ? seasonId : undefined,
            formArchive: inOrder("formArchive"),
            formEvaluation: inOrder("formEvaluation"),
            forms: [
              ...inOrder("timetable"),
              ...inOrder("syllabus"),
              ...inOrder("print"),
            ],
          },
    );
  }, [choices, picked, seasonId, schoolId]);

  const changeSeason = (next: string) => {
    setSeasonId(next);
    // 학기가 바뀌면 고를 수 있는 평가 항목도 바뀐다
    setPicked((prev) => ({ ...prev, formEvaluation: [] }));
  };
  const toggle = (part: TPackPart, value: string) =>
    setPicked((prev) => ({
      ...prev,
      [part]: prev[part].includes(value)
        ? prev[part].filter((one) => one !== value)
        : [...prev[part], value],
    }));
  const toggleAll = (part: TPackPart) =>
    setPicked((prev) => ({
      ...prev,
      [part]:
        prev[part].length === choices[part].length
          ? []
          : choices[part].map((choice) => choice.value),
    }));

  return (
    <div className={style.packPane}>
      {PACK_PARTS.map((part) => {
        const label = t(`template.pack.part.${part}`);
        const all = choices[part];
        const isEvaluation = part === "formEvaluation";
        if (all.length === 0 && !(isEvaluation && seasons.length > 0))
          return null;
        return (
          <section key={part} className={style.packGroup} aria-label={label}>
            <label className={style.packGroupHead}>
              <input
                type="checkbox"
                checked={all.length > 0 && picked[part].length === all.length}
                disabled={all.length === 0}
                onChange={() => toggleAll(part)}
              />
              <span className={style.packGroupName}>{label}</span>
              <span className={style.rowMeta}>
                {picked[part].length}/{all.length}
              </span>
            </label>
            {isEvaluation && (
              <div className={style.packSeason}>
                <label className={style.fieldLabel} htmlFor={seasonSelectId}>
                  {t("template.pack.season")}
                </label>
                <select
                  id={seasonSelectId}
                  className={style.search}
                  value={seasonId}
                  onChange={(e) => changeSeason(e.target.value)}
                >
                  {seasons.map((season) => (
                    <option key={season._id} value={season._id}>
                      {[season.year, season.term].filter(Boolean).join(" ")}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <ul className={style.packItems}>
              {all.map((choice) => (
                <li key={choice.value}>
                  <label className={style.packChoice}>
                    <input
                      type="checkbox"
                      checked={picked[part].includes(choice.value)}
                      onChange={() => toggle(part, choice.value)}
                    />
                    <span className={style.rowLabel}>{choice.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

export default PackContentPicker;
