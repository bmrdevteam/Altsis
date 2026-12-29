import i18n from "i18n";
import { ReactNode, SyntheticEvent, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { DocumentView } from "components/markdown";
import { countKey } from "i18n/countKey";
import { TAltForm, TAltFormField } from "types/altForm";
import { TQuizExamSettings } from "types/quizExam";
import FieldDocResources from "../FieldDocResources";
import { TFormFileRef } from "../formFilePreview";
import { clockText, examFields, examHurryMs, examPages } from "./examRules";
import style from "./exam.module.scss";

type Props = {
  form: TAltForm;
  settings: TQuizExamSettings;
  seed: number;
  /** 지금 보이는 안내 글과 문항(조건에 맞는 것만) */
  fields: TAltFormField[];
  errors: Record<string, string>;
  left: number | null;
  busy: boolean;
  unsaved: boolean;
  renderField: (field: TAltFormField, disabled: boolean) => ReactNode;
  onPreview: (file: TFormFileRef) => void;
  /** 비어 있는 필수 문항의 id들. 있으면 칸 밑에 알린다 */
  findMissing: () => Promise<string[]>;
  isAnswered: (field: TAltFormField) => boolean;
  onSubmit: () => void;
};

const stop = (e: SyntheticEvent) => e.preventDefault();

const IntroBody = ({ field, onPreview }: { field: TAltFormField; onPreview: Props["onPreview"] }) => (
  <>
    <DocumentView content={field.content || ""} />
    <FieldDocResources attachments={field.attachments} links={field.links} onPreview={onPreview} />
  </>
);

const Intro = ({ field, onPreview }: { field: TAltFormField; onPreview: Props["onPreview"] }) => (
  <div className={style.intro}>
    {field.label?.trim() && <strong>{field.label}</strong>}
    <IntroBody field={field} onPreview={onPreview} />
  </div>
);

/** 앞 문항에서 보인 안내 글. 접어 두고 다시 읽을 때 편다 */
const IntroAgain = ({ field, onPreview }: { field: TAltFormField; onPreview: Props["onPreview"] }) => (
  <details className={`${style.intro} ${style.again}`}>
    <summary>{field.label?.trim() || i18n.t("forms:exam.intro")}</summary>
    <IntroBody field={field} onPreview={onPreview} />
  </details>
);

/**
 * 시험 화면. 메뉴를 덮고 문항만 보인다. 답 칸은 응답 화면의 것(renderField)을 그대로 쓴다.
 * Alter를 쓰게 둔 시험은 위쪽 줄(Alter가 있는 곳)을 덮지 않는다.
 */
const ExamScreen = ({ form, settings, seed, fields, errors, left, busy, unsaved, renderField, onPreview, findMissing, isAnswered, onSubmit }: Props) => {
  const [at, setAt] = useState(0);
  const [asking, setAsking] = useState(false);
  // 순서는 모든 문항으로 정한다: 조건 문항이 나타나거나 사라져도 다른 문항의 자리는 그대로다
  const order = useMemo(() => examFields(form.fields, settings, seed), [form.fields, settings, seed]);
  const pages = useMemo(() => {
    const shown = new Set(fields.map((field) => field._id));
    return examPages(order.filter((field) => shown.has(field._id)));
  }, [order, fields]);
  const index = Math.min(at, Math.max(0, pages.length - 1));
  const blanks = pages.filter(({ question }) => !isAnswered(question)).length;

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const go = (next: number) => {
    setAt(next);
    if (!settings.oneByOne) document.getElementById(`exam-${pages[next]?.question._id}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const askSubmit = async () => {
    const missing = await findMissing();
    const first = pages.findIndex(({ question }) => missing.includes(question._id));
    if (first >= 0) go(first);
    else if (!missing.length) setAsking(true);
  };

  const guard = settings.blockCopy ? { onCopyCapture: stop, onCutCapture: stop, onPasteCapture: stop, onContextMenuCapture: stop, onDragStartCapture: stop } : {};

  const renderPage = (page: (typeof pages)[number], number: number) => (
    <section key={page.question._id} id={`exam-${page.question._id}`} className={style.question}>
      {settings.oneByOne && page.above.map((field) => <IntroAgain key={field._id} field={field} onPreview={onPreview} />)}
      {page.intro.map((field) => (
        <Intro key={field._id} field={field} onPreview={onPreview} />
      ))}
      <h3 className={style.label} id={`exam-label-${page.question._id}`}>
        <em>{number}</em>
        <span>
          {page.question.label}
          {page.question.required && <i aria-label={i18n.t("forms:builder.field.required")}>*</i>}
        </span>
        {Number(page.question.points) > 0 && (
          <small>{i18n.t(page.question.points === 1 ? "forms:renderer.quiz.pointsOne" : "forms:renderer.quiz.pointsMany", { n: page.question.points })}</small>
        )}
      </h3>
      <div className={style.answer} role="group" aria-labelledby={`exam-label-${page.question._id}`}>
        {renderField(page.question, busy)}
      </div>
      {errors[page.question._id] && <p className={style.error}>{errors[page.question._id]}</p>}
      {page.after.length > 0 && (
        <div className={style.after}>
          {page.after.map((field) => (
            <Intro key={field._id} field={field} onPreview={onPreview} />
          ))}
        </div>
      )}
    </section>
  );

  return createPortal(
    <div className={`${style.screen} ${settings.alterOff ? "" : style.underNavbar} ${settings.blockCopy ? style.noCopy : ""}`} {...guard}>
      <header className={style.bar}>
        <strong className={style.title}>{form.title}</strong>
        {unsaved && <span className={style.unsaved}>{i18n.t("forms:exam.unsaved")}</span>}
        {left !== null && (
          <span className={`${style.clock} ${left <= examHurryMs(settings.minutes) ? style.hurry : ""}`} role="timer" aria-label={i18n.t("forms:exam.left")}>
            <Svg type="time" width="18px" height="18px" />
            {clockText(left)}
          </span>
        )}
        <button type="button" className={style.submit} onClick={askSubmit} disabled={busy}>
          {i18n.t("forms:exam.submit")}
        </button>
      </header>
      <main className={style.body} {...(busy ? { inert: "" } : {})}>
        <nav className={style.numbers} aria-label={i18n.t("forms:exam.numbers")}>
          {pages.map(({ question }, i) => (
            <button
              key={question._id}
              type="button"
              className={`${isAnswered(question) ? style.done : ""} ${settings.oneByOne && i === index ? style.current : ""}`}
              aria-current={settings.oneByOne && i === index ? "step" : undefined}
              aria-label={i18n.t(isAnswered(question) ? "forms:exam.numberDone" : "forms:exam.number", { n: i + 1 })}
              onClick={() => go(i)}
            >
              {i + 1}
            </button>
          ))}
        </nav>
        {settings.oneByOne ? pages[index] && renderPage(pages[index], index + 1) : pages.map((page, i) => renderPage(page, i + 1))}
        {settings.oneByOne && (
          <div className={style.steps}>
            <button type="button" onClick={() => go(index - 1)} disabled={index === 0}>
              <Svg type="chevronLeft" width="18px" height="18px" />
              {i18n.t("forms:exam.prev")}
            </button>
            <button type="button" className={style.next} onClick={() => go(index + 1)} disabled={index >= pages.length - 1}>
              {i18n.t("forms:exam.next")}
              <Svg type="chevronRight" width="18px" height="18px" />
            </button>
          </div>
        )}
      </main>
      {asking && (
        <Popup
          setState={setAsking}
          title={i18n.t("forms:exam.ask.title")}
          closeBtn
          style={{ maxWidth: "360px", width: "calc(100% - 32px)", borderRadius: "12px" }}
          footer={
            <Button
              onClick={() => {
                setAsking(false);
                onSubmit();
              }}
              disabled={busy}
            >
              {i18n.t("forms:exam.submit")}
            </Button>
          }
        >
          <p className={style.ask}>{blanks ? i18n.t(countKey("forms:exam.ask.blank", blanks), { n: blanks }) : i18n.t("forms:exam.ask.all")}</p>
        </Popup>
      )}
    </div>,
    document.body
  );
};

export default ExamScreen;
