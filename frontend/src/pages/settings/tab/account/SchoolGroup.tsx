import i18n from "i18n";
import { forwardRef } from "react";
import { useAuth } from "contexts/authContext";
import { TUser } from "types/users";
import { AccountGroup } from "./AccountGroup";
import accountStyle from "./account.module.scss";

/** 등록된 학교(보기만). 등록된 학교가 없으면 묶음을 두지 않는다. */
const SchoolGroup = forwardRef<HTMLElement>((_props, ref) => {
  const { currentUser } = useAuth();
  const schools: TUser["schools"] = currentUser?.schools ?? [];
  if (schools.length === 0) return null;

  return (
    <AccountGroup ref={ref} title={i18n.t("settings:user.schools")}>
      {schools.map((school) => (
        <div key={school.school} className={accountStyle.row}>
          <span className={accountStyle.name}>{school.schoolName}</span>
          <span className={accountStyle.school_id}>{school.schoolId}</span>
        </div>
      ))}
    </AccountGroup>
  );
});
SchoolGroup.displayName = "SchoolGroup";

export default SchoolGroup;
