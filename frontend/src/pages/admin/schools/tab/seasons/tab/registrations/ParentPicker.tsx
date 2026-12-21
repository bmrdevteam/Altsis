/**
 * 학생에게 연결할 학부모를 고른다(#2363). 담임 칸과 같은 자리에 쓴다.
 */
import style from "./parentPicker.module.scss";
import { ParentOption } from "./parentLinks";

type Props = {
  options: ParentOption[];
  /** 고른 학부모의 user _id */
  value: string[];
  onChange: (next: string[]) => void;
};

const ParentPicker = ({ options, value, onChange }: Props) => {
  const byUser = new Map(options.map((option) => [option.user, option]));
  const rest = options.filter((option) => !value.includes(option.user));

  return (
    <div className={style.picker}>
      <label className={style.label} htmlFor="parent-picker-add">
        학부모
      </label>
      {value.length > 0 && (
        <ul className={style.chips}>
          {value.map((user) => {
            const name = byUser.get(user)?.userName ?? user;
            return (
              <li key={user} className={style.chip}>
                {name}
                <button
                  type="button"
                  className={style.remove}
                  aria-label={`${name} 빼기`}
                  onClick={() => onChange(value.filter((id) => id !== user))}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <select
        id="parent-picker-add"
        className={style.select}
        value=""
        disabled={rest.length === 0}
        onChange={(e) => {
          if (e.target.value) onChange([...value, e.target.value]);
        }}
      >
        <option value="">추가</option>
        {rest.map((option) => (
          <option key={option.user} value={option.user}>
            {option.userName}({option.userId})
          </option>
        ))}
      </select>
    </div>
  );
};

export default ParentPicker;
