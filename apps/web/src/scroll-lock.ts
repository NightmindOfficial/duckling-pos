const owners = new Set<symbol>();
let previousOverflow = '';

/** Overlapping dialogs may unmount in any order, especially during route transitions. */
export function lockBodyScroll() {
  const owner = Symbol('scroll-lock');
  if (!owners.size) previousOverflow = document.body.style.overflow;
  owners.add(owner);
  document.body.style.overflow = 'hidden';
  return () => {
    if (!owners.delete(owner)) return;
    if (!owners.size) document.body.style.overflow = previousOverflow;
  };
}
