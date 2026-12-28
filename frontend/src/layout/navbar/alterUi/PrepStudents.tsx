import i18n from "i18n";
import card from "./ToneCard.module.scss";
import style from "../Alter.module.scss";

export type TPrepStudent = {
  studentId: string;
  studentName: string;
  studentGrade: string;
  caption?: string;
};

type Props = {
  candidates: TPrepStudent[];
  selectedIds: string[];
  max: number;
  defaultBatch: number;
  emptyText: string;
  onToggle: (id: string) => void;
  onSelectDefault: () => void;
  onSelectAll: () => void;
  onClear: () => void;
};

/** 이름이 같은 학생은 학년과 학번으로 가린다. 다 다르면 이름만 보인다. */
const nameOf = (student: TPrepStudent, twins: boolean) => {
  const name = student.studentName || i18n.t("alter:prep.noName");
  if (!twins) return name;
  return [name, student.studentGrade, student.caption ?? student.studentId].filter(Boolean).join(" · ");
};

/** 설정 카드의 학생 고르기: 이름 칩과 한꺼번에 고르는 단추 */
const PrepStudents = ({ candidates, selectedIds, max, defaultBatch, emptyText, onToggle, onSelectDefault, onSelectAll, onClear }: Props) => {
  if (!candidates.length) return <p className={style.prepText}>{emptyText}</p>;
  const names = candidates.map((student) => student.studentName);
  const picked = new Set(selectedIds);
  const counted = names.reduce((map, name) => map.set(name, (map.get(name) || 0) + 1), new Map<string, number>());
  const actions = [
    { label: i18n.t("alter:prep.defaultBatch", { n: defaultBatch }), run: onSelectDefault },
    { label: candidates.length > max ? i18n.t("alter:prep.allMax", { max }) : i18n.t("alter:prep.all"), run: onSelectAll },
    { label: i18n.t("alter:prep.clear"), run: onClear },
  ];
  return (
    <div className={`${card.chips} ${style.prepStudents}`}>
      {actions.map(({ label, run }) => (
        <button key={label} type="button" className={`${card.chip} ${card.chipAction}`} onClick={run}>
          {label}
        </button>
      ))}
      {candidates.map((student) => {
        const checked = picked.has(student.studentId);
        return (
          <label key={student.studentId} className={card.chip} title={[student.studentGrade, student.caption ?? student.studentId].filter(Boolean).join(" · ")}>
            <input type="checkbox" checked={checked} disabled={!checked && selectedIds.length >= max} onChange={() => onToggle(student.studentId)} />
            <span>{nameOf(student, (counted.get(student.studentName) || 0) > 1)}</span>
          </label>
        );
      })}
    </div>
  );
};

export default PrepStudents;
