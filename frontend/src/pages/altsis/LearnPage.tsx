import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { pageHref } from "./altsisPath";
import { findLessons, groupsOf, lessonsFor, QUICK, readChapters, ROLES, seenBy, TChapter, TLesson, TRole, TWho } from "./lessonDoc";
import LessonCard from "./LessonCard";
import { Choices } from "./parts";
import { useLearned } from "./useLearned";
import style from "./learn.module.scss";

/** 찾은 강의는 이만큼만 보인다 */
const FOUND = 12;

/**
 * 지금 보는 자리. 주소에 있어 뒤로 가기와 링크가 듣는다.
 *   /guide/learn?who=admin#school          빠르게 시작하기의 한 걸음
 *   /guide/learn?view=all                  전체 강의의 장 목록
 *   /guide/learn?view=share                장 하나
 *   /guide/learn#signup                    강의 하나(문서와 새 소식이 가리키는 주소)
 */
const readPlace = (search: string, hash: string, chapters: TChapter[]) => {
  const params = new URLSearchParams(search);
  const who = params.get("who") as TWho | null;
  const view = params.get("view");
  const asked = lessonsFor(chapters, "all").find(({ id }) => id === decodeURIComponent(hash.slice(1))) ?? null;
  const role = ROLES.find((one) => one === who) ?? null;
  if (!view && (!asked || (role && QUICK[role].includes(asked.id)))) return { mode: "quick" as const, role: role ?? ROLES[0], asked };
  const chapter = chapters.find(({ id }) => id === (asked?.chapter ?? view)) ?? null;
  // 주소로 연 강의가 고른 사람의 것이 아니면 모두를 보인다
  return { mode: "all" as const, role: role && !(asked && !seenBy(role)(asked)) ? role : ("all" as const), asked, chapter };
};

type TRow = { lesson: TLesson; number: number; learned: string[]; onOpen: (lesson: TLesson) => void };
const LessonRow = ({ lesson, number, learned, onOpen }: TRow) => {
  const done = learned.includes(lesson.id);
  return (
    <li>
      <button type="button" onClick={() => onOpen(lesson)}>
        <b className={style.number} data-done={done || undefined}>
          {done ? "✓" : number}
        </b>
        <span>{lesson.title}</span>
      </button>
    </li>
  );
};

type TList = { lessons: TLesson[]; learned: string[]; onOpen: (lesson: TLesson) => void };
const LessonList = ({ lessons, learned, onOpen }: TList) => (
  <ol className={style.list}>
    {lessons.map((lesson, i) => (
      <LessonRow key={lesson.id} lesson={lesson} number={i + 1} learned={learned} onOpen={onOpen} />
    ))}
  </ol>
);

/** 장을 고르는 첫 화면. 강의가 아니라 묶음의 이름만 보인다 */
const ChapterList = ({ chapters, who, onPick }: { chapters: TChapter[]; who: TWho; onPick: (id: string) => void }) => (
  <ol className={style.chapters}>
    {chapters
      .map((chapter) => ({ ...chapter, groups: groupsOf(chapter.lessons.filter(seenBy(who))) }))
      .filter(({ groups }) => groups.length)
      .map(({ id, title, groups }, i) => (
        <li key={id}>
          <button type="button" onClick={() => onPick(id)}>
            <b className={style.number}>{i + 1}</b>
            <strong>{title}</strong>
            <span>
              {groups.map(({ name }) => (
                <span key={name}>{name}</span>
              ))}
            </span>
          </button>
        </li>
      ))}
  </ol>
);

/** 따라 하기 강좌. 역할마다 꼭 할 것만 이어 하는 「빠르게 시작하기」와, 장으로 찾는 「전체 강의」. 마친 강의는 기억한다 */
const LearnPage = ({ base, docs }: { base: string; docs: Record<string, string> }) => {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const { learned, mark } = useLearned();
  const chapters = useMemo(() => readChapters(docs), [docs]);
  const [query, setQuery] = useState("");
  const [finished, setFinished] = useState(false);
  const place = readPlace(search, hash, chapters);
  const { mode, asked } = place;

  const go = (params: Record<string, string>, id = "") => {
    const text = new URLSearchParams(params).toString();
    setFinished(false);
    navigate(`${pageHref(base, "learn")}${text ? `?${text}` : ""}${id ? `#${id}` : ""}`);
  };
  const t = (key: string, values?: Record<string, string | number>) => i18n.t(`pages:altsis.learn.${key}`, { defaultValue: "", ...values });
  const open = (lesson: TLesson) => go({ view: lesson.chapter, who: place.role }, lesson.id);
  const top = `${search}${hash}`;
  useEffect(() => {
    // 강의나 장을 바꾸면 처음부터 읽는다
    document.getElementById("altsis-learn")?.scrollIntoView?.({ block: "start" });
  }, [top, finished]);

  const quick = (role: TRole) => {
    const lessons = QUICK[role].map((id) => lessonsFor(chapters, "all").find((lesson) => lesson.id === id)).filter((lesson): lesson is TLesson => Boolean(lesson));
    const lesson = asked ?? lessons.find(({ id }) => !learned.includes(id)) ?? lessons[0];
    const at = lessons.indexOf(lesson);
    const next = lessons[at + 1];
    return (
      <div className={style.quick}>
        <nav aria-label={t("quick")}>
          <h2>{t("quickFor", { who: i18n.t(`pages:altsis.who.${role}`) })}</h2>
          <ol>
            {lessons.map((one, i) => (
              <li key={one.id}>
                <button type="button" aria-current={one === lesson && !finished ? "step" : undefined} onClick={() => go({ who: role }, one.id)}>
                  <b className={style.number} data-done={learned.includes(one.id) || undefined}>
                    {learned.includes(one.id) ? "✓" : i + 1}
                  </b>
                  <span>{one.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        {finished ? (
          <div className={style.finished} role="status">
            <h2>{t("ready")}</h2>
            <p>{t("readyText")}</p>
            <button type="button" className={style.go} onClick={() => go({ view: "all", who: role })}>
              {t("all")}
            </button>
          </div>
        ) : (
          <LessonCard
            key={lesson.id}
            base={base}
            lesson={lesson}
            place={t("step", { n: at + 1, all: lessons.length })}
            done={learned.includes(lesson.id)}
            onDone={(done) => mark(lesson.id, done)}
            next={next?.title}
            onNext={() => {
              mark(lesson.id, true);
              if (next) go({ who: role }, next.id);
              else setFinished(true);
            }}
          />
        )}
      </div>
    );
  };

  const everything = (who: TWho, chapter: TChapter | null) => {
    const back = (label: string, params: Record<string, string>) => (
      <button type="button" className={style.back} onClick={() => go(params)}>
        ‹ {label}
      </button>
    );
    if (query.trim()) {
      const found = findLessons(lessonsFor(chapters, who), query).slice(0, FOUND);
      return found.length ? <LessonList lessons={found} learned={learned} onOpen={(lesson) => { setQuery(""); open(lesson); }} /> : <p className={style.nothing}>{t("nothing")}</p>;
    }
    if (!chapter) return <ChapterList chapters={chapters} who={who} onPick={(id) => go({ view: id, who })} />;
    const mine = chapter.lessons.filter(seenBy(who));
    if (!asked)
      return (
        <>
          {back(t("all"), { view: "all", who })}
          <h2 className={style.chapter_name}>{chapter.title}</h2>
          <div className={style.groups}>
            {groupsOf(mine).map(({ name, lessons }) => (
              <section key={name}>
                <h3>{name}</h3>
                <LessonList lessons={lessons} learned={learned} onOpen={open} />
              </section>
            ))}
          </div>
        </>
      );
    const next = mine[mine.indexOf(asked) + 1];
    return (
      <>
        {back(chapter.title, { view: chapter.id, who })}
        <LessonCard
          key={asked.id}
          base={base}
          lesson={asked}
          place={asked.group}
          done={learned.includes(asked.id)}
          onDone={(done) => mark(asked.id, done)}
          next={next?.title}
          onNext={() => {
            mark(asked.id, true);
            if (next) open(next);
            else go({ view: chapter.id, who });
          }}
        />
      </>
    );
  };

  const roles: TWho[] = mode === "quick" ? [...ROLES] : ["all", ...ROLES];
  const pick = (who: TWho) => {
    if (place.mode === "quick") go({ who });
    else go({ view: place.chapter?.lessons.some(seenBy(who)) ? place.chapter.id : "all", who });
  };
  return (
    <>
      <header id="altsis-learn" className={style.top}>
        <h1>{t("name")}</h1>
        <div className={style.modes} role="group" aria-label={t("mode")}>
          <button type="button" aria-pressed={mode === "quick"} onClick={() => go(place.role === "all" ? {} : { who: place.role })}>
            {t("quick")}
          </button>
          <button type="button" aria-pressed={mode === "all"} onClick={() => go({ view: "all", who: place.role })}>
            {t("all")}
          </button>
        </div>
        <div className={style.tools}>
          <Choices<TWho> label={t("who")} value={place.role} onChange={pick} options={roles.map((value) => ({ value, label: i18n.t(`pages:altsis.who.${value}`) }))} />
          {mode === "all" && <input type="search" value={query} placeholder={t("find")} aria-label={t("find")} onChange={(event) => setQuery(event.target.value)} />}
        </div>
      </header>
      <section className={style.course}>{place.mode === "quick" ? quick(place.role) : everything(place.role, place.chapter)}</section>
    </>
  );
};

export default LearnPage;
