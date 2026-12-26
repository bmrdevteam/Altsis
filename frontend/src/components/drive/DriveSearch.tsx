/** 이름과 내용으로 찾은 결과. 볼 수 있는 자리의 것만 온다. */
import { ReactNode, useEffect, useState } from "react";
import i18n from "i18n";
import { DriveAPI, TSchoolScope } from "hooks/useDriveAPI";
import { TDriveFound } from "types/drive";
import DriveEmpty from "./DriveEmpty";
import style from "./drive.module.scss";

type Props = {
  q: string;
  /** 없으면 볼 수 있는 모든 자리 */
  space?: string;
  scope: TSchoolScope;
  version: number;
  /** 찾은 것을 부모가 골라 쓰게 알린다 */
  onFound: (items: TDriveFound[]) => void;
  children: (items: TDriveFound[]) => ReactNode;
};

/** 찾은 자료가 있는 곳. */
export const foundPlace = ({ spaceName, space, path }: TDriveFound): string =>
  [space === "me" ? i18n.t("boards:drive.mine") : spaceName, ...path.map(({ name }) => name)].join(" › ");

const DriveSearch = ({ q, space, scope: { school, season }, version, onFound, children }: Props) => {
  const [found, setFound] = useState<{ items: TDriveFound[]; more: boolean } | "failed" | null>(null);

  useEffect(() => {
    let live = true;
    DriveAPI.RSearch({ q, ...(space ? { space } : { school, season }) })
      .then((next) => {
        if (!live) return;
        setFound(next);
        onFound(next.items);
      })
      .catch(() => live && setFound("failed"));
    return () => {
      live = false;
    };
  }, [q, space, school, season, version, onFound]);

  if (!found) return <p className={style.note}>{i18n.t("boards:drive.loading")}</p>;
  if (found === "failed") return <DriveEmpty icon="search" title={i18n.t("boards:drive.loadFailed")} />;
  if (!found.items.length) return <DriveEmpty icon="search" title={i18n.t("boards:drive.noResults", { q })} />;
  return (
    <>
      {children(found.items)}
      {found.more && <p className={style.note}>{i18n.t("boards:drive.moreResults")}</p>}
    </>
  );
};

export default DriveSearch;
