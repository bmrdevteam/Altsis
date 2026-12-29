/** 「샘플」 창. 보드의 문서와 드라이브가 함께 쓴다. 견본을 그리는 코드가 커서 창을 열 때만 읽는다. */
import { lazy, Suspense } from "react";
import { useAuth } from "contexts/authContext";
import type { TSampleStart } from "./SamplePicker";

const SamplePicker = lazy(() => import("./SamplePicker"));

type Props = {
  open: boolean;
  onStart: TSampleStart;
  onClose: () => void;
};

const SampleDialog = ({ open, onStart, onClose }: Props) => {
  const { currentSchool } = useAuth();
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <SamplePicker school={currentSchool?.schoolName} onStart={onStart} onClose={onClose} />
    </Suspense>
  );
};

export default SampleDialog;
