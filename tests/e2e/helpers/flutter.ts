import { expect, type Locator } from '@playwright/test';

// Flutter attaches text editing after the semantics click; keyboard events can arrive too early.
export async function fillFlutterField(
  field: Locator,
  value: string,
  { blur = true }: { blur?: boolean } = {},
) {
  await field.click();
  await expect(field).toBeFocused();
  await field.fill(value);
  await expect(field).toHaveValue(value);
  if (blur) {
    await field.press('Tab');
    await expect(field).toHaveValue(value);
  }
}
