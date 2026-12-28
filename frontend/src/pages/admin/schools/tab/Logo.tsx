/** 학교 로고를 올리고 지우는 화면. 로고는 왼쪽 메뉴의 학교 이름 앞과 학교 목록에 보인다. */
import { ChangeEvent, useRef, useState } from "react";
import i18n from "i18n";
import { PanelButton } from "components/panel/Panel";
import SchoolMark from "components/schoolMark/SchoolMark";
import { PageActions } from "components/sideMenu/PageHead";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useSchoolLogoAPI from "hooks/useSchoolLogoAPI";
import { TSchool } from "types/schools";
import { LOGO_TYPES, logoImage } from "utils/logoImage";
import { SetSchool } from "../useSchoolFeatures";
import style from "./logo.module.scss";

type Props = { schoolData: TSchool; setSchoolData: SetSchool };

const Logo = ({ schoolData, setSchoolData }: Props) => {
  const { USchoolLogo, DSchoolLogo } = useSchoolLogoAPI();
  const { currentUser, setCurrentUser, currentSchool, patchCurrentSchool } = useAuth();
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const params = { _id: schoolData._id };

  /** 이 화면, 왼쪽 메뉴의 지금 학교, 학교를 고르는 목록이 함께 바뀐다 */
  const show = (logo?: string) => {
    setSchoolData({ ...schoolData, logo });
    if (String(currentSchool?._id) === String(schoolData._id)) patchCurrentSchool({ logo });
    setCurrentUser({
      ...currentUser,
      schools: currentUser.schools.map((mine) =>
        String(mine.school) === String(schoolData._id) ? { ...mine, logo } : mine
      ),
    });
  };

  const save = async (task: () => Promise<string | undefined>) => {
    setBusy(true);
    try {
      show(await task());
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // 같은 파일을 다시 골라도 알 수 있게
    if (!file) return;
    let data: Blob;
    try {
      data = await logoImage(file);
    } catch {
      alert(i18n.t("admin:schools.logo.unreadable"));
      return;
    }
    await save(() => USchoolLogo({ params, data }));
  };

  const onRemove = () =>
    save(async () => {
      await DSchoolLogo({ params });
      return undefined;
    });

  return (
    <>
      <PageActions>
        {schoolData.logo && (
          <PanelButton disabled={busy} onClick={onRemove}>
            {i18n.t("admin:schools.logo.remove")}
          </PanelButton>
        )}
        <PanelButton kind="primary" disabled={busy} onClick={() => fileInput.current?.click()}>
          {i18n.t("admin:schools.logo.upload")}
        </PanelButton>
        <input
          ref={fileInput}
          type="file"
          hidden
          accept={LOGO_TYPES.join(",")}
          aria-label={i18n.t("admin:schools.logo.upload")}
          onChange={onPick}
        />
      </PageActions>
      <div className={style.now}>
        <SchoolMark school={schoolData} size="large" />
        <span>PNG, JPG, WebP</span>
      </div>
      <div className={style.previews} aria-hidden="true">
        {[style.light, style.dark].map((tone) => (
          <span key={tone} className={`${style.preview} ${tone}`}>
            <SchoolMark school={schoolData} size="small" />
            {schoolData.schoolName}
          </span>
        ))}
      </div>
    </>
  );
};

export default Logo;
