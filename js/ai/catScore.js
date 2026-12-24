// The notebook's detect_cat(): mean of one class over all frames, compared with the threshold.
// scores is the flat [frames x classes] output of YAMNet.
export function judge(scores, classes, { class_index, threshold }) {
  const frames = scores.length / classes;
  let sum = 0;
  for (let t = 0; t < frames; t++) sum += scores[t * classes + class_index];
  const mean = sum / frames;
  return { is_cat: mean >= threshold, cat_score: Math.round(mean * 1e4) / 1e4 };
}
