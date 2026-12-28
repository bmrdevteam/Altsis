/**
 * @file 보드에 담을 활동과 문서 고르기(#2822): 「템플릿으로 저장」과 「내려받기」가 같은 방식으로 쓴다.
 * 활동은 처음에 모두 고르고, 문서는 처음에 고르지 않는다. 웹앱 활동은 본문이 템플릿에 실리지 않아 보이지 않는다.
 * 문서는 공개된 것과 내가 쓴 초안만 고를 수 있다(남의 초안은 서버가 받지 않는다).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "contexts/authContext";
import { TBoardPicks } from "types/template";
import style from "components/template/template.module.scss";
import useBoardContents from "./useBoardContents";

const PARTS = ["activities", "posts"] as const;
type TPart = (typeof PARTS)[number];
type TChoice = { _id: string; title: string };
type TChoices = Record<TPart, TChoice[]>;

const choiceOf = ({ _id, title }: { _id: string; title?: string }) => ({
  _id,
  title: title || "",
});

type Props = {
  boardId: string;
  /** 고른 것이 바뀔 때마다. 고를 것을 읽는 중이면 null */
  onChange: (picks: TBoardPicks | null) => void;
};

const BoardContentPicker = ({ boardId, onChange }: Props) => {
  const { t } = useTranslation("common");
  const { currentUser } = useAuth();
  const contents = useBoardContents(boardId);
  const myId = currentUser?._id;
  const choices = useMemo<TChoices | null>(
    () =>
      contents && {
        activities: contents.forms.map(choiceOf),
        posts: contents.posts
          .filter((post) => !post.isDraft || post.author === myId)
          .map(choiceOf),
      },
    [contents, myId],
  );
  const [picked, setPicked] = useState<Record<TPart, string[]>>({
    activities: [],
    posts: [],
  });
  const report = useRef(onChange);
  report.current = onChange;

  useEffect(() => {
    if (choices)
      setPicked({
        activities: choices.activities.map((one) => one._id),
        posts: [],
      });
  }, [choices]);

  useEffect(() => {
    report.current(choices ? picked : null);
  }, [choices, picked]);

  if (!choices)
    return <div className={style.empty}>{t("template.loading")}</div>;

  const toggle = (part: TPart, id: string) =>
    setPicked((prev) => ({
      ...prev,
      [part]: prev[part].includes(id)
        ? prev[part].filter((one) => one !== id)
        : [...prev[part], id],
    }));
  const toggleAll = (part: TPart) =>
    setPicked((prev) => ({
      ...prev,
      [part]:
        prev[part].length === choices[part].length
          ? []
          : choices[part].map((one) => one._id),
    }));

  return (
    <div className={style.boardPicks}>
      {PARTS.map((part) => {
        const all = choices[part];
        const label = t(`template.board.${part}`);
        return (
          <section key={part} className={style.packGroup} aria-label={label}>
            <label className={style.packGroupHead}>
              <input
                type="checkbox"
                checked={all.length > 0 && picked[part].length === all.length}
                disabled={all.length === 0}
                onChange={() => toggleAll(part)}
              />
              <span className={style.packGroupName}>{label}</span>
              <span className={style.rowMeta}>
                {picked[part].length}/{all.length}
              </span>
            </label>
            <ul className={style.packItems}>
              {all.map((one) => (
                <li key={one._id}>
                  <label className={style.packChoice}>
                    <input
                      type="checkbox"
                      checked={picked[part].includes(one._id)}
                      onChange={() => toggle(part, one._id)}
                    />
                    <span className={style.rowLabel}>{one.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

export default BoardContentPicker;
