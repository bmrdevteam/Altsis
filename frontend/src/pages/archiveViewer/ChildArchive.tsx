import i18n from "i18n";
/**
 * 학부모가 자녀의 기록을 본다(#2363). 보기만 하며, 학교가 학부모 조회를 연 양식만 열린다.
 * 학기 명단은 학부모가 아닌 사람에게는 그 학기 학생 모두가 오므로, 나와 학부모로 이어진 학생만 자녀로 센다.
 */
import { useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { skipForAlter } from "utils/archiveKeptFromAi";
import Loading from "components/loading/Loading";
import { seasonStatus } from "utils/seasonStatus";
import style from "style/pages/archive.module.scss";
import pickerStyle from "pages/admin/schools/tab/seasons/tab/registrations/parentPicker.module.scss";
import ArrayView from "./tab/ArrayView";
import ObjectView from "./tab/ObjectView";

const decodeLabel = (raw: string) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const ChildArchive = () => {
  const { pid } = useParams();
  const { currentUser, currentRegistration, currentSchool, currentSeason } = useAuth();
  const label = decodeLabel(pid || "");
  const form = currentSchool?.formArchive?.find((item) => item.label === label);
  const children = (currentSeason?.registrations ?? []).filter(
    (reg) => reg.role === "student" && reg.parents?.some((parent) => parent.user === currentUser?._id)
  );
  const [pickedId, setPickedId] = useState<string>();
  const childId = (children.find((child) => child._id === pickedId) ?? children[0])?._id;

  if (seasonStatus(currentRegistration, currentSeason) === "loading") {
    return <Loading height={"calc(100vh - 55px)"} />;
  }

  const isParent = currentRegistration?.role === "parent" || children.length > 0;
  if (!isParent || form?.authParent !== "view") {
    return (
      <div className={style.section}>
        <div className={style.title}>{label}</div>
        <p role="status">{i18n.t("pages:archive.access.denied")}</p>
      </div>
    );
  }

  return (
    <div className={style.section} {...skipForAlter(form.keepFromAi === true)}>
      <div className={style.title}>{label}</div>
      {children.length > 1 && (
        <div className={pickerStyle.views} role="group" aria-label={i18n.t("pages:archiveViewer.children")}>
          {children.map((child) => (
            <button
              key={child._id}
              type="button"
              aria-pressed={child._id === childId}
              className={`${pickerStyle.view} ${child._id === childId ? pickerStyle.viewOn : ""}`}
              onClick={() => setPickedId(child._id)}
            >
              {child.userName}
            </button>
          ))}
        </div>
      )}
      {children.length === 0 && <p role="status">{i18n.t("pages:archiveViewer.noChildren")}</p>}
      {childId &&
        (form.dataType === "object" ? (
          <ObjectView key={`${childId}:${label}`} registrationId={childId} editable={false} />
        ) : (
          <ArrayView key={`${childId}:${label}`} registrationId={childId} editable={false} />
        ))}
    </div>
  );
};

export default ChildArchive;
