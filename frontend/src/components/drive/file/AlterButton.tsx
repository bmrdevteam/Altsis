/** 파일 화면의 Alter 단추. 화면 가득 연 파일이 상단의 Alter 단추를 가리므로 여기에도 둔다. */
import { useAlterOptional } from "contexts/alterContext";
import useAlterEnabled from "hooks/useAlterEnabled";
import { HeadButton } from "./FileFrame";

const AlterButton = () => {
  const alter = useAlterOptional();
  const enabled = useAlterEnabled();
  if (!alter || !enabled) return null;
  return <HeadButton icon="sparkle" label="Alter" pressed={alter.isOpen} onClick={alter.toggle} />;
};

export default AlterButton;
