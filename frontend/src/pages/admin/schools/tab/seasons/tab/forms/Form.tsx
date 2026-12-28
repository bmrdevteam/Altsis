/**
 * @file Seasons Page Tab Item - Form
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import i18n from "i18n";
import { useEffect, useState } from "react";

// components
import Button from "components/button/Button";

import style from "style/pages/admin/schools.module.scss";
import useAPIv2 from "hooks/useAPIv2";
import useSeasonFormUsageAPI from "hooks/useSeasonFormUsageAPI";
import { TFormEvaluation, TFormTimetable, TSeason, TSeasonFormUsage, TSyllabusFormUpdates } from "types/seasons";

import EditTimetablePopup from "./EditTimetablePopup";
import EditSyllabusPopup from "./EditSyllabusPopup";
import SyllabusFormUpdates from "./SyllabusFormUpdates";
import EditEvaluationTable from "./EditEvaluationTable";

type Props = {
  _id: string;
};

const Form = (props: Props) => {
  const { SeasonAPI } = useAPIv2();
  const { RSeasonFormUsage } = useSeasonFormUsageAPI();
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [formTimetable, setFormTimetable] = useState<TFormTimetable>();
  const [formSyllabus, setFormSyllabus] = useState<any>();
  const [formEvaluation, setFormEvaluation] = useState<TFormEvaluation>([]);
  const [formUsage, setFormUsage] = useState<TSeasonFormUsage>({
    evaluation: false,
    syllabus: false,
    timetable: false,
  });

  const [syllabusUpdates, setSyllabusUpdates] = useState<TSyllabusFormUpdates>({
    written: 0,
    forms: [],
  });

  /** 값을 쓴 평가 항목. 옛 서버는 주지 않는다 */
  const [evaluationLabels, setEvaluationLabels] = useState<string[]>();

  const [formTimetablePopupActive, setFormTimetablePopupActive] =
    useState<boolean>(false);
  const [formSyllabusPopupActive, setFormSyllabusPopupActive] =
    useState<boolean>(false);

  const updateFormData = (seasonData: TSeason) => {
    setFormSyllabus(seasonData?.formSyllabus);
    setFormTimetable(seasonData?.formTimetable);
    setFormEvaluation(seasonData?.formEvaluation ?? []);
  };

  useEffect(() => {
    if (isLoading) {
      Promise.all([
        SeasonAPI.RSeason({ params: { _id: props._id } }),
        RSeasonFormUsage({ params: { _id: props._id } }),
      ])
        .then(([{ season }, { usage, syllabusUpdates, evaluationLabels }]) => {
          updateFormData(season);
          setFormUsage(usage);
          setSyllabusUpdates(syllabusUpdates);
          setEvaluationLabels(evaluationLabels);
        })
        .then(() => setIsLoading(false));
    }
    return () => {};
  }, [isLoading]);

  const writtenLabels =
    evaluationLabels ?? (formUsage.evaluation ? formEvaluation.map((item) => item.label) : []);

  return !isLoading ? (
    <>
      <div>
        <div className={style.form} style={{ marginTop: "24px" }}>
          <div className={style.item}>
            <div className={style.title}>{i18n.t("admin:seasons.forms.timetable")}</div>

            <Button
              type="ghost"
              onClick={() => {
                setFormTimetablePopupActive(true);
              }}
              disabled={formUsage.timetable}
            >
              {formTimetable?.title ?? i18n.t("admin:c.select")}
            </Button>
            {formUsage.timetable && (
              <div style={{ marginTop: "8px", fontSize: "12px" }}>
                {i18n.t("admin:seasons.forms.timetableLocked")}
              </div>
            )}
          </div>
          <div className={style.item}>
            <div className={style.title}>{i18n.t("admin:seasons.forms.syllabus")}</div>
            <Button
              type="ghost"
              onClick={() => {
                setFormSyllabusPopupActive(true);
              }}
              disabled={formUsage.syllabus}
            >
              {!isLoading && (formSyllabus?.title ?? i18n.t("admin:c.select"))}
            </Button>
            {formUsage.syllabus && (
              <div style={{ marginTop: "8px", fontSize: "12px" }}>
                {i18n.t("admin:seasons.forms.syllabusLocked")}
              </div>
            )}
            <SyllabusFormUpdates
              season={props._id}
              updates={syllabusUpdates}
              onApplied={() => setIsLoading(true)}
            />
          </div>
        </div>
        <div className={style.form} style={{ marginTop: "24px" }}>
          <div className={style.item}>
            <div
              className={style.title}
              style={{
                textAlign: "left",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              {i18n.t("admin:seasons.forms.evaluation")}
            </div>
            <EditEvaluationTable
              _id={props._id}
              setPopupActive={setFormTimetablePopupActive}
              formEvaluation={formEvaluation}
              updateFormData={updateFormData}
              writtenLabels={writtenLabels}
              canAdd={evaluationLabels !== undefined}
            />
            {writtenLabels.length > 0 && (
              <div style={{ marginTop: "8px", fontSize: "12px" }}>
                {i18n.t(evaluationLabels ? "admin:seasons.forms.writtenLocked" : "admin:seasons.forms.evaluationLocked")}
              </div>
            )}
          </div>
        </div>
      </div>
      {formTimetablePopupActive && (
        <EditTimetablePopup
          _id={props._id}
          setPopupActive={setFormTimetablePopupActive}
          updateFormData={updateFormData}
        />
      )}
      {formSyllabusPopupActive && (
        <EditSyllabusPopup
          _id={props._id}
          setPopupActive={setFormSyllabusPopupActive}
          updateFormData={updateFormData}
        />
      )}
    </>
  ) : (
    <></>
  );
};

export default Form;
