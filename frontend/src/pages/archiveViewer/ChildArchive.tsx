/**
 * 학부모가 자녀의 기록을 본다(#2363). 보기만 하며, 학교가 학부모 조회를 연 양식만 열린다.
 * 자녀 목록은 학기 조회가 돌려주는 등록 명단이다(학부모에게는 자기 등록과 자녀 등록만 온다).
 */
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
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
  const { currentSchool, currentSeason } = useAuth();
  const label = decodeLabel(pid || "");
  const form = currentSchool?.formArchive?.find((item) => item.label === label);
  const children = (currentSeason?.registrations ?? []).filter((reg) => reg.role === "student");
  const [childId, setChildId] = useState<string>();

  useEffect(() => {
    if (!children.some((child) => child._id === childId)) {
      setChildId(children[0]?._id);
    }
  }, [children, childId]);

  if (!form || form.authParent !== "view") {
    return (
      <div className={style.section}>
        <div className={style.title}>{label}</div>
        <p role="status">접근 권한이 없습니다.</p>
      </div>
    );
  }

  return (
    <div className={style.section}>
      <div className={style.title}>{label}</div>
      {children.length > 1 && (
        <div className={pickerStyle.views} role="group" aria-label="자녀">
          {children.map((child) => (
            <button
              key={child._id}
              type="button"
              aria-pressed={child._id === childId}
              className={`${pickerStyle.view} ${child._id === childId ? pickerStyle.viewOn : ""}`}
              onClick={() => setChildId(child._id)}
            >
              {child.userName}
            </button>
          ))}
        </div>
      )}
      {children.length === 0 && <p role="status">연결된 자녀가 없습니다.</p>}
      {childId &&
        (form.dataType === "object" ? (
          <ObjectView key={childId} registrationId={childId} editable={false} />
        ) : (
          <ArrayView key={childId} registrationId={childId} editable={false} />
        ))}
    </div>
  );
};

export default ChildArchive;
