/**
 * 수업 전체 목록 — 새 디자인 스타일(베타)에서만 쓰는 요약 카드
 */

import { CourseListStats } from "./courseListStats";
import style from "./courseListModern.module.scss";

export const CourseStatCards = ({
  stats,
  seasonEnd,
}: {
  stats: CourseListStats;
  seasonEnd?: string;
}) => {
  const days = stats.daysToSeasonEnd;
  return (
    <div className={style.stats}>
      <div className={style.stat}>
        <div className={style.statLabel}>개설된 수업</div>
        <div className={style.statValue}>{stats.courseCount}개</div>
        <div className={style.statSub}>이번 학기</div>
      </div>
      <div className={style.stat}>
        <div className={style.statLabel}>수강 신청</div>
        <div className={style.statValue}>{stats.enrolled}명</div>
        <div className={style.statSub}>정원 {stats.capacity}명 중</div>
      </div>
      <div className={style.stat}>
        <div className={style.statLabel}>정원 마감</div>
        <div
          className={`${style.statValue} ${
            stats.fullCount > 0 ? style.statHot : ""
          }`}
        >
          {stats.fullCount}개
        </div>
        <div className={style.statSub}>
          {stats.firstFullTitle ?? "모든 수업에 자리가 있어요"}
        </div>
      </div>
      {days !== undefined && (
        <div className={style.stat}>
          <div className={style.statLabel}>학기 끝까지</div>
          <div className={`${style.statValue} ${style.statAccent}`}>
            {days > 0 ? `D-${days}` : days === 0 ? "D-Day" : "종료"}
          </div>
          <div className={style.statSub}>{seasonEnd}</div>
        </div>
      )}
    </div>
  );
};
