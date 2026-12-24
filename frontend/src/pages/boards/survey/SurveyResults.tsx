import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import i18n from "i18n";
import { todayKey } from "i18n/schoolTime";
import { SURVEY_CSV } from "./surveyCsv";
import style from "./survey.module.scss";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TPost } from "types/post";
import {
  TSurvey,
  TSurveyStats,
  TSurveyResponse,
  TSurveyQuestion,
  TSurveyQuestionStats,
} from "types/survey";

type Props = {
  post: TPost;
  survey: TSurvey;
  surveyId: string;
  canViewResults: boolean;
};

const SurveyResults = ({ post, survey, surveyId, canViewResults }: Props) => {
  const { t } = useTranslation("boards");
  const { SurveyResponseAPI } = useAPIv2();
  const [stats, setStats] = useState<TSurveyStats | null>(null);
  const [responses, setResponses] = useState<TSurveyResponse[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showTextFor, setShowTextFor] = useState<string | null>(null);

  useEffect(() => {
    if (!canViewResults) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    SurveyResponseAPI.RSurveyStats({ query: { post: post._id, surveyId } })
      .then(({ stats }) => {
        setStats(stats);
        setIsLoading(false);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        setIsLoading(false);
      });
  }, [post._id, canViewResults]);

  const loadTextResponses = (questionId: string) => {
    if (showTextFor === questionId) {
      setShowTextFor(null);
      return;
    }

    if (!responses) {
      SurveyResponseAPI.RSurveyResponses({ query: { post: post._id, surveyId } })
        .then(({ surveyResponses }) => {
          setResponses(surveyResponses);
          setShowTextFor(questionId);
        })
        .catch(ALERT_ERROR);
    } else {
      setShowTextFor(questionId);
    }
  };

  const loadAllResponses = () => {
    if (responses) return Promise.resolve(responses);
    return SurveyResponseAPI.RSurveyResponses({ query: { post: post._id, surveyId } })
      .then(({ surveyResponses }) => {
        setResponses(surveyResponses);
        return surveyResponses as TSurveyResponse[];
      });
  };

  const handleExportCSV = async () => {
    try {
      const allResponses = await loadAllResponses();
      if (!allResponses || allResponses.length === 0) {
        alert(t("survey.res.nothing"));
        return;
      }

      const headers = [SURVEY_CSV.respondent, SURVEY_CSV.respondedAt, ...survey.questions.map((q) => q.title)];

      const rows = allResponses.map((r) => {
        const respondent = r.respondentName || SURVEY_CSV.anonymous;
        const date = new Date(r.createdAt).toLocaleString("ko-KR"); // i18n-allow: ko-KR — CSV 파일 내용(머리글 SURVEY_CSV와 같이 화면 언어를 따르지 않는다)
        const answerCells = survey.questions.map((q) => {
          const a = r.answers.find((a) => a.questionId === q.id);
          if (!a) return "";

          if (q.type === "fileUpload") {
            return (a.files || []).map((f) => f.fileName).join(", ");
          }

          if (q.type === "singleChoice" || q.type === "dropdown") {
            const opt = q.options?.find((o) => o.id === a.value);
            return opt?.text || String(a.value || "");
          }

          if (q.type === "multipleChoice" && Array.isArray(a.value)) {
            return (a.value as string[])
              .map((v) => q.options?.find((o) => o.id === v)?.text || v)
              .join(", ");
          }

          return String(a.value ?? "");
        });

        return [respondent, date, ...answerCells];
      });

      const escapeCSV = (val: string) => {
        if (val.includes(",") || val.includes('"') || val.includes("\n")) {
          return `"${val.replace(/"/g, '""')}"`;
        }
        return val;
      };

      const BOM = "\uFEFF";
      const csvContent =
        BOM +
        [headers.map(escapeCSV).join(",")]
          .concat(rows.map((row) => row.map(escapeCSV).join(",")))
          .join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${SURVEY_CSV.filePrefix}_${survey.title || post.title || "survey"}_${todayKey()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  if (isLoading) {
    return <div className={style.noResultsMessage}>{t("survey.res.loading")}</div>;
  }

  if (!canViewResults) {
    return (
      <div className={style.noResultsMessage}>
        {survey.settings.showResults === "afterResponse"
          ? t("survey.res.afterResponse")
          : t("survey.res.creatorOnly")}
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div>
      <div className={style.resultSummaryBar}>
        <span className={style.resultSummaryText}>
          <Trans t={t} i18nKey={stats.totalResponses === 1 ? "survey.res.totalOne" : "survey.res.totalMany"} values={{ n: stats.totalResponses }} components={{ b: <strong /> }} />
        </span>
        <Button
          type="hover"
          onClick={handleExportCSV}
          style={{ fontSize: "13px", padding: "5px 12px" }}
        >
          {t("survey.res.exportCsv")}
        </Button>
      </div>

      {survey.questions.map((q) => {
        const qStats = stats.questionStats.find((s) => s.questionId === q.id);
        if (!qStats) return null;

        return (
          <div key={q.id} className={style.resultQuestion}>
            <div className={style.resultQuestionHeader}>
              <span className={style.resultTitle}>{q.title}</span>
              <span className={style.resultAnswerCount}>
                {t(qStats.totalAnswers === 1 ? "survey.res.respondentsOne" : "survey.res.respondentsMany", { n: qStats.totalAnswers })}
              </span>
            </div>

            {(q.type === "singleChoice" ||
              q.type === "multipleChoice" ||
              q.type === "dropdown") && (
              <ChoiceResult question={q} qStats={qStats} total={stats.totalResponses} />
            )}

            {q.type === "rating" && <RatingResult qStats={qStats} />}

            {q.type === "linearScale" && (
              <ScaleResult question={q} qStats={qStats} />
            )}

            {(q.type === "shortText" || q.type === "longText" || q.type === "date") && (
              <TextResult
                qStats={qStats}
                questionId={q.id}
                responses={responses}
                showTextFor={showTextFor}
                onToggle={() => loadTextResponses(q.id)}
              />
            )}

            {q.type === "fileUpload" && (
              <div>
                <div className={style.textResponseCount}>
                  {t((qStats.totalFiles || 0) === 1 ? "survey.res.filesOne" : "survey.res.filesMany", { n: qStats.totalFiles || 0 })}
                </div>
                <button
                  type="button"
                  className={style.responseToggleBtn}
                  onClick={() => loadTextResponses(q.id)}
                >
                  {showTextFor === q.id ? t("survey.res.close") : t("survey.res.viewFiles")}
                </button>
                {showTextFor === q.id && responses && (
                  <FileResponseList
                    responses={responses}
                    questionId={q.id}
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

/* ─── 선택형 결과 (가로 막대 차트) ─── */

const ChoiceResult = ({
  question,
  qStats,
  total,
}: {
  question: TSurveyQuestion;
  qStats: TSurveyQuestionStats;
  total: number;
}) => {
  const maxCount = Math.max(
    ...(question.options || []).map(
      (opt) => qStats.optionCounts?.find((o) => o.optionId === opt.id)?.count || 0
    ),
    1
  );

  return (
    <div className={style.barChartContainer}>
      {(question.options || []).map((opt) => {
        const count =
          qStats.optionCounts?.find((o) => o.optionId === opt.id)?.count || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        const isMax = count === maxCount && count > 0;

        return (
          <div key={opt.id} className={style.barRow}>
            <div className={style.barRowTop}>
              <span className={style.barLabel} title={opt.text}>
                {opt.text}
              </span>
              <span className={style.barValue}>
                {i18n.t("boards:survey.res.countPct", { n: count, pct })}
              </span>
            </div>
            <div className={style.barTrack}>
              <div
                className={`${style.barFill} ${isMax ? style.barFillMax : ""}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ─── 평점 결과 ─── */

const RatingResult = ({ qStats }: { qStats: TSurveyQuestionStats }) => {
  const total = qStats.totalAnswers;

  return (
    <div>
      <div className={style.averageDisplay}>
        <span className={style.averageNumber}>
          {(qStats.average || 0).toFixed(1)}
        </span>
        <div className={style.averageRight}>
          <div className={style.starGroup}>
            {[1, 2, 3, 4, 5].map((v) => (
              <span
                key={v}
                className={`${style.resultStar} ${
                  (qStats.average || 0) >= v ? style.active : ""
                }`}
              >
                ★
              </span>
            ))}
          </div>
          <span className={style.averageLabel}>{i18n.t(total === 1 ? "boards:survey.res.respondentsOne" : "boards:survey.res.respondentsMany", { n: total })}</span>
        </div>
      </div>
      <div className={style.barChartContainer}>
        {(qStats.distribution || []).map(({ value, count }) => {
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={value} className={style.barRow}>
              <div className={style.barRowTop}>
                <span className={style.barLabel}>{i18n.t("boards:survey.res.points", { n: value })}</span>
                <span className={style.barValue}>
                  {i18n.t("boards:survey.res.countPct", { n: count, pct })}
                </span>
              </div>
              <div className={style.barTrack}>
                <div className={style.barFill} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─── 선형 배율 결과 ─── */

const ScaleResult = ({
  question,
  qStats,
}: {
  question: TSurveyQuestion;
  qStats: TSurveyQuestionStats;
}) => {
  const total = qStats.totalAnswers;

  return (
    <div>
      <div className={style.averageDisplay}>
        <span className={style.averageNumber}>
          {(qStats.average || 0).toFixed(1)}
        </span>
        <span className={style.averageLabel}>
          {i18n.t("boards:survey.res.scaleOf", { max: question.scaleMax || 5, n: total })}
        </span>
      </div>
      <div className={style.barChartContainer}>
        {(qStats.distribution || []).map(({ value, count }) => {
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={value} className={style.barRow}>
              <div className={style.barRowTop}>
                <span className={style.barLabel}>{value}</span>
                <span className={style.barValue}>
                  {i18n.t("boards:survey.res.countPct", { n: count, pct })}
                </span>
              </div>
              <div className={style.barTrack}>
                <div className={style.barFill} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─── 텍스트 응답 결과 ─── */

const TextResult = ({
  qStats,
  questionId,
  responses,
  showTextFor,
  onToggle,
}: {
  qStats: TSurveyQuestionStats;
  questionId: string;
  responses: TSurveyResponse[] | null;
  showTextFor: string | null;
  onToggle: () => void;
}) => {
  const isExpanded = showTextFor === questionId;
  const filteredResponses = responses?.filter((r) =>
    r.answers.find((a) => a.questionId === questionId)
  );

  return (
    <div>
      <div className={style.textResponseCount}>
        {i18n.t(qStats.totalAnswers === 1 ? "boards:survey.res.answersOne" : "boards:survey.res.answersMany", { n: qStats.totalAnswers })}
      </div>

      {/* 미리보기 (접힌 상태에서 최대 2개) */}
      {!isExpanded && filteredResponses && filteredResponses.length > 0 && (
        <div className={style.textPreviewList}>
          {filteredResponses.slice(0, 2).map((r) => {
            const a = r.answers.find((a) => a.questionId === questionId);
            return (
              <div key={r._id} className={style.textResponseItem}>
                {String(a?.value || "")}
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        className={style.responseToggleBtn}
        onClick={onToggle}
      >
        {isExpanded
          ? i18n.t("boards:survey.res.close")
          : filteredResponses && filteredResponses.length > 2
          ? i18n.t("boards:survey.res.viewAll", { n: qStats.totalAnswers })
          : i18n.t("boards:survey.res.view")}
      </button>

      {isExpanded && responses && (
        <div className={style.textResponseList} style={{ marginTop: "8px" }}>
          {(filteredResponses || []).map((r) => {
            const a = r.answers.find((a) => a.questionId === questionId);
            return (
              <div key={r._id} className={style.textResponseItem}>
                {String(a?.value || "")}
                {r.respondentName && (
                  <div className={style.respondentName}>
                    - {r.respondentName}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ─── 파일 응답 목록 ─── */

const FileResponseList = ({
  responses,
  questionId,
}: {
  responses: TSurveyResponse[];
  questionId: string;
}) => {
  const { SurveyResponseAPI } = useAPIv2();

  const handleDownload = async (file: { key: string; fileName: string }) => {
    try {
      const { preSignedUrl } = await SurveyResponseAPI.RSurveyFileSignedUrl({
        query: { key: file.key, fileName: file.fileName },
      });
      window.open(preSignedUrl, "_blank");
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div className={style.textResponseList} style={{ marginTop: "8px" }}>
      {responses
        .filter((r) => {
          const a = r.answers.find((a) => a.questionId === questionId);
          return a?.files && a.files.length > 0;
        })
        .map((r) => {
          const a = r.answers.find((a) => a.questionId === questionId)!;
          return (
            <div key={r._id} className={style.textResponseItem}>
              {(a.files || []).map((f) => (
                <div key={f.key} style={{ marginBottom: "4px" }}>
                  <span
                    className={style.fileDownloadLink}
                    onClick={() => handleDownload(f)}
                  >
                    {f.fileName}
                  </span>
                  <span className={style.fileDownloadSize}>
                    ({Math.round(f.fileSize / 1024)}KB)
                  </span>
                </div>
              ))}
              {r.respondentName && (
                <div className={style.respondentName}>- {r.respondentName}</div>
              )}
            </div>
          );
        })}
    </div>
  );
};

export default SurveyResults;
