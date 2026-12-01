import { FormEvent, useState } from "react";
import { useSearchParams } from "react-router-dom";
import style from "./stylePreview.module.scss";

type Scene = "activity" | "form" | "boards";

const SCENES: { id: Scene; label: string }[] = [
  { id: "activity", label: "활동" },
  { id: "form", label: "양식" },
  { id: "boards", label: "보드" },
];

const isScene = (value: string | null): value is Scene =>
  value === "activity" || value === "form" || value === "boards";

const StylePreview = () => {
  const [params, setParams] = useSearchParams();
  const requested = params.get("scene");
  const scene: Scene = isScene(requested) ? requested : "activity";

  const openScene = (next: Scene) => {
    const nextParams = new URLSearchParams(params);
    if (next === "activity") nextParams.delete("scene");
    else nextParams.set("scene", next);
    setParams(nextParams, { replace: true });
  };

  return (
    <div className={style.page}>
      <div
        className={`${style.frame} ${
          scene === "boards" ? style.frameBoards : ""
        }`}
      >
        <h1 className={style.srOnly}>스타일 미리보기</h1>
        <nav className={style.nav} aria-label="스타일 장면">
          {SCENES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${style.navBtn} ${
                scene === item.id ? style.navBtnOn : ""
              }`}
              aria-pressed={scene === item.id}
              onClick={() => openScene(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <p className={style.note}>예시 데이터입니다. 저장되지 않습니다.</p>
        {scene === "activity" && <ActivityScene onOpenForm={() => openScene("form")} />}
        {scene === "form" && <FormScene />}
        {scene === "boards" && <BoardScene />}
      </div>
    </div>
  );
};

const ActivityScene = ({ onOpenForm }: { onOpenForm: () => void }) => (
  <div className={style.stack}>
    <section className={style.stack} aria-labelledby="todo-heading">
      <h2 id="todo-heading" className={style.sectionLabel}>
        할 일
      </h2>
      <button type="button" className={style.poster} onClick={onOpenForm}>
        <span className={`${style.bar} ${style.barTodo}`} aria-hidden />
        <span className={style.posterBody}>
          <span className={style.posterTitle}>현장학습 동의서</span>
          <span className={style.posterMeta}>내일 마감</span>
          <span className={style.stamp}>필수</span>
        </span>
      </button>
      <article className={style.poster}>
        <span className={`${style.bar} ${style.barGrade}`} aria-hidden />
        <div className={style.posterBody}>
          <h3 className={style.posterTitle}>과학 실험 보고서</h3>
          <p className={style.posterMeta}>채점 대기 4건</p>
        </div>
      </article>
    </section>
    <section className={style.stack} aria-labelledby="activity-heading">
      <h2 id="activity-heading" className={style.sectionLabel}>
        활동
      </h2>
      <ul className={style.quietList}>
        <li>독서 기록 · 제출 완료</li>
        <li>주간 성찰 · 마감</li>
      </ul>
    </section>
  </div>
);

const FormScene = () => {
  const [phone, setPhone] = useState("");
  const [memo, setMemo] = useState("");
  const [attend, setAttend] = useState<"yes" | "no" | "">("");
  const [sent, setSent] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSent(true);
  };

  return (
    <form className={style.form} onSubmit={submit}>
      <header className={style.titleCard}>
        <div className={style.stripe} aria-hidden />
        <h2 className={style.formTitle}>현장학습 동의서</h2>
        <p className={style.formSub}>3월 12일 남산 현장학습</p>
      </header>

      <div className={style.fieldLoud}>
        <label className={style.fieldLabel} htmlFor="guardian-phone">
          보호자 연락처
        </label>
        <input
          id="guardian-phone"
          className={style.input}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          autoComplete="tel"
        />
      </div>

      <fieldset className={style.fieldQuiet}>
        <legend className={style.fieldLabel}>참여 여부</legend>
        <div className={style.choices}>
          <button
            type="button"
            className={`${style.choice} ${
              attend === "yes" ? style.choiceOn : ""
            }`}
            aria-pressed={attend === "yes"}
            onClick={() => setAttend("yes")}
          >
            참석
          </button>
          <button
            type="button"
            className={`${style.choice} ${
              attend === "no" ? style.choiceOn : ""
            }`}
            aria-pressed={attend === "no"}
            onClick={() => setAttend("no")}
          >
            불참
          </button>
        </div>
      </fieldset>

      <div className={style.fieldQuiet}>
        <label className={style.fieldLabel} htmlFor="form-memo">
          메모
        </label>
        <input
          id="form-memo"
          className={style.inputQuiet}
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
        />
      </div>

      <div className={style.submitRow}>
        {sent && (
          <p className={style.sent} role="status">
            제출했습니다.
          </p>
        )}
        <button type="submit" className={style.submit}>
          제출
        </button>
      </div>
    </form>
  );
};

const BOARDS = [
  {
    name: "1학년 홈",
    foot: "수업",
    tone: "navy",
    todo: "할 일 2",
  },
  { name: "과학 실험", foot: "수업", tone: "yellow" },
  { name: "독서 모임", foot: "동아리", tone: "green" },
  { name: "학생회", foot: "학교", tone: "coral" },
] as const;

const coverToneClass = (tone: (typeof BOARDS)[number]["tone"]) => {
  if (tone === "navy") return style.cover_navy;
  if (tone === "yellow") return style.cover_yellow;
  if (tone === "green") return style.cover_green;
  return style.cover_coral;
};

const BoardScene = () => (
  <section className={style.stack} aria-labelledby="boards-heading">
    <h2 id="boards-heading" className={style.boardHeading}>
      보드
    </h2>
    <ul className={style.boardGrid}>
      {BOARDS.map((board) => (
        <li
          key={board.name}
          className={`${style.boardCard} ${
            "todo" in board ? style.boardCardTodo : ""
          }`}
        >
          <div className={`${style.cover} ${coverToneClass(board.tone)}`}>
            {"todo" in board && <span className={style.todoStamp}>{board.todo}</span>}
            <span className={style.boardName}>{board.name}</span>
          </div>
          <div className={style.boardFoot}>{board.foot}</div>
        </li>
      ))}
    </ul>
  </section>
);

export default StylePreview;
