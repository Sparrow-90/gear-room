import { createContext } from 'react';

/**
 * True once the Canvas has run `onCreated` (R3F connects its events just before). A drei `<Html>` mounted earlier
 * (in the Canvas's first commit) re-targets after `connect`, re-creates its React root on the same element and loses
 * its content to the deferred unmount of the first root; it then throws `removeChild` when it unmounts. So every
 * scene `<Html>` renders only when this is true.
 */
export const LabelsReady = createContext(false);
