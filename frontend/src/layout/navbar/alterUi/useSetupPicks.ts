/**
 * 설정 카드에서 고르는 것 가운데 스킬이 함께 쓰는 것: 형태, 바탕, 꼭 넣을 것, 웹 그림, 양식 스타일.
 * 바탕은 서버가 이 보드와 수업에 있는 것만 준다(backend services/skillBasis.js). 아직 못 받았으면 요청에 싣지 않고, 서버가 전부터 읽던 것을 읽는다.
 */
import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { usePicturesEnabled } from "hooks/usePictureAPI";
import type { TAlterPageContext } from "contexts/alterContext";
import { PREP_KIND_SKILL } from "./setupCard";
import type { PrepKind } from "./draftUi";
import useLookPrep from "./useLookPrep";
import { MUST_HAVE, shapeOf, type TShapeKind } from "./shapes";

export type TBasisSource = { id: string; name: string; on: boolean; count: number };
type TKind = NonNullable<PrepKind>;

const WITH_BASIS: readonly PrepKind[] = ["document", "activity", "deck", "sheet", "site", "syllabus", "evaluation"];
/** 새로 만들 때만 읽는 것. 고칠 때는 지금 있는 것이 바탕이다 */
const ONLY_FRESH: readonly PrepKind[] = ["document", "activity", "deck", "site"];
export const WEB_PICTURES = "웹 그림";

const without = (list: readonly string[], one: string) => list.filter((each) => each !== one);
const toggled = (list: readonly string[], one: string) => (list.includes(one) ? without(list, one) : [...list, one]);

type Args = { prepKind: PrepKind; page: TAlterPageContext | null; season?: string; /** 새로 만드는가 */ fresh: boolean };

const useSetupPicks = ({ prepKind, page, season, fresh }: Args) => {
  const [shapes, setShapes] = useState<Partial<Record<TKind, string>>>({});
  const [must, setMust] = useState<string[]>([]);
  const [found, setFound] = useState<{ key: string; list: TBasisSource[] }>({ key: "", list: [] });
  const [flipped, setFlipped] = useState<string[]>([]); // 처음 값에서 뒤집은 것: 「스킬.자료」
  const [sitePictures, setSitePictures] = useState(true);
  const formLook = useLookPrep();
  const canFind = usePicturesEnabled(prepKind === "site");

  const board = page?.boardId || "";
  const syllabus = page?.syllabusId || "";
  const reads = !!season && WITH_BASIS.includes(prepKind);
  const key = reads ? [prepKind, season, board, syllabus].join("|") : "";
  useEffect(() => {
    if (!key || !prepKind) return undefined;
    let gone = false;
    axios
      .get(`${process.env.REACT_APP_SERVER_URL}/api/ai/alter/skill-basis`, { params: { season, skill: PREP_KIND_SKILL[prepKind], board, syllabus }, withCredentials: true })
      .then(({ data }) => !gone && setFound({ key, list: Array.isArray(data?.basis) ? data.basis : [] }))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [key, prepKind, season, board, syllabus]);

  const flipKey = (id: string) => `${prepKind}.${id}`;
  const usable = fresh || !ONLY_FRESH.includes(prepKind);
  const loaded = !!key && found.key === key;
  const sources = loaded && usable ? found.list.map((one) => ({ ...one, on: one.on !== flipped.includes(flipKey(one.id)) })) : [];
  const picked = prepKind ? shapeOf(prepKind as TShapeKind, shapes[prepKind]) : undefined;
  /** 고칠 때 형태는 쓰이지 않는다. 활동만은 고치면서도 채점 활동으로 바꿀 수 있다 */
  const shape = fresh || prepKind === "activity" ? picked : undefined;

  return {
    fresh,
    shape,
    setShape: (id: string) => prepKind && setShapes((all) => ({ ...all, [prepKind]: id })),
    sources,
    toggleSource: (id: string) => setFlipped((all) => toggled(all, flipKey(id))),
    must,
    toggleMust: (id: string) => setMust((all) => toggled(all, id)),
    sitePictures,
    setSitePictures,
    /** 홈페이지에 웹 그림을 넣을 수 있는 학교인가 */
    canFind,
    formLook,
    /** 설정 기록에 남길 이름 */
    said: {
      shape: shape?.name || "",
      must: MUST_HAVE.filter(({ id }) => must.includes(id)).map(({ name }) => name),
      basis: [...sources.filter(({ on }) => on).map(({ name }) => name), ...(prepKind === "site" && canFind && sitePictures ? [WEB_PICTURES] : [])],
    },
    /** 카드로 시작한 요청에 더 싣는 것 */
    context: {
      ...(loaded ? { basis: sources.filter(({ on }) => on).map(({ id }) => id) } : {}),
      ...(prepKind === "deck" || prepKind === "sheet" || prepKind === "site" || prepKind === "form" ? { shape: shape?.id || "" } : {}),
      ...(prepKind === "activity" ? { mustHave: must } : {}),
      ...(prepKind === "site" ? { sitePictures } : {}),
      ...(prepKind === "form" ? { formLook: formLook.sent } : {}),
    },
    reset: useCallback(() => {
      setShapes({});
      setMust([]);
      setFlipped([]);
    }, []),
  };
};

export type TSetupPicks = ReturnType<typeof useSetupPicks>;
export default useSetupPicks;
