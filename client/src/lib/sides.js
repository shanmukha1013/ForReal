// How each side of a debate looks. The first side is dark green and the second
// is white, matching For and Against; a third and fourth side use sage. The
// side's own label always accompanies the tone, so colour is never the only cue.
const TONES = [
  {
    key: 'for',
    fill: 'bg-primary',
    chip: 'border-primary bg-primary text-background',
    panel: 'on-primary bg-primary text-background',
    quiet: 'text-background/80',
    button: 'ivory',
  },
  {
    key: 'against',
    fill: 'bg-background',
    chip: 'border-primary bg-background text-primary',
    panel: 'bg-background text-primary',
    quiet: 'text-muted',
    button: 'primary',
  },
  {
    key: 'third',
    fill: 'bg-sage',
    chip: 'border-sage bg-sage text-text',
    panel: 'bg-sage text-text',
    quiet: 'text-text',
    button: 'primary',
    // "Changed my mind" is sage everywhere else; on a sage panel it needs an edge.
    switchButton: 'secondary',
  },
  {
    key: 'fourth',
    fill: 'striped',
    chip: 'border-dashed border-sage bg-background text-text',
    panel: 'bg-background text-text',
    quiet: 'text-muted',
    button: 'primary',
  },
];

export const sideTone = (index) => TONES[index % TONES.length];

export const sideIndex = (options = [], optionId) =>
  options.findIndex((opt) => String(opt._id) === String(optionId));
