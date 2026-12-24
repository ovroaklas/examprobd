export const EXAM_BORDER_COLORS = [
  'border-amber-400/75 hover:border-amber-300',
  'border-sky-400/75 hover:border-sky-300',
  'border-rose-400/75 hover:border-rose-300',
  'border-purple-400/75 hover:border-purple-300',
  'border-cyan-400/75 hover:border-cyan-300',
  'border-orange-400/75 hover:border-orange-300',
  'border-indigo-400/75 hover:border-indigo-300',
  'border-lime-400/75 hover:border-lime-300',
  'border-fuchsia-400/75 hover:border-fuchsia-300',
  'border-teal-400/75 hover:border-teal-300',
] as const;

export function getExamBorderColor(index: number): string {
  const len = EXAM_BORDER_COLORS.length;
  return EXAM_BORDER_COLORS[((index % len) + len) % len];
}
