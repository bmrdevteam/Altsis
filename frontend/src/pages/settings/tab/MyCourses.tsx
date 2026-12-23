import i18n from "i18n";
import { useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { TSyllabus } from "types/syllabuses";
import style from "style/pages/settings/settings.module.scss";

/** 설정 › 사용자 정보: 이번 학기에 내가 맡은 수업 (없으면 칸 자체를 숨김) */
const MyCourses = () => {
  const { currentUser, currentSeason } = useAuth();
  const { SyllabusAPI } = useAPIv2();
  const navigate = useAppNavigate();
  const [courses, setCourses] = useState<TSyllabus[]>([]);

  useEffect(() => {
    if (!currentSeason?._id || !currentUser?._id) return;
    let cancelled = false;
    SyllabusAPI.RSyllabuses({
      query: { season: currentSeason._id, teacher: currentUser._id },
    })
      .then(({ syllabuses }) => {
        if (!cancelled) setCourses(syllabuses ?? []);
      })
      .catch(() => {
        if (!cancelled) setCourses([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSeason?._id, currentUser?._id]);

  if (!currentSeason || courses.length === 0) return null;

  return (
    <section className={style.my_courses} aria-label={i18n.t("settings:myCourses.aria")}>
      <div className={style.my_courses_head}>
        <span className={style.my_courses_title}>
          {i18n.t("settings:myCourses.title", { year: currentSeason.year, term: currentSeason.term })}
        </span>
        <span className={style.my_courses_count}>{courses.length}</span>
      </div>
      <ul className={style.my_courses_list}>
        {courses.map((course) => (
          <li key={course._id}>
            <button
              type="button"
              className={style.my_courses_item}
              onClick={() => navigate(`/courses/mentoring/${course._id}`)}
            >
              {course.subject?.[0] && (
                <span className={style.my_courses_subject}>
                  {course.subject[0]}
                </span>
              )}
              <span className={style.my_courses_name}>{course.classTitle}</span>
              <span className={style.my_courses_meta}>
                {[course.time?.map((t) => t.label).join(", "), course.classroom]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className={style.my_courses_go} aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default MyCourses;
