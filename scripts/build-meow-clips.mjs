// Lists assets/audio/*.wav for the game. CatMeows names start with B, F or I (the recorded situation).
import { readdirSync, writeFileSync } from 'node:fs';
const labels = { B: 'brushing', F: 'food', I: 'isolation' };
const clips = readdirSync('assets/audio').filter(f => /^[BFI]_[\w-]+\.wav$/.test(f)).map(file => ({ file, label: labels[file[0]] }));
writeFileSync('assets/audio/meows.json', JSON.stringify({ source: 'CatMeows, https://zenodo.org/records/4008297', license: 'CC BY-NC 4.0', clips }, null, 1));
console.log(`${clips.length} clips listed`);
