export function customCopy(value: object, key: string, locale: string) {
  const fields = value as Record<string, string>;
  return locale === 'en' ? fields[`${key}En`] || fields[key] || '' : fields[key] || '';
}
