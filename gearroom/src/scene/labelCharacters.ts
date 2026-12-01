/**
 * Glyphs pre-built for fixture labels (drei `<Text characters>`). A fixed set means renaming a fixture never asks
 * troika for new glyphs, so the label does not suspend (and blink) on every keystroke. Labels with other characters
 * still render; their extra glyphs are generated on demand.
 */
export const LABEL_CHARACTERS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ĄĆĘŁŃÓŚŹŻąćęłńóśźż ·-—.,()';
