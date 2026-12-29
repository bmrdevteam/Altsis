/** 드라이브 파일의 외부 공유. 목록의 메뉴, 고른 파일, 정보 칸, 미리보기, 연 화면이 같은 규칙과 창을 쓴다. */
import { useState } from "react";
import { useAuthMaybe } from "contexts/authContext";
import ShareDialog from "components/share/ShareDialog";
import useCanShare from "components/share/useCanShare";
import { TDriveItem } from "types/drive";

const useFileShare = () => {
  const [sharing, setSharing] = useState<TDriveItem | null>(null);
  const isOn = useCanShare();
  const school = useAuthMaybe()?.currentSchool?._id;
  return {
    canShare: (item: TDriveItem) => isOn && item.kind === "file" && item.can.change,
    share: (item: TDriveItem) => setSharing(item),
    shareLayer: sharing && <ShareDialog kind="file" id={sharing.id} school={school} onClose={() => setSharing(null)} />,
  };
};

export default useFileShare;
