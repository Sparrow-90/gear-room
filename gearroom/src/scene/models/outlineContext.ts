import { createContext } from 'react';

/** Whether models draw thin technical-drawing edges (off by default; the gallery toggles it via ?edges=1). */
export const OutlineContext = createContext(false);
