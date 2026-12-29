/**
 * True when a keyboard event is a real Enter press. Returns false while an
 * input method editor (IME) composition is active, so custom Enter handlers
 * do not submit half-composed text. Native form submission needs no helper.
 */
export function isImeSafeEnter(event: {
  key: string;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: { isComposing?: boolean };
}): boolean {
  if (event.key !== "Enter") return false;
  if (event.isComposing || event.nativeEvent?.isComposing) return false;
  // Safari reports keyCode 229 for the Enter that ends a composition.
  if (event.keyCode === 229) return false;
  return true;
}
