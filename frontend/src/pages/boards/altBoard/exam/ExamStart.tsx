import i18n from "i18n";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import { TAltForm } from "types/altForm";
import { TMyExam, TQuizExamSettings } from "types/quizExam";
import { DocumentView } from "components/markdown";
import style from "./exam.module.scss";

type Props = {
  form: TAltForm;
  exam: TMyExam;
  settings: TQuizExamSettings;
  busy: boolean;
  onStart: () => void;
  onBack: () => void;
};

const stateText = (form: TAltForm, exam: TMyExam) => {
  if (exam.stage === "done") return i18n.t(exam.submittedBy === "time" ? "forms:exam.start.doneByTime" : "forms:exam.start.done");
  const { openAt } = form.settings;
  return i18n.t(openAt && new Date(openAt) > new Date(exam.now) ? "forms:exam.start.notOpen" : "forms:exam.start.closed");
};

/** 시작하기 전(또는 낸 뒤)의 카드. 문항은 시작해야 서버가 보낸다. */
const ExamStart = ({ form, exam, settings, busy, onStart, onBack }: Props) => (
  <div className={style.start}>
    <button type="button" className={style.back} onClick={onBack}>
      <Svg type="chevronLeft" width="18px" height="18px" />
      {i18n.t("forms:builder.header.backLabel")}
    </button>
    <div className={style.startCard}>
      <h2>{form.title}</h2>
      {form.description && (
        <div className={style.startNote}>
          <DocumentView content={form.description} />
        </div>
      )}
      <dl className={style.facts}>
        <div>
          <dt>{i18n.t("forms:exam.start.time")}</dt>
          <dd>{exam.minutes ? i18n.t(exam.minutes === 1 ? "forms:exam.minutesOne" : "forms:exam.minutesMany", { n: exam.minutes }) : i18n.t("forms:exam.start.noLimit")}</dd>
        </div>
        <div>
          <dt>{i18n.t("forms:exam.start.questions")}</dt>
          <dd>{i18n.t("forms:exam.start.count", { n: exam.questionCount })}</dd>
        </div>
        <div>
          <dt>{i18n.t("forms:exam.start.submit")}</dt>
          <dd>{i18n.t("forms:exam.start.once")}</dd>
        </div>
      </dl>
      {exam.stage === "ready" ? (
        <>
          <Button className={style.startButton} onClick={onStart} disabled={busy}>
            {i18n.t("forms:exam.start.go")}
          </Button>
          {settings.logLeave && <p className={style.startHint}>{i18n.t("forms:exam.start.leaveNote")}</p>}
        </>
      ) : (
        <p className={style.startState}>{stateText(form, exam)}</p>
      )}
    </div>
  </div>
);

export default ExamStart;
