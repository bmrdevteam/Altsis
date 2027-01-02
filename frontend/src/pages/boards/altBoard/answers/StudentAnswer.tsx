/**
 * 「학생」 질문: 칸을 누르면 내 학생이 먼저 보이고, 이름을 쓰면 학교 전체에서 찾는다.
 * 학생에게는 자기가 먼저 보인다. 자녀가 한 명인 학부모는 고를 것이 없어 저절로 들어간다.
 */
import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { Segmented } from "components/panel/Panel";
import { useAuth } from "contexts/authContext";
import useActivityLinkAPI from "hooks/useActivityLinkAPI";
import useOutsideClick from "hooks/useOutsideClick";
import type { TPickedStudent } from "types/activityLink";
import { pickedClass } from "utils/pickedPerson";
import style from "./answers.module.scss";

type Props = {
  formId: string;
  label: string;
  value?: TPickedStudent;
  disabled: boolean;
  onChange: (student: TPickedStudent | undefined) => void;
};
type TScope = "mine" | "all";

const WAIT = 250;

export const StudentLine = ({ student }: { student: TPickedStudent }) => (
  <>
    <span className={style.face} aria-hidden="true">
      {student.userName.slice(0, 1)}
    </span>
    <b>{student.userName}</b>
    <small>{pickedClass(student)}</small>
  </>
);

const StudentAnswer = ({ formId, label, value, disabled, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const { RActivityStudents } = useActivityLinkAPI();
  const { currentUser, currentRegistration } = useAuth();
  const isParent = currentUser?.isParent === true;
  const isStaff = !isParent && currentRegistration?.role !== "student";
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { active: isOpen, setActive: setIsOpen, RefObject: boxRef } = useOutsideClick();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<TScope>("mine");
  const [mine, setMine] = useState<TPickedStudent[] | null>(null);
  const [found, setFound] = useState<{ q: string; students: TPickedStudent[] } | null>(null);
  const [at, setAt] = useState(0);

  const text = query.trim();
  const ownMatches = (mine || []).filter((one) => one.userName.includes(text));
  // 내 학생 가운데 없는 이름을 쓰면 단추를 누르지 않아도 전체에서 찾는다
  const showsAll = scope === "all" || !mine?.length || (!!text && !ownMatches.length);
  const searched = found?.q === text;
  const shown = showsAll ? (text && searched ? found.students : []) : ownMatches;

  const open = () => {
    setIsOpen(true);
    if (mine) return;
    RActivityStudents({ query: { form: formId } })
      .then((result) => setMine(result.mine))
      .catch(() => setMine([]));
  };

  useEffect(() => {
    if (!isOpen || !mine || !showsAll || !text || searched) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      RActivityStudents({ query: { form: formId, q: text } })
        .then(({ students }) => alive && setFound({ q: text, students }))
        .catch(() => alive && setFound({ q: text, students: [] }));
    }, WAIT);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 찾는 말이 바뀔 때만
  }, [isOpen, mine, showsAll, text, searched, formId]);
  useEffect(() => setAt(0), [text, showsAll]);

  const isAsked = isParent && !disabled && !value?.userName;
  const askedOnce = useRef(false);
  useEffect(() => {
    if (!isAsked || askedOnce.current) return;
    askedOnce.current = true;
    RActivityStudents({ query: { form: formId } })
      .then((result) => {
        setMine(result.mine);
        if (result.mine.length === 1) onChange(result.mine[0]);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 열 때 한 번. 지운 뒤에 다시 채우지 않는다
  }, [isAsked, formId]);

  const pick = (student: TPickedStudent) => {
    onChange(student);
    setIsOpen(false);
    setQuery("");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") return setIsOpen(false);
    if (event.key === "Enter") {
      event.preventDefault();
      if (isOpen && shown[at]) pick(shown[at]);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !shown.length) return;
    event.preventDefault();
    setAt((now) => (now + step + shown.length) % shown.length);
  };

  if (value?.userName) {
    return (
      <div className={style.picked} data-disabled={disabled ? "" : undefined}>
        <StudentLine student={value} />
        {!disabled && (
          <button
            type="button"
            className={style.iconButton}
            aria-label={t("student.clear")}
            title={t("student.clear")}
            onClick={() => {
              onChange(undefined);
              window.setTimeout(() => inputRef.current?.focus());
            }}
          >
            <Svg type="x" width="18px" height="18px" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={style.student} ref={boxRef}>
      <label className={style.search}>
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-label={label}
          aria-activedescendant={isOpen && shown[at] ? `${listId}-${at}` : undefined}
          autoComplete="off"
          placeholder={t("student.search")}
          value={query}
          disabled={disabled}
          onFocus={open}
          onClick={open}
          onChange={(event) => {
            setQuery(event.target.value);
            open();
          }}
          onKeyDown={onKeyDown}
        />
        <Svg type="search" width="18px" height="18px" />
      </label>
      {isOpen && mine && (mine.length > 0 || text) && (
        <div className={style.found}>
          {mine.length > 0 && isStaff && (
            <div className={style.scopes}>
              <Segmented
                label={t("student.range")}
                value={showsAll ? "all" : "mine"}
                options={[
                  { value: "mine", label: t("student.mine") },
                  { value: "all", label: t("student.all") },
                ]}
                onChange={(next) => {
                  setScope(next);
                  if (next === "mine" && !ownMatches.length) setQuery("");
                  inputRef.current?.focus();
                }}
              />
            </div>
          )}
          <div id={listId} role="listbox" aria-label={label}>
            {shown.map((student, index) => (
              <button
                key={student.user}
                id={`${listId}-${index}`}
                type="button"
                role="option"
                aria-selected={index === at}
                className={style.studentRow}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setAt(index)}
                onClick={() => pick(student)}
              >
                <StudentLine student={student} />
              </button>
            ))}
          </div>
          {!shown.length && (searched || !showsAll || !text) && <p className={style.none}>{t(text ? "student.none" : "student.typeName")}</p>}
        </div>
      )}
    </div>
  );
};

export default StudentAnswer;
