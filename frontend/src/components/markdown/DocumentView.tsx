import { useAuth } from "contexts/authContext";
import MarkdownViewer from "./MarkdownViewer";
import MarkdownWysiwygView from "./MarkdownWysiwygView";

type Props = {
  content: string;
  className?: string;
};

/**
 * 게시글 본문과 양식 안내문 칸을 그리는 보기.
 * 기본은 편집기와 같은 읽기 전용 화면(MarkdownWysiwygView)이라, 쓴 그대로 보인다.
 * 소유자가 아카데미 설정에서 예전 보기를 켜면 react-markdown 보기(MarkdownViewer)로 되돌린다.
 * 두 보기 모두 캔버스·HTML 앱 블록을 실행한다 (작성자가 만든 문서 본문만 이 보기를 쓴다).
 */
const DocumentView = ({ content, className }: Props) => {
  // 인증 공급자 밖(공개 화면·시험)에서는 컨텍스트가 비어 있을 수 있다
  const auth = useAuth() as ReturnType<typeof useAuth> | null;
  const legacy = auth?.currentSchool?.academyFeatures?.legacyDocumentViewer === true;

  if (legacy) {
    return <MarkdownViewer content={content} className={className} allowHtmlApp />;
  }
  return <MarkdownWysiwygView content={content} className={className} />;
};

export default DocumentView;
