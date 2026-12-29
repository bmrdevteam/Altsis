/**
 * @file Loading Component
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 */
import i18n from "i18n";
import React from "react";
import style from "./loading.module.scss";

/** 헤더 Alter 아이콘과 같은 모양의 별 세 개. 차례로 반짝인다 */
const LoadingStars = ({ size }: { size: string }) => (
  <svg
    className={style.stars}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden
  >
    <path
      className={`${style.star} ${style.starMain}`}
      d="M11.5 9.5 9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5z"
    />
    <path
      className={`${style.star} ${style.starTop}`}
      d="M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9z"
    />
    <path
      className={`${style.star} ${style.starBottom}`}
      d="M19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z"
    />
  </svg>
);

/**
 * Loading Component
 *
 * displays a loading screen while preparing components
 *
 * @returns Loading Component
 */
const Loading = (props: {
  coverScreen?: boolean;
  height?: React.CSSProperties["height"];
  text?: string;
  iconHeight?: string;
}) => {
  const text = props.text ?? i18n.t("common:ui.loading");
  return (
    <div
      style={{ height: props.height }}
      className={`${style.loading} ${props.coverScreen ? style.cover_screen : ""}`}
      role="status"
      aria-live="polite"
    >
      <LoadingStars size={props.iconHeight ?? "48px"} />
      <div className={style.text}>{text}</div>
    </div>
  );
};

export default Loading;
