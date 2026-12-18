import Button from "components/button/Button";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

/**
 * 게시글·양식 안내문 보기 방식 스위치 (owner).
 * 기본은 편집기와 같은 보기. 문제가 생기면 켜서 예전 보기로 바로 되돌린다.
 * API 묶음 파일(useAPIv2)이 크기 상한에 걸려 있어 여기서 바로 부른다.
 */
const DocumentViewerSetting = ({ academyData, setAcademyData }: Props) => {
  const database = useDatabase();
  const legacy = academyData?.legacyDocumentViewer === true;

  const onToggle = async () => {
    const next = legacy ? "편집기와 같은 보기" : "예전 보기";
    if (!window.confirm(`게시글과 양식 안내문을 ${next}로 그릴까요?`)) return;
    try {
      const { academy } = await database.U({
        location: `academies/${academyData.academyId}/legacy-document-viewer`,
        data: { legacyDocumentViewer: !legacy },
      });
      alert(SUCCESS_MESSAGE);
      setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div>
      <h3 style={{ marginBottom: "12px" }}>게시글 보기 방식</h3>
      <p style={{ color: "var(--accent-3)", marginBottom: "24px" }}>
        게시글 본문과 양식 안내문은 편집기와 같은 모양으로 보입니다. 표시가
        이상하면 예전 보기로 되돌릴 수 있습니다. 사용자는 학교를 다시 열면
        바뀐 보기를 봅니다.
      </p>
      <div
        style={{
          padding: "16px",
          border: "1px solid var(--border-color)",
          borderRadius: "8px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <div style={{ fontWeight: 500 }}>현재 보기</div>
          <div style={{ marginTop: "4px", color: "var(--accent-3)" }}>
            {legacy ? "예전 보기" : "편집기와 같은 보기"}
          </div>
        </div>
        <Button
          type="ghost"
          style={{ borderRadius: "4px", height: "32px" }}
          onClick={onToggle}
        >
          {legacy ? "새 보기로 바꾸기" : "예전 보기로 되돌리기"}
        </Button>
      </div>
    </div>
  );
};

export default DocumentViewerSetting;
