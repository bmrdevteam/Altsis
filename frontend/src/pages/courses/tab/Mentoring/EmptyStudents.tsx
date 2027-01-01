import i18n from "i18n";
import courseStyle from "style/pages/courses/course.module.scss";

/** 평가표·명단에 보일 학생이 없을 때의 안내. 수강생이 없는 것과 찾은 학생이 없는 것을 가른다. */
const EmptyStudents = ({ searching }: { searching?: boolean }) => (
  <div className={courseStyle.empty_students}>{i18n.t(searching ? "courses:mentoring.noMatch" : "courses:att.noStudents")}</div>
);

export default EmptyStudents;
