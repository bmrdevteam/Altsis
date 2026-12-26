/** 첨부 창의 받은 파일: 보드와 채팅에서 나에게 온 파일(components/material의 목록과 같은 답). */
import { useEffect, useRef, useState } from "react";
import i18n from "i18n";
import { appendMaterials, locationParts } from "components/material/materialView";
import { TSchoolScope } from "hooks/useDriveAPI";
import useMaterialAPI from "hooks/useMaterialAPI";
import { TMaterial } from "types/material";
import style from "../drive.module.scss";
import AttachRow, { TPicking } from "./AttachRow";
import { pickOfReceived } from "./attachFiles";

type TPage = { items: TMaterial[]; nextBefore: string | null };

const AttachReceived = ({ scope: { school, season }, picking }: { scope: TSchoolScope; picking: TPicking }) => {
  const { RMaterials } = useMaterialAPI();
  const [page, setPage] = useState<TPage | "failed" | null>(null);
  const request = useRef(0);
  const { q } = picking;

  const load = async (before?: string) => {
    const mine = ++request.current;
    try {
      const next = await RMaterials({ query: { scope: "all", school, season, kind: "all", q, before } });
      if (mine !== request.current) return;
      setPage((current) => (before && current && current !== "failed" ? { ...next, items: appendMaterials(current.items, next.items) } : next));
    } catch {
      if (mine === request.current) setPage("failed");
    }
  };
  useEffect(() => {
    setPage(null);
    load();
    return () => {
      request.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load는 그릴 때마다 새로 생긴다
  }, [school, season, q]);

  if (!page) return <p className={style.attachNote}>{i18n.t("boards:drive.loading")}</p>;
  if (page === "failed") return <p className={style.attachNote}>{i18n.t("boards:drive.loadFailed")}</p>;
  if (!page.items.length) {
    return <p className={style.attachNote}>{q ? i18n.t("boards:drive.noResults", { q }) : i18n.t("boards:drive.attach.noReceived")}</p>;
  }
  return (
    <>
      <ul className={style.list}>
        {page.items.map((item) => (
          <AttachRow
            key={item.id}
            pick={pickOfReceived(item)}
            fileType={item.fileType}
            sub={[...locationParts(item, true), item.person].filter(Boolean).join(" › ")}
            picking={picking}
          />
        ))}
      </ul>
      {page.nextBefore && (
        <button type="button" className={style.more} onClick={() => load(page.nextBefore ?? undefined)}>
          {i18n.t("boards:drive.more")}
        </button>
      )}
    </>
  );
};

export default AttachReceived;
