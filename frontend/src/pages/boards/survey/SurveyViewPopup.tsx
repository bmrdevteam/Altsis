import { useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import SurveyRenderer from "./SurveyRenderer";
import SurveyResults from "./SurveyResults";
import style from "./survey.module.scss";
import { TPost } from "types/post";

type Props = {
  setState: (state: boolean) => void;
  post: TPost;
  surveyIndex: number;
  currentUserId: string;
  isAuthor: boolean;
  isManager: boolean;
};

const SurveyViewPopup = ({
  setState,
  post,
  surveyIndex,
  currentUserId,
  isAuthor,
  isManager,
}: Props) => {
  const { t } = useTranslation("boards");
  const [showResults, setShowResults] = useState(false);
  const survey = post.surveys[surveyIndex];

  if (!survey) return null;

  const surveyId = survey._id!;
  const canViewResults =
    isAuthor ||
    isManager ||
    survey.settings.showResults === "afterResponse";

  return (
    <Popup
      setState={setState}
      title={survey.title || t("survey.view.fallbackTitle")}
      closeBtn
      contentScroll
      style={{ maxWidth: "720px", width: "100%" }}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button type="ghost" onClick={() => setState(false)}>
            {t("survey.res.close")}
          </Button>
        </div>
      }
    >
      <div>
        {survey.description && (
          <div className={style.surveyDescription}>{survey.description}</div>
        )}
        <div className={style.popupTabHeader}>
          <div className={style.tabContainer}>
            <button
              type="button"
              className={`${style.tab} ${
                !showResults ? style.tabActive : ""
              }`}
              onClick={() => setShowResults(false)}
            >
              {t("survey.view.write")}
            </button>
            <button
              type="button"
              className={`${style.tab} ${
                showResults ? style.tabActive : ""
              }`}
              onClick={() => setShowResults(true)}
            >
              {t("survey.view.results")}
            </button>
          </div>
          <span className={style.responseCount}>
            {t(survey.responseCount === 1 ? "survey.res.respondentsOne" : "survey.res.respondentsMany", { n: survey.responseCount })}
          </span>
        </div>

        {showResults ? (
          <SurveyResults
            post={post}
            survey={survey}
            surveyId={surveyId}
            canViewResults={canViewResults}
          />
        ) : (
          <SurveyRenderer
            post={post}
            survey={survey}
            surveyId={surveyId}
            currentUserId={currentUserId}
          />
        )}
      </div>
    </Popup>
  );
};

export default SurveyViewPopup;
