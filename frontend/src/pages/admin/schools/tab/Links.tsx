import Table from "components/tableV2/Table";
import { unflattenObject } from "functions/functions";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useEffect, useRef, useState } from "react";
import style from "style/pages/archive.module.scss";

type Props = {
  schoolData: any;
  setSchoolData: any;
};

type TLink = {
  title: string;
  url: string;
};
function Links(props: Props) {
  const { SchoolAPI } = useAPIv2();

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
    if (JSON.stringify(props.schoolData.links || []) === JSON.stringify(links || [])) return;
    setIsLoading(true);
  }, [props.schoolData.links]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  const saveLinks = (linksToSave: TLink[]) => {
    const isValid = linksToSave.every(
      (link) => link.title !== "" && link.url !== ""
    );
    if (!isValid) return;

    SchoolAPI.USchoolLinks({
      params: { _id: props.schoolData._id },
      data: { links: linksToSave },
    })
      .then(({ links }) => {
        props.setSchoolData({ ...props.schoolData, links });
      })
      .catch((err) => {
        ALERT_ERROR(err);
        setIsLoading(true);
      });
  };

  return (
    <div className={style.section} style={{ marginTop: "24px" }}>
      <div className={style.description} style={{ marginBottom: "24px" }}>
        주소 예시: https://www.naver.com
      </div>
      <Table
        type="object-array"
        data={!isLoading ? links : []}
        onChange={(e) => {
          const newLinks = e.map((v) => unflattenObject(v) as TLink);
          setLinks(newLinks);

          if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
          saveTimeoutRef.current = setTimeout(() => {
            saveTimeoutRef.current = null;
            saveLinks(newLinks);
          }, 500);
        }}
        header={[
          {
            text: "순서",
            fontSize: "12px",
            fontWeight: "600",
            type: "rowOrder",
            width: "80px",
            textAlign: "center",
          },
          {
            text: "제목",
            key: "title",
            type: "input",
            textAlign: "center",
          },
          {
            text: "주소",
            key: "url",
            type: "input",
            textAlign: "center",
          },
          {
            text: "수정",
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
