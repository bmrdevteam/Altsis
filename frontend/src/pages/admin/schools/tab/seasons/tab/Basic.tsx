/**
 * @file Seasons Page Tab Item - Basic
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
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
import { messageFromResponse } from "hooks/_message";
import i18n from "i18n";
import { periodBackwards, periodBackwardsMessage } from "utils/seasonPeriod";
import Button from "components/button/Button";
import Input from "components/input/Input";
import { useState, useEffect, useRef } from "react";
import style from "style/pages/admin/schools.module.scss";

import _ from "lodash";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

/** 아직 정하지 않은 양식의 이름(사전 키). 글은 물어볼 때 찾는다. */
type TMissingForm = "admin:forms.type.timetable" | "admin:forms.type.syllabus" | "admin:seasons.form.evaluation";

type Props = {
  _id: string;
  setPopupActive: any;
  setIsLoading: any;
};

function Basic(props: Props) {
  const { SeasonAPI } = useAPIv2();
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Alter 확인 카드로 학기 설정을 바꾸면(refresh "season") 열린 팝업의 값을 다시 읽는다(#1026).
  useEffect(() => onAlterRefresh("season", () => setIsLoading(true)), []);

  /* document fields */
  const [isActivated, setIsActivated] = useState<boolean>();
  const [isActivatedFirst, setIsActivatedFirst] = useState<boolean>();
  const [undefinedForms, setUndefinedForms] = useState<TMissingForm[]>([]);
  const [year, setYear] = useState<string>("");
  const [term, setTerm] = useState<string>("");
  const [period, setPeriod] = useState<{ start: string; end: string }>({
    start: "",
    end: "",
  });
  const [minCredit, setMinCredit] = useState<string>("");
  const [maxCredit, setMaxCredit] = useState<string>("");

  const setSeasonData = (seasonData: any) => {
    setIsActivated(seasonData.isActivated);
    setIsActivatedFirst(seasonData.isActivatedFirst);
    setYear(seasonData.year ?? "");
    setTerm(seasonData.term ?? "");
    setPeriod(seasonData.period || { start: "", end: "" });
    savedCreditsRef.current = {
      min: seasonData.minCredit ? String(seasonData.minCredit) : "",
      max: seasonData.maxCredit ? String(seasonData.maxCredit) : "",
    };
    resetCredits();
  };

  const savedCreditsRef = useRef({ min: "", max: "" });
  const resetCredits = () => {
    setMinCredit(savedCreditsRef.current.min);
    setMaxCredit(savedCreditsRef.current.max);
  };

  useEffect(() => {
    if (isLoading) {
      SeasonAPI.RSeason({ params: { _id: props._id } })
        .then(({ season }) => {
          setSeasonData(season);
          if (!season.isActivatedFirst) {
            const undefinedForms: TMissingForm[] = [];
            if (!season.formTimetable) undefinedForms.push("admin:forms.type.timetable" as const);
            if (!season.formSyllabus) undefinedForms.push("admin:forms.type.syllabus" as const);
            if (season.formEvaluation.length === 0) undefinedForms.push("admin:seasons.form.evaluation" as const);
            setUndefinedForms(undefinedForms);
          }
        })
        .then(() => setIsLoading(false));
    }
    return () => {};
  }, [isLoading]);

  return (
    <div>
      {!isLoading && (
        <div className={style.popup}>
          <div className={style.row} style={{ marginTop: "24px" }}>
            <Input
              style={{ maxHeight: "30px" }}
              type="text"
              label={i18n.t("admin:seasons.year")}
              appearence="flat"
              value={year ?? ""}
              onChange={(e: any) => {
                setYear(e.target.value);
              }}
            />
            <Input
              style={{ maxHeight: "30px" }}
              type="text"
              label={i18n.t("admin:seasons.termName")}
              appearence="flat"
              value={term ?? ""}
              onChange={(e: any) => {
                setTerm(e.target.value);
              }}
            />

            <Button
              type={"ghost"}
              style={{
                borderRadius: "4px",
                height: "32px",
                marginTop: "24px",
              }}
              onClick={() => {
                if (
                  window.confirm(i18n.t("admin:seasons.basic.renameConfirm")) !== true
                ) {
                  return;
                }
                SeasonAPI.USeasonBasic({
                  params: { _id: props._id },
                  data: {
                    year,
                    term,
                  },
                })
                  .then(({ season }) => {
                    alert(SUCCESS_MESSAGE);
                    setSeasonData(season);
                    props.setIsLoading(true);
                  })
                  .catch((err) => {
                    ALERT_ERROR(err);
                  });
              }}
            >
              {i18n.t("admin:c.edit")}
            </Button>
          </div>
          <div className={style.row} style={{ marginTop: "24px" }}>
            <Input
              style={{ maxHeight: "30px" }}
              type="date"
              label={i18n.t("admin:seasons.start")}
              appearence="flat"
              defaultValue={period.start}
              onChange={(e: any) => {
                setPeriod({ start: e.target.value, end: period.end });
              }}
            />
            <Input
              style={{ maxHeight: "30px" }}
              type="date"
              appearence="flat"
              label={i18n.t("admin:seasons.basic.end")}
              defaultValue={period.end}
              onChange={(e: any) => {
                setPeriod({ start: period.start, end: e.target.value });
              }}
            />

            <Button
              type={"ghost"}
              style={{
                borderRadius: "4px",
                height: "32px",
                marginTop: "24px",
              }}
              onClick={() => {
                if (periodBackwards(period)) return alert(periodBackwardsMessage());
                SeasonAPI.USeasonPeriod({
                  params: { _id: props._id },
                  data: {
                    start: period.start !== "" ? period.start : undefined,
                    end: period.end !== "" ? period.end : undefined,
                  },
                })
                  .then(({ season }) => {
                    alert(SUCCESS_MESSAGE);
                    setSeasonData(season);
                    props.setIsLoading(true);
                  })
                  .catch((err) => {
                    ALERT_ERROR(err);
                  });
              }}
            >
              {i18n.t("admin:c.edit")}
            </Button>
          </div>
          <div className={style.row} style={{ marginTop: "24px" }}>
            <Input
              style={{ maxHeight: "30px" }}
              type="number"
              label={i18n.t("admin:seasons.basic.minCredit")}
              appearence="flat"
              placeholder={i18n.t("admin:seasons.basic.noLimit")}
              value={minCredit ?? ""}
              onChange={(e: any) => {
                setMinCredit(e.target.value);
              }}
            />
            <Input
              style={{ maxHeight: "30px" }}
              type="number"
              label={i18n.t("admin:seasons.basic.maxCredit")}
              appearence="flat"
              placeholder={i18n.t("admin:seasons.basic.noLimit")}
              value={maxCredit ?? ""}
              onChange={(e: any) => {
                setMaxCredit(e.target.value);
              }}
            />

            <Button
              type={"ghost"}
              style={{
                borderRadius: "4px",
                height: "32px",
                marginTop: "24px",
              }}
              onClick={() => {
                const parsedMin =
                  minCredit === "" ? 0 : Number(minCredit);
                const parsedMax =
                  maxCredit === "" ? 0 : Number(maxCredit);
                if (
                  !Number.isInteger(parsedMin) ||
                  parsedMin < 0 ||
                  !Number.isInteger(parsedMax) ||
                  parsedMax < 0
                ) {
                  alert(i18n.t("admin:seasons.basic.creditInt"));
                  resetCredits(); // 저장하지 않은 값을 칸에 남기지 않는다(#2563)
                  return;
                }
                if (
                  parsedMax !== 0 &&
                  parsedMin !== 0 &&
                  parsedMin > parsedMax
                ) {
                  alert(i18n.t("admin:seasons.basic.creditOrder"));
                  resetCredits(); // 저장하지 않은 값을 칸에 남기지 않는다(#2563)
                  return;
                }
                SeasonAPI.USeasonCredits({
                  params: { _id: props._id },
                  data: {
                    minCredit: parsedMin,
                    maxCredit: parsedMax,
                  },
                })
                  .then(({ season }) => {
                    alert(SUCCESS_MESSAGE);
                    setSeasonData(season);
                    props.setIsLoading(true);
                  })
                  .catch((err) => {
                    ALERT_ERROR(err);
                  });
              }}
            >
              {i18n.t("admin:c.edit")}
            </Button>
          </div>
          {!isActivated ? (
            <Button
              type={"ghost"}
              style={{
                borderRadius: "4px",
                height: "32px",
                marginTop: "24px",
              }}
              onClick={() => {
                if (!isActivatedFirst) {
                  if (
                    undefinedForms.length === 0
                      ? window.confirm(
                          i18n.t("admin:seasons.basic.activateWarn")
                        )
                      : window.confirm(
                          i18n.t("admin:seasons.basic.activateMissing", { forms: undefinedForms.map((key) => i18n.t(key)).join(", ") })
                        )
                  ) {
                    SeasonAPI.UActivateSeason({ params: { _id: props._id } })
                      .then(({ season }) => {
                        alert(SUCCESS_MESSAGE);
                        setSeasonData(season);
                        props.setIsLoading(true);
                      })
                      .catch((err) => {
                        alert(messageFromResponse(err));
                      });
                  }
                } else {
                  if (window.confirm(i18n.t("admin:seasons.basic.activateConfirm")) === true) {
                    SeasonAPI.UActivateSeason({ params: { _id: props._id } })
                      .then(({ season }) => {
                        alert(SUCCESS_MESSAGE);
                        setSeasonData(season);
                        props.setIsLoading(true);
                      })
                      .catch((err) => {
                        alert(messageFromResponse(err));
                      });
                  }
                }
              }}
            >
              {i18n.t("admin:seasons.activate")}
            </Button>
          ) : (
            <Button
              type={"ghost"}
              style={{
                borderRadius: "4px",
                height: "32px",
                marginTop: "24px",
              }}
              onClick={() => {
                if (window.confirm(i18n.t("admin:seasons.basic.deactivateConfirm")) === true) {
                  SeasonAPI.UInactivateSeason({ params: { _id: props._id } })
                    .then(({ season }) => {
                      alert(SUCCESS_MESSAGE);
                      setSeasonData(season);
                      props.setIsLoading(true);
                    })
                    .catch((err) => {
                      alert(messageFromResponse(err));
                    });
                }
              }}
            >
              {i18n.t("admin:seasons.deactivate")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default Basic;
