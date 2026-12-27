import { useSyncExternalStore } from "react";

const never = () => () => {};
/**
 * False until this page's code runs. On a slow connection the page shows first, and a button pressed then would make the
 * browser send the form by itself, reload the page and lose what was typed. Such buttons stay inactive until this is true.
 */
export const useReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
