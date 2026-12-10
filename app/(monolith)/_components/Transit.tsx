import s from "../monolith.module.css";

// Empty scroll length in which the sculpture changes form: the column closes into the stack.
export function Close() {
  return <div id="mn-close" className={`${s.spacer} ${s.spacerClose}`} aria-hidden="true" />;
}

// Empty scroll length in which the wheel shrinks into the ring.
export function Ring() {
  return <div id="mn-ring" className={`${s.spacer} ${s.spacerRing}`} aria-hidden="true" />;
}
