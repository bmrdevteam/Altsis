import { useEffect, useState, type RefObject } from "react";
import {
  CANVAS_AUTO_MAX_HEIGHT,
  CANVAS_MIN_HEIGHT,
  parseCanvasFrameSignal,
} from "./canvasModel";

/**
 * 높이를 키울 때마다 내용도 따라 커지는(100vh 등) 캔버스는 끝없이 늘어난다.
 * 짧은 간격으로 이만큼 연달아 커지면 그 자리에서 더 키우지 않는다.
 */
export const AUTO_HEIGHT_GROWTH_LIMIT = 8;
/** 이 시간 안에 이어서 커진 것만 "연달아"로 센다(ms) */
export const AUTO_HEIGHT_GROWTH_WINDOW = 3000;

export type AutoHeightState = {
  height: number | null;
  /** 연달아 커진 횟수 */
  streak: number;
  lastAt: number;
  /** 늘어나는 고리로 보고 더 키우지 않는 중 */
  frozen: boolean;
};

export const initialAutoHeightState: AutoHeightState = {
  height: null,
  streak: 0,
  lastAt: 0,
  frozen: false,
};

/** 미리보기가 알려 준 내용 높이를 받아 그릴 높이를 정한다(최소·최대, 늘어나는 고리 막기). */
export function nextAutoHeight(
  state: AutoHeightState,
  reported: number,
  now: number
): AutoHeightState {
  const target = Math.min(CANVAS_AUTO_MAX_HEIGHT, Math.max(CANVAS_MIN_HEIGHT, Math.ceil(reported)));
  if (state.height == null) {
    return { height: target, streak: 0, lastAt: now, frozen: false };
  }
  if (target === state.height) return state;
  if (target < state.height) {
    // 줄어드는 것은 언제나 따른다(고리가 아니다).
    return { height: target, streak: 0, lastAt: now, frozen: false };
  }
  if (state.frozen) return state;
  const streak = now - state.lastAt <= AUTO_HEIGHT_GROWTH_WINDOW ? state.streak + 1 : 1;
  if (streak >= AUTO_HEIGHT_GROWTH_LIMIT) {
    return { ...state, streak, lastAt: now, frozen: true };
  }
  return { height: target, streak, lastAt: now, frozen: false };
}

/**
 * "내용에 맞춤" 캔버스의 iframe이 보내는 높이(kind "size")를 받아 그릴 높이를 돌려준다.
 * 재기 전이나 꺼져 있으면 null. resetKey가 바뀌면(다시 실행 등) 고리 판정을 처음부터 한다.
 */
export function useCanvasAutoHeight(
  iframeRef: RefObject<HTMLIFrameElement>,
  enabled: boolean,
  resetKey?: unknown
): { height: number | null; frozen: boolean } {
  const [state, setState] = useState<AutoHeightState>(initialAutoHeightState);

  useEffect(() => {
    // 높이는 남겨 두어 다시 실행할 때 깜빡이지 않게 하고, 고리 판정만 새로 한다.
    setState((prev) => ({ ...prev, streak: 0, frozen: false }));
  }, [resetKey]);

  useEffect(() => {
    if (!enabled) {
      setState(initialAutoHeightState);
      return undefined;
    }
    const onMessage = (e: MessageEvent) => {
      const frameWindow = iframeRef.current?.contentWindow;
      if (!frameWindow || e.source !== frameWindow) return;
      const signal = parseCanvasFrameSignal(e.data);
      if (signal?.kind !== "size") return;
      const now = Date.now();
      setState((prev) => nextAutoHeight(prev, signal.h, now));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [enabled, iframeRef]);

  return { height: enabled ? state.height : null, frozen: enabled && state.frozen };
}
