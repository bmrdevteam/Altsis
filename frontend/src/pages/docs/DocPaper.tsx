/** 문서함의 종이 한 장: 실시간 보기, 발급본, 결재할 문서가 함께 쓴다. */
import { ComponentProps } from "react";
import { useAuth } from "contexts/authContext";
import EditorParser from "editor/EditorParser";
import { keptFromAiLabels, showsKeptRecords, skipForAlter } from "utils/archiveKeptFromAi";

type Props = Omit<ComponentProps<typeof EditorParser>, "type"> & {
  className?: string;
  /** 종이 위에 얹는 표시(취소된 발급본 등) */
  mark?: JSX.Element | false;
};

const DocPaper = ({ className, mark, ...editor }: Props) => {
  const { currentSchool } = useAuth();
  // 학교가 「AI에 보내기」를 끈 기록이 든 문서면 Alter가 화면 글자로도 읽지 않는다.
  const kept = showsKeptRecords(editor.data, keptFromAiLabels(currentSchool?.formArchive));
  return (
    <div className={className} {...skipForAlter(kept)}>
      {mark}
      <EditorParser {...editor} type="archive" />
    </div>
  );
};

export default DocPaper;
