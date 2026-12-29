import { useEffect, useRef } from "react";
import { startPlayer } from "./player";
import { useFilm } from "./useFilm";
import style from "./screenDemo.module.scss";

/** 장면 하나를 되풀이해 보이는 칸 */
const ScreenDemo = ({ scene, label }: { scene: string; /** 화면 낭독기가 읽는 이름 */ label: string }) => {
  const film = useFilm();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!film || !canvas.current) return undefined;
    return startPlayer(canvas.current, film, scene).leave;
  }, [film, scene]);
  return <canvas ref={canvas} className={style.canvas} role="img" aria-label={label} />;
};

export default ScreenDemo;
