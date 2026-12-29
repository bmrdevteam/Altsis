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
  chapter: string;
  /** 강좌 전체에서 몇 번째 강의인가 */
  number: number;
  done: boolean;
  onDone: (done: boolean) => void;
  /** 마치고 다음 강의로. 마지막 강의면 없다 */
  onNext?: () => void;
};

const LessonCard = ({ base, lesson, chapter, number, done, onDone, onNext }: Props) => (
  <article className={style.lesson}>
    <header>
      <p className={style.meta}>
        <KeyCap name={lesson.key} />
        <span>{chapter}</span>
        <span>{i18n.t("pages:altsis.learn.number", { n: number })}</span>
        <span>{i18n.t(`pages:altsis.who.${lesson.who}`)}</span>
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
      {onNext && (
        <button type="button" className={style.primary} onClick={onNext}>
          {i18n.t("pages:altsis.learn.finish")}
        </button>
      )}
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
