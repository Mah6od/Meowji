// The project's own mascot art. Not real cats and not from The Cat API.
export const DEMO_IMAGES = [['logo', 'waving hello'], ['sleep', 'napping'], ['think', 'wondering']].map(([file, pose]) =>
  ({ id: `demo-${file}`, url: `assets/images/${file}.png`, breedId: '', breed: `Demo illustration: Meowji ${pose}` }));
