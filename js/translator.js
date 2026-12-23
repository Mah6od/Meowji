const TEXT = {
  food: 'Your cat might be asking for food!',
  brushing: 'This may be a meow from being brushed.',
  isolation: 'Your cat might be feeling alone.'
};
export function interpret(label) {
  return { en: TEXT[String(label).toLowerCase()] ?? `Possible context: ${label}` };
}
