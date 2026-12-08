/**
 * 수업 전체 목록 — 새 디자인 스타일(베타)에서만 쓰는 요약 카드와 표 위 칩 줄
 */

import { useEffect, useRef, useState } from "react";
import { TEnrollColumnOption } from "./EnrollFilterBar";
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

type ChipsProps = {
  total: number;
  subjects: { subject: string; count: number }[];
  selectedSubject: string | null;
  onSelectSubject: (subject: string | null) => void;
  columns: TEnrollColumnOption[];
  visibleKeys: Set<string>;
  onToggleColumn: (key: string) => void;
  onShowAllColumns: () => void;
};

export const CourseSubjectChips = ({
  total,
  subjects,
  selectedSubject,
  onSelectSubject,
  columns,
  visibleKeys,
  onToggleColumn,
  onShowAllColumns,
}: ChipsProps) => {
  const [menuOpen, setMenuOpen] = useState(false);
  // 표 카드가 넘치는 부분을 잘라내므로 메뉴는 화면 기준(fixed)으로 띄운다
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleMenu = (button: HTMLButtonElement) => {
    const rect = button.getBoundingClientRect();
    setMenuPos({
      top: rect.bottom + 6,
      right: window.innerWidth - rect.right,
    });
    setMenuOpen((open) => !open);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  return (
    <div className={style.chips} role="group" aria-label="교과로 거르기">
      <button
        type="button"
        className={`${style.chip} ${
          selectedSubject === null ? style.chipActive : ""
        }`}
        aria-pressed={selectedSubject === null}
        onClick={() => onSelectSubject(null)}
      >
        전체 <span className={style.chipCount}>{total}</span>
      </button>
      {subjects.map(({ subject, count }) => (
        <button
          key={subject}
          type="button"
          className={`${style.chip} ${
            selectedSubject === subject ? style.chipActive : ""
          }`}
          aria-pressed={selectedSubject === subject}
          onClick={() =>
            onSelectSubject(selectedSubject === subject ? null : subject)
          }
        >
          <span className={style.chipDot} aria-hidden />
          {subject} <span className={style.chipCount}>{count}</span>
        </button>
      ))}
      <div className={style.columnMenu} ref={menuRef}>
        <button
          type="button"
          className={style.chip}
          aria-expanded={menuOpen}
          onClick={(e) => toggleMenu(e.currentTarget)}
        >
          열 선택
        </button>
        {menuOpen && (
          <div className={style.menu} role="menu" style={menuPos}>
            {columns.map((col) => (
              <label key={col.key} className={style.menuItem}>
                <input
                  type="checkbox"
                  checked={visibleKeys.has(col.key)}
                  onChange={() => onToggleColumn(col.key)}
                />
                {col.text}
              </label>
            ))}
            <button
              type="button"
              className={style.menuReset}
              onClick={onShowAllColumns}
            >
              모두 보기
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
