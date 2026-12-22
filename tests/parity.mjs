// Run from the project root: node tests/parity.mjs
import { readFileSync } from 'node:fs';
import { extractLogMel } from '../js/ai/audioProcessor.js';
const read = path => JSON.parse(readFileSync(path));
const config = read('models/preprocessing_config.json');
const ref = read('training/preprocessing_reference.json');
const { data } = extractLogMel([Float64Array.from(ref.input)], ref.source_rate, config);
const error = Math.max(...ref.output.map((v, i) => Math.abs(v - data[i])));
const ok = data.length === ref.output.length && error <= ref.tolerance;
console.log(ok ? 'PASS' : 'FAIL', 'max error', error);
process.exit(ok ? 0 : 1);
