/** 학교의 표: 로고가 있으면 로고, 없거나 열리지 않으면 이름 앞 두 글자(AcademyMark). */
import { useState } from "react";
import AcademyMark from "pages/owner/academies/AcademyMark";
import style from "./schoolMark.module.scss";

type Props = {
  school: { schoolId?: string; schoolName?: string; logo?: string };
  size?: "small" | "medium" | "large";
};

const SchoolMark = ({ school, size = "medium" }: Props) => {
  const { schoolId, schoolName, logo } = school;
  /** 열리지 않은 주소. 로고가 바뀌면 새 주소는 다시 열어 본다 */
  const [broken, setBroken] = useState<string>();

  return (
    <span className={`${style.mark} ${style[size]}`} aria-hidden="true">
      {logo && logo !== broken ? (
        <img src={logo} alt="" onError={() => setBroken(logo)} />
      ) : (
        <AcademyMark academy={{ academyId: schoolId, academyName: schoolName }} />
      )}
    </span>
  );
};

export default SchoolMark;
