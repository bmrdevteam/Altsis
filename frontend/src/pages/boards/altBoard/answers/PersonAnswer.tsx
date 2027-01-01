/** 「사람」 질문: 이름이나 아이디로 찾아 한 사람을 고른다. 학생만 고르는 질문이면 StudentAnswer가 맡는다. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TPickedStudent } from "types/activityLink";
import type { TAltFormField } from "types/altForm";
import type { TBoard } from "types/board";
import { pickedPersonText } from "utils/pickedPerson";
import useBoardPeople, { TBoardPerson } from "../../useBoardPeople";
import board from "../altBoard.module.scss";
import StudentAnswer from "./StudentAnswer";

type Props = {
  board: TBoard;
  formId: string;
  field: TAltFormField;
  value?: TPickedStudent;
  disabled: boolean;
  onChange: (person: TPickedStudent | undefined) => void;
};

const WAIT = 300;

const AnyoneAnswer = ({ board: where, value, disabled, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const { searchPeople } = useBoardPeople();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<TBoardPerson[]>([]);

  useEffect(() => {
    if (!query.trim()) return setFound([]);
    let alive = true;
    const timer = window.setTimeout(() => {
      searchPeople(where, query)
        .then((people) => alive && setFound(people))
        .catch(() => undefined);
    }, WAIT);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 찾는 말이 바뀔 때만
  }, [query, where]);

  if (value?.userName) {
    if (disabled) return <div className={board.userSelectDisplay}>{pickedPersonText(value, " ")}</div>;
    return (
      <div className={board.userSelectContainer}>
        <div className={board.userSelectSelected}>
          <span>{pickedPersonText(value, " ")}</span>
          <button type="button" className={board.removeBtn} aria-label={t("student.clear")} onClick={() => onChange(undefined)}>
            ×
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className={board.userSelectContainer}>
      <input className={board.textInput} placeholder={t("builder.approval.search")} value={query} onChange={(event) => setQuery(event.target.value)} disabled={disabled} />
      {found.length > 0 && (
        <div className={board.userSearchDropdown}>
          {found.map((person) => (
            <div
              key={person._id}
              className={board.userSearchItem}
              onClick={() => {
                onChange({ user: person._id, userId: person.userId, userName: person.userName });
                setQuery("");
              }}
            >
              {pickedPersonText({ ...person, user: person._id }, " ")}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const PersonAnswer = (props: Props) =>
  props.field.validation?.people === "student" ? (
    <StudentAnswer formId={props.formId} label={props.field.label} value={props.value} disabled={props.disabled} onChange={props.onChange} />
  ) : (
    <AnyoneAnswer {...props} />
  );

export default PersonAnswer;
