const TEXT = {
  food: ['Your cat might be asking for food!', 'شاید پیشی گرسنه است و غذا می‌خواهد!'],
  brushing: ['This may be a meow from being brushed.', 'شاید این میو مربوط به برس کشیدن باشد.'],
  isolation: ['Your cat might be feeling alone.', 'شاید پیشی احساس تنهایی می‌کند.']
};
export function interpret(label) {
  const [en, fa] = TEXT[String(label).toLowerCase()] ?? [`Possible context: ${label}`, 'تفسیری برای این دسته نداریم.'];
  return { en, fa };
}
