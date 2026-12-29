import { useEffect, useRef } from "react";
import { fitCanvas, joinStage } from "./stage";
import { lookAt } from "./film";
import { useFilm } from "./useFilm";
import style from "./screenDemo.module.scss";

/** 화면 한 장을 멈춘 그림으로 */
const ScreenStill = ({ screen: id, label }: { screen: string; label: string }) => {
  const film = useFilm();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const box = canvas.current;
    const screen = film?.screens[id];
    if (!film || !box || !screen) return undefined;
    let drawn = "";
    return joinStage(box, (ctx) => ({
      draw: () => {
        const size = fitCanvas(box) && `${box.width}x${box.height}/${film.edition}`;
        if (!size || size === drawn) return;
        drawn = size;
        lookAt(ctx, box.width, box.height, screen, [screen.w / 2, screen.h / 2, 1]);
        ctx.drawImage(film.picture(id, film.scaleFor(box.width, box.height, screen)), 0, 0, screen.w, screen.h);
      },
    }));
  }, [film, id]);
  return <canvas ref={canvas} className={style.canvas} role="img" aria-label={label} />;
};

export default ScreenStill;
