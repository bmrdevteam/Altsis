import i18n from "i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import Button from "components/button/Button";
import style from "./sketchPad.module.scss";
import {
  SIGNATURE_PEN,
  SKETCH_COLORS,
  SKETCH_ERASER_WIDTH,
  SKETCH_WIDTHS,
  canvasToPngBlob,
  hasInk,
  renderStrokesToCanvas,
  sketchColorLabel,
  sketchWidthLabel,
  type TSketchStroke,
} from "./sketchPadModel";

export type TSketchPadMode = "signature" | "drawing";

/** 획 좌표의 기준 크기. 화면 폭이 달라도 같은 그림이 되게 이 크기로 저장한다. */
const LOGICAL_SIZE: Record<TSketchPadMode, { w: number; h: number }> = {
  signature: { w: 600, h: 200 },
  drawing: { w: 800, h: 500 },
};

/** 저장 PNG 배율 (선명도) */
const EXPORT_SCALE = 2;

type Props = {
  mode: TSketchPadMode;
  /** PNG를 넘긴다. 올리는 동안 버튼을 막는다. */
  onSubmit: (png: Blob) => Promise<void> | void;
  onCancel?: () => void;
  busy?: boolean;
};

const SketchPad = ({ mode, onSubmit, onCancel, busy = false }: Props) => {
  const { w, h } = LOGICAL_SIZE[mode];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const strokesRef = useRef<TSketchStroke[]>([]);
  const activeRef = useRef<TSketchStroke | null>(null);
  const [strokeCount, setStrokeCount] = useState(0);
  const [color, setColor] = useState<string>(SKETCH_COLORS[0].value);
  const [width, setWidth] = useState<number>(SKETCH_WIDTHS[1].value);
  const [erasing, setErasing] = useState(false);

  /** 화면 캔버스 픽셀 크기를 표시 폭에 맞추고 모든 획을 다시 그린다 */
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dpr = window.devicePixelRatio || 1;
    const cssWidth = wrap.clientWidth || w;
    const scale = (cssWidth / w) * dpr;
    const pxW = Math.round(w * scale);
    const pxH = Math.round(h * scale);
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    const all = activeRef.current
      ? [...strokesRef.current, activeRef.current]
      : strokesRef.current;
    renderStrokesToCanvas(canvas, all, scale);
  }, [w, h]);

  useEffect(() => {
    redraw();
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => redraw());
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [redraw]);

  const toLogical = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * w,
      y: ((e.clientY - rect.top) / rect.height) * h,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (busy || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const isSignature = mode === "signature";
    activeRef.current = {
      color: isSignature ? SIGNATURE_PEN.color : color,
      width: isSignature
        ? SIGNATURE_PEN.width
        : erasing
          ? SKETCH_ERASER_WIDTH
          : width,
      erase: !isSignature && erasing,
      points: [toLogical(e)],
    };
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeRef.current;
    if (!active) return;
    e.preventDefault();
    // 빠르게 움직일 때 브라우저가 묶어 보낸 중간 점까지 쓴다
    const events =
      typeof e.nativeEvent.getCoalescedEvents === "function"
        ? e.nativeEvent.getCoalescedEvents()
        : [];
    const rect = e.currentTarget.getBoundingClientRect();
    const source = events.length ? events : [e.nativeEvent];
    source.forEach((ev) => {
      active.points.push({
        x: ((ev.clientX - rect.left) / rect.width) * w,
        y: ((ev.clientY - rect.top) / rect.height) * h,
      });
    });
    redraw();
  };

  const finishStroke = () => {
    const active = activeRef.current;
    if (!active) return;
    activeRef.current = null;
    strokesRef.current = [...strokesRef.current, active];
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const undo = () => {
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const clear = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redraw();
  };

  const submit = async () => {
    if (!hasInk(strokesRef.current)) return;
    const out = document.createElement("canvas");
    out.width = w * EXPORT_SCALE;
    out.height = h * EXPORT_SCALE;
    renderStrokesToCanvas(out, strokesRef.current, EXPORT_SCALE);
    await onSubmit(await canvasToPngBlob(out));
  };

  const empty = strokeCount === 0 || !hasInk(strokesRef.current);
  const isSignature = mode === "signature";

  return (
    <div className={style.pad}>
      {!isSignature && (
        <div className={style.toolbar} role="toolbar" aria-label={i18n.t("forms:sketch.tools")}>
          <div className={style.toolGroup} role="group" aria-label={i18n.t("forms:sketch.colorAria")}>
            {SKETCH_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                className={`${style.swatch} ${
                  !erasing && color === c.value ? style.swatchOn : ""
                }`}
                style={{ background: c.value }}
                aria-label={i18n.t("forms:sketch.pen", { name: sketchColorLabel(c.value) })}
                aria-pressed={!erasing && color === c.value}
                onClick={() => {
                  setColor(c.value);
                  setErasing(false);
                }}
              />
            ))}
          </div>
          <div className={style.toolGroup} role="group" aria-label={i18n.t("forms:sketch.widthAria")}>
            {SKETCH_WIDTHS.map((sw) => (
              <button
                key={sw.value}
                type="button"
                className={`${style.toolBtn} ${
                  !erasing && width === sw.value ? style.toolBtnOn : ""
                }`}
                aria-pressed={!erasing && width === sw.value}
                aria-label={i18n.t("forms:sketch.pen", { name: sketchWidthLabel(sw.value) })}
                title={sketchWidthLabel(sw.value)}
                onClick={() => {
                  setWidth(sw.value);
                  setErasing(false);
                }}
              >
                <span
                  className={style.widthDot}
                  style={{ width: sw.value + 4, height: sw.value + 4 }}
                  aria-hidden
                />
              </button>
            ))}
          </div>
          <div className={style.toolGroup}>
            <button
              type="button"
              className={`${style.toolBtn} ${erasing ? style.toolBtnOn : ""}`}
              aria-pressed={erasing}
              onClick={() => setErasing((v) => !v)}
            >
              {i18n.t("forms:sketch.eraser")}
            </button>
            <button
              type="button"
              className={style.toolBtn}
              onClick={undo}
              disabled={strokeCount === 0}
            >
              {i18n.t("forms:sketch.undo")}
            </button>
          </div>
        </div>
      )}

      <div
        ref={wrapRef}
        className={`${style.paper} ${isSignature ? style.paperSignature : ""}`}
        style={{ aspectRatio: `${w} / ${h}` }}
      >
        <canvas
          ref={canvasRef}
          className={style.canvas}
          role="img"
          aria-label={isSignature ? i18n.t("forms:sketch.signArea") : i18n.t("forms:sketch.drawArea")}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onLostPointerCapture={finishStroke}
        />
        {empty && (
          <span className={style.placeholder} aria-hidden>
            {isSignature ? i18n.t("forms:sketch.signHere") : i18n.t("forms:sketch.drawHere")}
          </span>
        )}
        {isSignature && <span className={style.signLine} aria-hidden />}
      </div>

      <div className={style.footer}>
        <button
          type="button"
          className={style.linkBtn}
          onClick={clear}
          disabled={empty || busy}
        >
          {i18n.t("forms:sketch.clear")}
        </button>
        <div className={style.footerActions}>
          {onCancel && (
            <Button type="ghost" onClick={onCancel} disabled={busy}>
              {i18n.t("forms:sketch.cancel")}
            </Button>
          )}
          <Button onClick={submit} disabled={empty || busy}>
            {busy ? i18n.t("forms:sketch.saving") : isSignature ? i18n.t("forms:sketch.signDone") : i18n.t("forms:sketch.saveDrawing")}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SketchPad;
