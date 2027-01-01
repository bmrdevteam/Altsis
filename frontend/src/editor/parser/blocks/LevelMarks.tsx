/** 「3」을 ■■■□로. 눈으로 견주라고 더하는 그림이라 화면 읽기에는 옆의 수만 읽힌다. */
import { FRAME_COLOR } from "../../functions/paperLook";
import style from "./levelMarks.module.scss";

const LevelMarks = ({ max, value }: { max: number; value: unknown }) => {
  const level = Number(value);
  // 「NA」처럼 수가 아닌 값과 빈 값에는 네모를 그리지 않는다.
  if (value === "" || value === null || value === undefined || !Number.isInteger(level) || level < 0 || level > max) return null;
  return (
    <span className={style.marks} style={{ color: FRAME_COLOR }} aria-hidden="true">
      {Array.from({ length: max }, (_, at) => (
        <i key={at} data-on={at < level || undefined} />
      ))}
    </span>
  );
};

export default LevelMarks;
