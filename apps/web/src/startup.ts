// Keep this entry free of UI/CSS imports: the lightweight shell must paint first.
async function start() {
  await window.ducklingBoot?.painted;
  const root = document.getElementById('root');
  if (window.ducklingBoot?.active && root) root.inert = true;
  try {
    await import('./main');
  } catch (error) {
    window.ducklingBoot?.fail();
    console.error('Application startup failed', error);
  }
}
void start();
