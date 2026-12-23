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
import { periodBackwards, PERIOD_BACKWARDS_MESSAGE } from "utils/seasonPeriod";
import Button from "components/button/Button";
import Input from "components/input/Input";
import { useState, useEffect, useRef } from "react";
import style from "style/pages/admin/schools.module.scss";

import _ from "lodash";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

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
  const [undefinedForms, setUndefinedForms] = useState<string[]>([]);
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
            const undefinedForms = [];
            if (!season.formTimetable) undefinedForms.push("시간표");
            if (!season.formSyllabus) undefinedForms.push("강의계획서");
            if (season.formEvaluation.length === 0) undefinedForms.push("평가");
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
              label="학년도"
              appearence="flat"
              value={year ?? ""}
              onChange={(e: any) => {
                setYear(e.target.value);
              }}
            />
            <Input
              style={{ maxHeight: "30px" }}
              type="text"
              label="학기명"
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
                  window.confirm("학년도와 학기명을 수정하시겠습니까?") !== true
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
              수정
            </Button>
          </div>
          <div className={style.row} style={{ marginTop: "24px" }}>
            <Input
              style={{ maxHeight: "30px" }}
              type="date"
              label="학기 시작"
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
              label="학기 끝"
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
                if (periodBackwards(period)) return alert(PERIOD_BACKWARDS_MESSAGE);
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
              수정
            </Button>
          </div>
          <div className={style.row} style={{ marginTop: "24px" }}>
            <Input
              style={{ maxHeight: "30px" }}
              type="number"
              label="최소 신청 학점"
              appearence="flat"
              placeholder="제한 없음"
              value={minCredit ?? ""}
              onChange={(e: any) => {
                setMinCredit(e.target.value);
              }}
            />
            <Input
              style={{ maxHeight: "30px" }}
              type="number"
              label="최대 신청 학점"
              appearence="flat"
              placeholder="제한 없음"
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
                  alert("학점은 0 이상의 정수로 입력해주세요.");
                  resetCredits(); // 저장하지 않은 값을 칸에 남기지 않는다(#2563)
                  return;
                }
                if (
                  parsedMax !== 0 &&
                  parsedMin !== 0 &&
                  parsedMin > parsedMax
                ) {
                  alert("최소 학점은 최대 학점보다 클 수 없습니다.");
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
              수정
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
                          "정말 활성화하시겠습니까? 평가, 강의계획서, 시간표 데이터가 입력되면 해당 양식은 수정할 수 없습니다."
                        )
                      : window.confirm(
                          `정말 활성화하시겠습니까? 양식(${_.join(
                            undefinedForms,
                            ", "
                          )})이 설정되지 않은 상태입니다. 평가, 강의계획서, 시간표 데이터가 입력되면 해당 양식은 수정할 수 없습니다.`
                        )
                  ) {
                    SeasonAPI.UActivateSeason({ params: { _id: props._id } })
                      .then(({ season }) => {
                        alert(SUCCESS_MESSAGE);
                        setSeasonData(season);
                        props.setIsLoading(true);
                      })
                      .catch((err) => {
                        alert(err.response.data.message);
                      });
                  }
                } else {
                  if (window.confirm("정말 활성화하시겠습니까?") === true) {
                    SeasonAPI.UActivateSeason({ params: { _id: props._id } })
                      .then(({ season }) => {
                        alert(SUCCESS_MESSAGE);
                        setSeasonData(season);
                        props.setIsLoading(true);
                      })
                      .catch((err) => {
                        alert(err.response.data.message);
                      });
                  }
                }
              }}
            >
              {"활성화"}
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
                if (window.confirm("정말 비활성화하시겠습니까?") === true) {
                  SeasonAPI.UInactivateSeason({ params: { _id: props._id } })
                    .then(({ season }) => {
                      alert(SUCCESS_MESSAGE);
                      setSeasonData(season);
                      props.setIsLoading(true);
                    })
                    .catch((err) => {
                      alert(err.response.data.message);
                    });
                }
              }}
            >
              {"비활성화"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default Basic;
