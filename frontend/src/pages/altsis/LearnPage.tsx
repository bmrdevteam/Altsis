import i18n from "i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { pageHref } from "./altsisPath";
import LessonCard from "./LessonCard";
import { lessonsFor, readChapters, TChapter, TWho } from "./lessonDoc";
import { Choices, KeyCap, PageHead } from "./parts";
import { useLearned } from "./useLearned";
import style from "./learn.module.scss";

const WHO: TWho[] = ["all", "admin", "teacher", "student"];

type TToc = { base: string; chapters: TChapter[]; shown: string[]; learned: string[]; current: string };
const Toc = ({ base, chapters, shown, learned, current }: TToc) => {
  const here = chapters.find(({ lessons }) => lessons.some(({ id }) => id === current))?.id;
  return (
    <nav className={style.toc} aria-label={i18n.t("pages:altsis.learn.toc")}>
      {chapters.map(({ id, key, title, lessons }, i) => {
        const mine = lessons.filter((lesson) => shown.includes(lesson.id));
        return (
          mine.length > 0 && (
            <details key={`${id}-${id === here}`} open={id === here || undefined}>
              <summary>
                <KeyCap name={key} />
                {i18n.t("pages:altsis.learn.chapter", { n: i + 1, title })}
              </summary>
              <ol>
                {mine.map((lesson) => (
                  <li key={lesson.id}>
                    <Link to={pageHref(base, "learn", lesson.id)} aria-current={lesson.id === current ? "page" : undefined} className={learned.includes(lesson.id) ? style.toc_done : undefined}>
                      {lesson.title}
                    </Link>
                  </li>
                ))}
              </ol>
            </details>
          )
        );
      })}
    </nav>
  );
};

/** 따라 하기 강좌. 강의 하나씩 보이고, 마친 강의는 기억한다 */
const LearnPage = ({ base, docs }: { base: string; docs: Record<string, string> }) => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const course = useRef<HTMLElement>(null);
  const [who, setWho] = useState<TWho>("all");
  const { learned, mark } = useLearned();
  const chapters = useMemo(() => readChapters(docs), [docs]);
  const all = useMemo(() => lessonsFor(chapters, "all"), [chapters]);

  const asked = all.find(({ id }) => id === decodeURIComponent(hash.slice(1)));
  // 주소로 연 강의가 고른 사람의 것이 아니면 모두를 보인다
  const role = asked && !lessonsFor(chapters, who).includes(asked) ? "all" : who;
  const lessons = lessonsFor(chapters, role);
  const lesson = asked ?? lessons[0];
  const doneCount = lessons.filter(({ id }) => learned.includes(id)).length;
  const goOn = lessons.find(({ id }) => !learned.includes(id)) ?? lessons[0];
  const next = lessons[lessons.indexOf(lesson) + 1];
  const chapter = chapters.findIndex(({ id }) => id === lesson.chapter);

  useEffect(() => {
    if (asked) course.current?.scrollIntoView?.({ block: "start" });
  }, [asked]);

  const pick = (nextWho: TWho) => {
    setWho(nextWho);
    if (asked && !lessonsFor(chapters, nextWho).includes(asked)) navigate(pageHref(base, "learn"), { replace: true });
  };

  return (
    <>
      <PageHead name={i18n.t("pages:altsis.learn.name")} title={i18n.t("pages:altsis.learn.title", { n: all.length })} intro={i18n.t("pages:altsis.learn.intro")}>
        <div className={style.pick}>
          <Choices label={i18n.t("pages:altsis.learn.who")} value={role} onChange={pick} options={WHO.map((value) => ({ value, label: i18n.t(`pages:altsis.who.${value}`) }))} />
        </div>
        <div className={style.progress}>
          <Link className={style.go} to={pageHref(base, "learn", goOn.id)}>
            {i18n.t(doneCount ? "pages:altsis.learn.goOn" : "pages:altsis.learn.start")}
          </Link>
          <progress value={doneCount} max={lessons.length} aria-label={i18n.t("pages:altsis.learn.progress")} />
          <b>{i18n.t("pages:altsis.learn.count", { n: doneCount, all: lessons.length })}</b>
        </div>
      </PageHead>
      <section ref={course} className={style.course}>
        <Toc base={base} chapters={chapters} shown={lessons.map(({ id }) => id)} learned={learned} current={lesson.id} />
        <LessonCard
          key={lesson.id}
          base={base}
          lesson={lesson}
          chapter={i18n.t("pages:altsis.learn.chapter", { n: chapter + 1, title: chapters[chapter].title })}
          number={all.indexOf(lesson) + 1}
          done={learned.includes(lesson.id)}
          onDone={(done) => mark(lesson.id, done)}
          onNext={
            next &&
            (() => {
              mark(lesson.id, true);
              navigate(pageHref(base, "learn", next.id));
            })
          }
        />
      </section>
    </>
  );
};

export default LearnPage;
