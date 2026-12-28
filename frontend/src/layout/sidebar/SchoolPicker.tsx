/**
 * 왼쪽 메뉴 맨 위의 학교. 로고와 이름을 보이고, 누르면 내 학교 목록을 펼쳐 다른 학교로 옮긴다.
 * 메뉴를 접으면 로고만 남고(그래도 눌러서 고른다), 학교가 하나면 누르지 않는 이름표가 된다.
 */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import FloatingPanel from "components/floating/FloatingPanel";
import useMenuPanel from "components/floating/useMenuPanel";
import SchoolMark from "components/schoolMark/SchoolMark";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import { TUser } from "types/users";
import style from "./schoolPicker.module.scss";

type TMySchool = TUser["schools"][number];

const SchoolPicker = ({ folded }: { folded: boolean }) => {
  const { currentUser, currentSchool, changeSchool } = useAuth();
  const navigate = useAppNavigate();
  const menu = useMenuPanel();
  const schools: TMySchool[] = currentUser?.schools ?? [];

  if (!currentSchool) return null;

  const pick = ({ school, schoolId }: TMySchool) => {
    menu.close();
    if (schoolId === currentSchool.schoolId) return;
    changeSchool(school);
    navigate(`/${currentUser.academyId}/${schoolId}/`, { replace: true });
  };

  const now = (
    <>
      <SchoolMark school={currentSchool} size="small" />
      <span className={style.name}>{currentSchool.schoolName}</span>
    </>
  );
  const className = `${style.picker} ${folded ? style.folded : ""}`;

  if (schools.length < 2) {
    return (
      <div className={className} title={folded ? currentSchool.schoolName : undefined}>
        {now}
      </div>
    );
  }

  return (
    <>
      <button
        ref={menu.anchor}
        type="button"
        className={className}
        title={currentSchool.schoolName}
        aria-label={i18n.t("common:shell.changeSchool", { name: currentSchool.schoolName })}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        onClick={menu.toggle}
      >
        {now}
        <Svg type={menu.open ? "chevronUp" : "chevronDown"} width="18px" height="18px" />
      </button>
      {menu.open && (
        <FloatingPanel
          anchorRef={menu.anchor}
          panelRef={menu.panel}
          className={`${style.list} ${folded ? style.beside : style.under}`}
          role="menu"
          minWidth={224}
          maxHeight={400}
        >
          {schools.map((school) => (
            <button
              key={school.school}
              type="button"
              role="menuitem"
              className={style.item}
              aria-current={school.schoolId === currentSchool.schoolId || undefined}
              onClick={() => pick(school)}
              onKeyDown={menu.onKeyDown}
            >
              <SchoolMark school={school} size="small" />
              <span className={style.name}>{school.schoolName}</span>
              {school.schoolId === currentSchool.schoolId && <Svg type="check" width="18px" height="18px" />}
            </button>
          ))}
        </FloatingPanel>
      )}
    </>
  );
};

export default SchoolPicker;
