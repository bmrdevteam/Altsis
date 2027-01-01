import i18n from "i18n";
import { Link } from "react-router-dom";
import { docLinkHref } from "./altsisPath";
import LessonRun from "./LessonRun";
import { TLesson } from "./lessonDoc";
import { KeyCap, MenuPath, Notes } from "./parts";
import style from "./learn.module.scss";

type Props = {
  base: string;
  lesson: TLesson;
  /** 어디에 속한 강의인가: 장과 묶음, 또는 빠르게 시작하기의 몇 번째 */
  place: string;
  done: boolean;
  onDone: (done: boolean) => void;
  /** 마치고 갈 다음 강의의 이름. 마지막 강의면 없다 */
  next?: string;
  onNext: () => void;
};

const LessonCard = ({ base, lesson, place, done, onDone, next, onNext }: Props) => (
  <article className={style.lesson}>
    <header>
      <p className={style.meta}>
        <KeyCap name={lesson.key} />
        <span>{place}</span>
        {lesson.training && <span>{i18n.t("pages:altsis.learn.training", { n: lesson.training })}</span>}
      </p>
      <h2>{lesson.title}</h2>
      <p className={style.goal}>{lesson.goal}</p>
      <MenuPath path={lesson.path} />
    </header>
    <LessonRun lesson={lesson} />
    {lesson.check && (
      <p className={style.check}>
        <b>{i18n.t("pages:altsis.learn.check")}</b>
        {lesson.check}
      </p>
    )}
    <Notes notes={lesson.notes} />
    <footer className={style.ends}>
      <button type="button" aria-pressed={done} onClick={() => onDone(!done)}>
        {i18n.t(done ? "pages:altsis.learn.done" : "pages:altsis.learn.markDone")}
      </button>
      <button type="button" className={style.primary} onClick={onNext}>
        {next ? i18n.t("pages:altsis.learn.nextLesson", { title: next }) : i18n.t("pages:altsis.learn.finish")}
      </button>
      <span className={style.more}>
        {[lesson.feature, lesson.doc].map(
          (link) =>
            link && (
              <Link key={link.path} to={docLinkHref(base, link)}>
                {link.title}
              </Link>
            ),
        )}
      </span>
    </footer>
  </article>
);

export default LessonCard;
