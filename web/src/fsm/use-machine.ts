import { useCallback, useState } from "react";

export function useMachine<S, E>(
  reduce: (state: S, event: E) => S,
  initial: S,
): [S, (event: E) => void] {
  const [state, setState] = useState(initial);
  const send = useCallback(
    (event: E) => {
      setState((current) => reduce(current, event));
    },
    [reduce],
  );
  return [state, send];
}
