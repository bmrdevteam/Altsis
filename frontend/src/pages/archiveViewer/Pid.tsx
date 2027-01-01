import i18n from "i18n";
import { useAuth } from "contexts/authContext";
import { skipForAlter } from "utils/archiveKeptFromAi";
import { isParentAccount } from "utils/duty";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "style/pages/archive.module.scss";
import { useEffect, useRef, useState } from "react";

import ArrayView from "./tab/ArrayView";
import ObjectView from "./tab/ObjectView";
import Loading from "components/loading/Loading";

type Props = {};

const ArchiveField = (props: Props) => {
  const { pid } = useParams(); // archive label ex) 인적 사항
  const { currentSchool, currentRegistration, currentUser } = useAuth();
  const navigate = useAppNavigate();
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (currentRegistration && pid) {
      setIsLoading(true);
    }
  }, [currentRegistration, pid]);

  useEffect(() => {
    if (isLoading) {
      // 본인 기록(/myArchive)은 authStudent 권한만 보면 된다.
      // 교사·매니저도 본인 기록을 채울 수 있으므로 role===student 제한을 두지 않는다.
      // 학부모 전용 계정에는 본인 기록이 없다(자녀의 기록은 /childArchive).
      const auth = formArchive().authStudent;
      if (
        !currentRegistration ||
        isParentAccount(currentUser) ||
        !auth ||
        auth === "undefined"
      ) {
        alert(i18n.t("pages:archive.access.denied"));
        navigate("/", { replace: true });
        return;
      }
      if (auth === "view" || auth === "viewAndEdit") {
        setIsLoading(false);
      }
    }
  }, [isLoading]);

  function formArchive() {
    let label = pid || "";
    try {
      label = decodeURIComponent(label);
    } catch {
      /* keep raw */
    }
    return (
      currentSchool.formArchive?.filter((val: any) => {
        return val.label === label;
      })[0] ?? { authStudent: "undefined", fields: [], keepFromAi: false }
    );
  }

  const archive = formArchive();
  let title = pid || "";
  try {
    title = decodeURIComponent(title);
  } catch {
    /* keep raw */
  }

  return !isLoading ? (
    <>
      <div className={style.section} {...skipForAlter(archive.keepFromAi === true)}>
        <div className={style.title_row}>
          <div className={style.title}>{title}</div>
          <div className={style.title_slot} ref={setToolbarSlot} />
        </div>

        {archive.dataType === "object" ? (
          <ObjectView key={pid} editable={archive.authStudent === "viewAndEdit"} toolbarSlot={toolbarSlot} />
        ) : (
          <ArrayView key={pid} editable={archive.authStudent === "viewAndEdit"} toolbarSlot={toolbarSlot} />
        )}
      </div>
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default ArchiveField;
