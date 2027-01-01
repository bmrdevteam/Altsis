import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { LessonPlay, TStep } from "components/screenDemo/lessonPlay";
import { useFilm } from "components/screenDemo/useFilm";
import ScreenStill from "components/screenDemo/ScreenStill";
import screenStyle from "components/screenDemo/screenDemo.module.scss";
import { TLesson } from "./lessonDoc";
import style from "./learn.module.scss";

const StepList = ({ steps, at }: { steps: string[]; /** 지금 걸음. 없으면 읽기만 하는 강의 */ at?: number }) => (
  <ol className={at === undefined ? style.steps_read : style.steps}>
    {steps.map((step, i) => {
      const last = i === steps.length - 1;
      const done = at !== undefined && (i < at || (last && at === i));
      return (
        <li key={`${i}-${step}`} aria-current={at === i ? "step" : undefined} className={done ? style.step_done : undefined}>
          {step}
        </li>
      );
    })}
  </ol>
);

/** 화면을 직접 눌러 보는 강의 */
const PlayRun = ({ lesson, play }: { lesson: TLesson; play: TStep[] }) => {
  const film = useFilm();
  const canvas = useRef<HTMLCanvasElement>(null);
  const runner = useRef<LessonPlay | null>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!film || !canvas.current) return undefined;
    const current = new LessonPlay(canvas.current, film, play, setAt);
    runner.current = current;
    return () => {
      runner.current = null;
      current.leave();
    };
  }, [film, play]);
  const last = at === play.length - 1;
  return (
    <div className={`${style.run} ${lesson.phone ? style.run_phone : ""}`}>
      <div className={style.screen}>
        {/* 화면을 누르는 것과 「다음」 단추가 같은 일을 한다. 자판으로는 단추를 쓴다. */}
        <canvas
          ref={canvas}
          className={`${screenStyle.canvas} ${screenStyle.touch} ${lesson.phone ? screenStyle.phone : ""}`}
          role="img"
          aria-label={lesson.steps[at]}
          onClick={(event) => runner.current?.touch(event.clientX, event.clientY)}
        />
      </div>
      <div>
        <StepList steps={lesson.steps} at={at} />
        <div className={style.walk}>
          <button type="button" disabled={!film || !at} onClick={() => runner.current?.previous()}>
            {i18n.t("pages:altsis.learn.previous")}
          </button>
          <button type="button" className={style.primary} disabled={!film} onClick={() => runner.current?.next()}>
            {i18n.t(last ? "pages:altsis.learn.again" : "pages:altsis.learn.next")}
          </button>
        </div>
      </div>
    </div>
  );
};

/** 차례대로 할 일. 화면이 있는 강의는 눌러 보고, 나머지는 읽는다 */
const LessonRun = ({ lesson }: { lesson: TLesson }) => {
  if (lesson.play) return <PlayRun key={lesson.id} lesson={lesson} play={lesson.play} />;
  if (lesson.picture)
    return (
      <div className={`${style.run} ${style.run_only}`}>
        <figure className={style.picture}>
          <img src={lesson.picture.src} alt={lesson.picture.caption} />
          <figcaption aria-hidden="true">{lesson.picture.caption}</figcaption>
        </figure>
        <StepList steps={lesson.steps} />
      </div>
    );
  return (
    <div className={`${style.run} ${lesson.still ? style.run_read : style.run_only}`}>
      <StepList steps={lesson.steps} />
      {lesson.still && (
        <figure>
          <div className={style.screen}>
            <ScreenStill screen={lesson.still.screen} label={lesson.still.caption} />
          </div>
          <figcaption>{lesson.still.caption}</figcaption>
        </figure>
      )}
    </div>
  );
};

export default LessonRun;
