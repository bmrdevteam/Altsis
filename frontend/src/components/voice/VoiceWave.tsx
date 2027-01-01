import { RefObject, useEffect, useRef } from "react";
import style from "./voice.module.scss";

const BARS = 24;
const STEP_MS = 90;

/** 들리는 소리의 크기를 오른쪽부터 그린다. 마이크가 듣고 있는지 눈으로 안다. */
const VoiceWave = ({ level, on }: { level: RefObject<number>; on: boolean }) => {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bars = Array.from(box.current?.children ?? []) as HTMLElement[];
    if (!on) return undefined;
    let heights = bars.map(() => 0);
    const timer = setInterval(() => {
      heights = [...heights.slice(1), level.current ?? 0];
      bars.forEach((bar, index) => {
        bar.style.transform = `scaleY(${Math.max(0.12, heights[index])})`;
      });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [on, level]);
  return (
    <span ref={box} className={style.wave} aria-hidden="true" data-on={on || undefined}>
      {Array.from({ length: BARS }, (_, index) => (
        <i key={index} />
      ))}
    </span>
  );
};

export default VoiceWave;
