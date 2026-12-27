import { useParams } from "react-router-dom";
import PostCreate from "./PostCreate";

/** 새 문서를 쓰는 화면. 다른 보드로 옮기면 새로 열어 앞 보드에 쓰던 것이 남지 않는다. */
const NewPost = () => <PostCreate key={useParams().boardId} />;

export default NewPost;
