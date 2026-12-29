/** 「사용자」 탭 안에서 보기를 바꾸는 단추 줄(명단·출석부·모아보기·내 출석). 담당 화면과 수강 화면이 함께 쓴다. */
import style from "./Mentoring/attendance.module.scss";

type Props<T extends string> = {
  views: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
};

const ViewSwitch = <T extends string>({ views, value, onChange }: Props<T>) => (
  <div className={style.switch} role="tablist">
    {views.map((view) => (
      <button
        key={view.key}
        type="button"
        role="tab"
        aria-selected={view.key === value}
        className={view.key === value ? style.active : ""}
        onClick={() => onChange(view.key)}
      >
        {view.label}
      </button>
    ))}
  </div>
);

export default ViewSwitch;
