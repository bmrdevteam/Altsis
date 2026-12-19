/**
 * 진행 중 턴과 화면에 보이는 대화를 떼어 놓는다.
 *
 * 예전에는 턴이 말풍선·진행 단계·대화 id를 패널 화면 상태에 바로 썼다. 그래서 턴이 도는 동안 다른 대화를
 * 열면 그 대화 위에 결과가 덮였고, 이를 막으려고 「작업이 끝난 뒤 다른 대화를 열 수 있습니다」로 열람까지 막았다.
 *
 * 이제 턴은 이 묶음을 거쳐 쓴다. 화면이 그 턴의 대화를 보고 있으면(붙음) 화면에 바로 쓰고,
 * 사용자가 다른 대화를 열면(떨어짐) 그 순간의 화면을 보관함으로 옮겨 거기에 쌓는다.
 * 그 대화로 돌아오면 보관함을 화면에 되돌린다. 새 작업은 여전히 한 번에 하나만 돈다(그 막음은 isWorking이 맡는다).
 */

export type TRunSnapshot<M, S, K> = {
  /** 새 대화면 서버가 conversation 이벤트로 id를 알려 줄 때까지 null */
  conversationId: string | null;
  title: string;
  messages: M[];
  steps: S[];
  skill: K;
  /** 말풍선 첨부 미리보기 URL. 떨어져 있는 동안 화면 정리가 이 URL을 지우지 않게 함께 옮긴다. */
  previewUrls: string[];
};

type TUpdate<T> = (prev: T[]) => T[];

export type TRunView<M, S, K> = {
  /** 화면이 턴의 대화를 떠난다. 이미 떨어져 있으면 아무것도 하지 않는다. */
  detach: (snapshot: TRunSnapshot<M, S, K>) => void;
  isDetached: () => boolean;
  /** 떨어진 턴이 이 대화의 것인지 */
  owns: (conversationId: string) => boolean;
  /** 떨어져 있으면 보관함에, 붙어 있으면 apply로 화면에 쓴다. */
  messages: (update: TUpdate<M>, apply: (update: TUpdate<M>) => void) => void;
  steps: (update: TUpdate<S>, apply: (update: TUpdate<S>) => void) => void;
  /** 턴의 대화 id가 정해졌을 때. 떨어져 있으면 보관함만 고친다. 돌려주는 값: 화면에 썼는지 */
  conversation: (
    conversationId: string,
    apply: (conversationId: string) => void,
  ) => boolean;
  /** 화면이 턴의 대화로 돌아온다. 되돌릴 보관함(떨어져 있지 않았으면 null) */
  reattach: () => TRunSnapshot<M, S, K> | null;
  /** 턴이 끝났다. 떨어진 채 끝났으면 그 보관함을 돌려준다. */
  end: () => TRunSnapshot<M, S, K> | null;
};

export const createRunView = <M, S, K>(): TRunView<M, S, K> => {
  let stash: TRunSnapshot<M, S, K> | null = null;
  const take = () => {
    const out = stash;
    stash = null;
    return out;
  };
  return {
    detach: (snapshot) => {
      if (stash) return;
      stash = {
        ...snapshot,
        messages: [...snapshot.messages],
        steps: [...snapshot.steps],
        previewUrls: [...snapshot.previewUrls],
      };
    },
    isDetached: () => stash !== null,
    owns: (conversationId) =>
      !!stash && !!conversationId && stash.conversationId === conversationId,
    messages: (update, apply) => {
      if (stash) stash.messages = update(stash.messages);
      else apply(update);
    },
    steps: (update, apply) => {
      if (stash) stash.steps = update(stash.steps);
      else apply(update);
    },
    conversation: (conversationId, apply) => {
      if (stash) {
        stash.conversationId = conversationId;
        return false;
      }
      apply(conversationId);
      return true;
    },
    reattach: take,
    end: take,
  };
};
