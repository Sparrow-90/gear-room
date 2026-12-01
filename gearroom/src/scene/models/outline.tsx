import { Edges } from '@react-three/drei';
import { useContext } from 'react';
import { COLORS } from '../layout';
import { OutlineContext } from './outlineContext';

/** Thin edge lines on the parent mesh when outlines are on. Dark parts get a lighter line so the form reads. */
export function Ed({ light = false }: { light?: boolean }) {
  const on = useContext(OutlineContext);
  if (!on) return null;
  return <Edges threshold={25} color={light ? COLORS.ink : COLORS.gearMetal} lineWidth={1} />;
}
