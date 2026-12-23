import i18n from "i18n";
import Table from "components/tableV2/Table";
import { unflattenObject } from "functions/functions";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useEffect, useRef, useState } from "react";
import style from "style/pages/archive.module.scss";
import { useAuth } from "contexts/authContext";
import { linkRow, sameLinks, savableLinks, type TSchoolLink } from "utils/schoolLinks";

type Props = {
  schoolData: any;
  setSchoolData: any;
};

type TLink = TSchoolLink;
function Links(props: Props) {
  const { SchoolAPI } = useAPIv2();
  const { currentSchool, patchCurrentSchool } = useAuth();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [links, setLinks] = useState<TLink[]>([]);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isLoading) {
      setLinks(props.schoolData.links);
      setIsLoading(false);
    }
    return () => {};
  }, [isLoading]);

  // Alter가 링크를 바꾸면(refresh "school") 학교 정보가 다시 읽힌다. 화면의 표와 다를 때만 표를 다시 채운다.
  // 이 화면이 저장한 뒤 받은 값은 표와 같아 다시 채우지 않는다. 입력 중(저장 대기)이면 건드리지 않는다.
  useEffect(() => {
    if (isLoading || saveTimeoutRef.current) return;
    if (sameLinks(props.schoolData.links || [], links || [])) return; // 다 쓴 줄만 견준다(#2564)
    setIsLoading(true);
  }, [props.schoolData.links]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  // 다 쓴 줄만 저장한다. 비었거나 쓰는 중인 줄은 표에 남겨 두고 저장에서만 뺀다(#2564).
  const saveLinks = (rows: TLink[]) => {
    const linksToSave = savableLinks(rows);
    if (sameLinks(props.schoolData.links || [], linksToSave)) return;
    SchoolAPI.USchoolLinks({
      params: { _id: props.schoolData._id },
      data: { links: linksToSave },
    })
      .then(({ links }) => {
        props.setSchoolData({ ...props.schoolData, links });
        // 왼쪽 메뉴 「링크」가 새로 열지 않아도 바뀌게(#2564)
        if (String(currentSchool?._id) === String(props.schoolData._id)) patchCurrentSchool({ links });
      })
      .catch((err) => {
        ALERT_ERROR(err);
        setIsLoading(true);
      });
  };
  const unsaved = links.length - savableLinks(links).length;

  return (
    <div className={style.section} style={{ marginTop: "24px" }}>
      <div className={style.description} style={{ marginBottom: "24px" }}>
        {i18n.t("admin:schools.links.example")}
        {unsaved > 0 ? i18n.t(unsaved === 1 ? "admin:schools.links.unsavedPartOne" : "admin:schools.links.unsavedPartMany", { n: unsaved }) : ""}
      </div>
      <Table
        type="object-array"
        data={!isLoading ? links : []}
        onChange={(e) => {
          const newLinks = e.map((v) => linkRow(unflattenObject(v)));
          setLinks(newLinks);

          if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
          saveTimeoutRef.current = setTimeout(() => {
            saveTimeoutRef.current = null;
            saveLinks(newLinks);
          }, 500);
        }}
        header={[
          {
            text: i18n.t("admin:schools.order"),
            fontSize: "12px",
            fontWeight: "600",
            type: "rowOrder",
            width: "80px",
            textAlign: "center",
          },
          {
            text: i18n.t("admin:c.title"),
            key: "title",
            type: "input",
            textAlign: "center",
          },
          {
            text: i18n.t("admin:schools.links.url"),
            key: "url",
            type: "input",
            textAlign: "center",
          },
          {
            text: i18n.t("admin:c.edit"),
            type: "rowEdit",
            fontSize: "12px",
            fontWeight: "600",
            textAlign: "center",
            width: "80px",
          },
        ]}
      />
    </div>
  );
}

export default Links;
