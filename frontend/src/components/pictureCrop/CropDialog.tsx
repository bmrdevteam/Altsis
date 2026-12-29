import { KeyboardEvent, PointerEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { dragCrop, TCropRect, TGrip, WHOLE } from "./cropRect";
import style from "./crop.module.scss";

const GRIPS: TGrip[] = ["tl", "t", "tr", "r", "br", "b", "bl", "l"];
const STEP = 0.01;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const percent = (value: number) => `${value * 100}%`;

type Props = {
  /** 자르지 않은 그림의 주소 */
  src: string;
  rect: TCropRect;
  onPick: (rect: TCropRect) => void;
  onClose: () => void;
};

/** 그림에서 남길 부분을 끌어서 정하는 창 */
const CropDialog = ({ src, rect: first, onPick, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const [rect, setRect] = useState(first);
  const picture = useRef<HTMLDivElement>(null);
  const drag = useRef<{ from: TCropRect; grip: TGrip; x: number; y: number } | null>(null);

  const grab = (grip: TGrip) => (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { from: rect, grip, x: event.clientX, y: event.clientY };
  };
  const move = (event: PointerEvent) => {
    const box = picture.current?.getBoundingClientRect();
    if (!drag.current || !box?.width || !box.height) return;
    const { from, grip, x, y } = drag.current;
    setRect(dragCrop(from, grip, (event.clientX - x) / box.width, (event.clientY - y) / box.height));
  };
  const nudge = (grip: TGrip) => (event: KeyboardEvent) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    setRect(dragCrop(rect, grip, ...step));
  };
  const drop = () => {
    drag.current = null;
  };

  const place = { left: percent(rect.l), top: percent(rect.t), right: percent(rect.r), bottom: percent(rect.b) };

  return (
    <Popup
      title={t("crop.name")}
      setState={onClose}
      closeBtn
      style={{ maxWidth: "640px", width: "100%" }}
      footer={
        <div className={style.actions}>
          <button type="button" onClick={() => setRect(WHOLE)}>
            {t("crop.whole")}
          </button>
          <button
            type="button"
            data-main
            onClick={() => {
              onPick(rect);
              onClose();
            }}
          >
            {t("crop.name")}
          </button>
        </div>
      }
    >
      <div className={style.board}>
        <div ref={picture} className={style.picture} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
          <div className={style.clip}>
            <img src={src} alt="" draggable={false} />
            <div className={style.shade} style={place} />
          </div>
          <div
            className={style.frame}
            style={place}
            onPointerDown={grab("")}
          >
            {GRIPS.map((grip) => (
              <button key={grip} type="button" data-grip={grip} aria-label={t(`crop.grips.${grip as "l"}`)} onPointerDown={grab(grip)} onKeyDown={nudge(grip)} />
            ))}
          </div>
        </div>
      </div>
    </Popup>
  );
};

export default CropDialog;
