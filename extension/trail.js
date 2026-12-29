// The harvest's steps as the window goes through them: those made and those left are the server's, the one looked at is
// the player's.
//
// A trail: `made` and `left` (its first step is the one to make now), `picked` (the step the player looks at; null: the one
// to make now, whichever it becomes), `plan` (the number of the plan the steps' `actions` are numbers in).
export const EMPTY = { plan: null, made: [], left: [], picked: null };

/** The trail after an answer of the server's with `steps`: the step looked at is the one with an action of the same number,
 * what is left of it before what is made. */
export function follow(trail, { plan, made, steps }) {
  const same = step => step.actions.some(n => trail.picked.actions.includes(n));
  const kept = trail.picked && plan === trail.plan && [...steps, ...made].find(same);
  return { plan, made, left: steps, picked: kept && kept !== steps[0] ? kept : null };
}

/** The step shown; undefined: there is none. */
export const shown = ({ left, picked }) => picked ?? left[0];

/** The trail with the step `by` places on shown, if there is one: undefined otherwise. */
export function move(trail, by) {
  const all = [...trail.made, ...trail.left];
  const step = all[all.indexOf(shown(trail)) + by];
  return step && { ...trail, picked: step === trail.left[0] ? null : step };
}
