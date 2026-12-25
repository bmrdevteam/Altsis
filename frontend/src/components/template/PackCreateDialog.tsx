/**
 * @file 「꾸러미 만들기」 창(#2791): 지금 학교의 설정에서 담을 것을 골라 한 묶음으로 저장한다.
 * 기록 양식은 학교에서, 평가 항목은 고른 학기에서, 양식(시간표·강의계획서·출력)은 양식 목록에서 고른다.
 * 무엇이 있는지는 부르는 쪽이 읽어 넘겨 준다.
 */
import { FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  PACK_PARTS,
  TPackPart,
  TTemplate,
  TTemplateShare,
  sharingOf,
} from "types/template";
import NameCheckList, { useNameCheck } from "./NameCheck";
import ShareChoice from "./ShareChoice";
import style from "./template.module.scss";

/** 서버가 받는 이름 길이(controllers/templates.js) */
const TITLE_MAX = 120;

export type TPackSourceSeason = {
  _id: string;
  year?: string;
  term?: string;
  /** 그 학기의 평가 항목 이름 */
  evaluation: string[];
};
export type TPackSourceForm = { _id: string; title: string; type: string };

type Props = {
  /** 기록 양식을 고를 학교의 _id */
  schoolId: string;
  /** 그 학교의 기록 양식 이름 */
  recordForms: string[];
  seasons: TPackSourceSeason[];
  /** 처음 고를 학기 */
  defaultSeasonId?: string;
  /** 시간표·강의계획서·출력 양식 */
  forms: TPackSourceForm[];
  onSaved: (template: TTemplate) => void;
  onClose: () => void;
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

const PackCreateDialog = ({
  schoolId,
  recordForms,
  seasons,
  defaultSeasonId,
  forms,
  onSaved,
  onClose,
}: Props) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();
  const titleId = useId();
  const seasonSelectId = useId();
  const [title, setTitle] = useState("");
  const [share, setShare] = useState<TTemplateShare>("private");
  const nameCheck = useNameCheck();
  const [seasonId, setSeasonId] = useState(
    seasons.some((season) => season._id === defaultSeasonId)
      ? (defaultSeasonId as string)
      : (seasons[0]?._id ?? ""),
  );
  const [picked, setPicked] = useState<TPicked>(NOTHING);
  const [saving, setSaving] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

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

  // 담을 것이 바뀌면 앞서 찾은 이름 검사 결과는 맞지 않는다
  const resetNameCheck = nameCheck.reset;
  useEffect(() => resetNameCheck(), [title, picked, seasonId, resetNameCheck]);

  const total = PACK_PARTS.reduce((sum, part) => sum + picked[part].length, 0);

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

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name || total === 0 || saving) return;
    setSaving(true);
    // 고른 순서가 아니라 화면에 보이는 순서로 담는다
    const inOrder = (part: TPackPart) =>
      choices[part]
        .map((choice) => choice.value)
        .filter((value) => picked[part].includes(value));
    try {
      const saved = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.CPackTemplate({
          data: {
            title: name,
            ...sharingOf(share),
            acceptNameCheck,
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
        }),
      );
      if (saved) onSaved(saved.template);
      else if (alive.current) setSaving(false);
    } catch (err) {
      ALERT_ERROR(err);
      if (alive.current) setSaving(false);
    }
  };

  return (
    <Popup
      title={t("template.pack.create")}
      setState={(open: boolean) => {
        if (!open && !saving) onClose();
      }}
      closeBtn={!saving}
      style={{ maxWidth: "520px", width: "100%" }}
    >
      <form className={`${style.saveForm} ${style.packForm}`} onSubmit={save}>
        <div className={style.saveBar}>
          <button
            type="submit"
            className={style.primaryBtn}
            disabled={saving || !title.trim() || total === 0}
          >
            {saving
              ? t("template.saving")
              : nameCheck.found
                ? t("template.nameCheck.proceed")
                : t("template.save")}
          </button>
        </div>
        <label className={style.fieldLabel} htmlFor={titleId}>
          {t("template.name")}
        </label>
        <input
          id={titleId}
          className={style.search}
          value={title}
          maxLength={TITLE_MAX}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
        />
        <ShareChoice
          value={share}
          onChange={(next) => {
            setShare(next);
            nameCheck.reset();
          }}
        />
        {nameCheck.found && <NameCheckList check={nameCheck.found} />}
        <div className={style.packPane}>
          {PACK_PARTS.map((part) => {
            const label = t(`template.pack.part.${part}`);
            const all = choices[part];
            const isEvaluation = part === "formEvaluation";
            if (all.length === 0 && !(isEvaluation && seasons.length > 0))
              return null;
            return (
              <section
                key={part}
                className={style.packGroup}
                aria-label={label}
              >
                <label className={style.packGroupHead}>
                  <input
                    type="checkbox"
                    checked={
                      all.length > 0 && picked[part].length === all.length
                    }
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
                    <label
                      className={style.fieldLabel}
                      htmlFor={seasonSelectId}
                    >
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
      </form>
    </Popup>
  );
};

export default PackCreateDialog;
