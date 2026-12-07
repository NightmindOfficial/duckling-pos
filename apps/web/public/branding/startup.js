/* This small, dependency-free shell paints before React, CSS or the Flutter engine load. */
(() => {
  const staff =
    /^\/(admin|login|setup)\/?$/.test(location.pathname) ||
    /^\/operations(?:\/|$)/.test(location.pathname);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const painted = new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
    setTimeout(resolve, 150); // Background tabs must still initialize.
  });
  const api = (window.ducklingBoot = { active: staff, painted, ready() {}, fail() {} });
  if (!staff) return;

  let german = navigator.language.startsWith('de');
  try {
    german = (localStorage.getItem('duckling.locale') || (german ? 'de' : 'en')) === 'de';
  } catch {}
  const poster =
    'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjY1IC0yIDcyMCA3MjAiIHdpZHRoPSI3MjAiIGhlaWdodD0iNzIwIj48cmVjdCB4PSI2NSIgeT0iLTIiIHdpZHRoPSI3MjAiIGhlaWdodD0iNzIwIiBmaWxsPSIjRkZGOEU5Ii8+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTYuODc1IC0yOC4xMjUpIj48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg0MDUgNTQwKSByb3RhdGUoMCkgc2NhbGUoMSAxKSB0cmFuc2xhdGUoLTQwNSAtNTQwKSI+PHBhdGggZmlsbD0iIzE5M0YyOCIgZD0iTTIwMi43NiAzODUuOTlDMTgwLjQwIDM3NC42NiAxNjkuNzMgMzYzLjMyIDE3MS40NCAzNTIuNjYgQzE3NC44NyAzMzEuMjAgMjIxLjU0IDMxMi45MCAyNzIuNTAgMzEzLjAzIEMyODguODcgMzEzLjA3IDMxMy4wMCAzMTUuOTMgMzEzLjAwIDMxNy44NCBDMzEzLjAwIDMxOC4yMiAzMDguMDEgMzE5LjU1IDMwMS45MSAzMjAuODAgQzI2MS41MSAzMjkuMDUgMjI5LjE5IDM1MS44OCAyMTQuNDIgMzgyLjYwIEMyMTIuNDYgMzg2LjY3IDIxMC43OCAzODkuOTggMjEwLjY4IDM4OS45NiBDMjEwLjU4IDM4OS45NCAyMDcuMDIgMzg4LjE1IDIwMi43NiAzODUuOTkgWiIvPjxwYXRoIGZpbGw9IiMxOTNGMjgiIGQ9Ik01MjEuNDMgMzc5LjgyQzUxNy42NCAzNzIuMjQgNTExLjkxIDM2My42NyA1MDUuNTcgMzU2LjA4IEM1MDMuNTUgMzUzLjY3IDUwMi4yNiAzNTEuMzYgNTAyLjcwIDM1MC45NCBDNTAzLjE0IDM1MC41MyA1MDkuODAgMzQ4LjczIDUxNy41MCAzNDYuOTUgQzUyOC41NiAzNDQuNDAgNTM0LjQ4IDM0My42MiA1NDUuNjggMzQzLjIzIEM1NTMuNDggMzQyLjk3IDU2MS45NyAzNDMuMDcgNTY0LjU0IDM0My40NSBDNTY5LjE2IDM0NC4xNSA1NjkuMjEgMzQ0LjE5IDU2OC41OSAzNDcuMzMgQzU2Ni43MiAzNTYuODAgNTUwLjE2IDM3Mi42NCA1MjkuODAgMzg0LjQyIEw1MjUuMDkgMzg3LjE0IDUyMS40MyAzNzkuODIgWiIvPjxjbGlwUGF0aCBpZD0icmltIj48cGF0aCBkPSJNMzM2LjUwIDQxOC45OUMzMTEuNDUgNDE2Ljg0IDI4Ny4xNyA0MTIuOTMgMjY1LjAwIDQwNy40OSBDMjQ4LjM1IDQwMy40MSAyMjguMDAgMzk2Ljk1IDIyOC4wMCAzOTUuNzVMMTAwIDM1MFYwSDcxMFYzMzBMNTIzIDM4NyBDNTIwIDM5MCA1MTYgMzkxIDUxMS4yMiAzOTMuNDkgQzQ4NC45OSA0MDUuMDIgNDUyLjIzIDQxMy40NSA0MTcuNTAgNDE3LjYxIEM0MDIuMzIgNDE5LjQyIDM1MS42MCA0MjAuMjkgMzM2LjUwIDQxOC45OSBaIi8+PC9jbGlwUGF0aD48ZyBjbGlwLXBhdGg9InVybCgjcmltKSI+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzkwIDQwNSkgcm90YXRlKC00LjQ5OTI3OTM0Nzk4NTU3M2UtMzIpIHNjYWxlKDEgMSkgdHJhbnNsYXRlKC0zOTAgLTQwNSkiPjxwYXRoIGZpbGw9IiNGRkJFMjQiIGQ9Ik0yMjggMzk1Ljc1IEMyMjguMDAgMzk1LjMwIDIyOS4xOCAzOTIuNTkgMjMwLjYyIDM4OS43MiBDMjQyLjMxIDM2Ni40NCAyNjcuMjIgMzQ3LjQwIDI5Ni41MCAzMzkuMzggQzMwNS41OSAzMzYuODggMzA4LjEyIDMzNi42MyAzMjQuMjUgMzM2LjU3IEMzMzQuMDEgMzM2LjUzIDM0Mi4wMCAzMzYuMzQgMzQyLjAwIDMzNi4xNSBDMzQyLjAwIDMzNS45NiAzNDEuMTYgMzM0LjYxIDM0MC4xMyAzMzMuMTUgQzMzMC4xNSAzMTkuMDIgMzI0LjYyIDI5Ni4wNCAzMjcuMDAgMjc4LjU3IEMzMzEuNTMgMjQ1LjI1IDM1Mi42NiAyMTcuODUgMzgzLjM5IDIwNS40NiBDMzk4Ljk4IDE5OS4xNyA0MDIuNjkgMTk4LjUzIDQyMy4wMCAxOTguNTggQzQ0MC4yMiAxOTguNjMgNDQyLjEyIDE5OC44MiA0NTAuNDAgMjAxLjM1IEM0NjkuMjkgMjA3LjE0IDQ4MS45MCAyMTQuNjEgNDk0LjUwIDIyNy40OCBDNTAyLjQ4IDIzNS42NCA1MDguNTggMjQ0LjcyIDUxMi44OCAyNTQuODYgTDUxNS4xNSAyNjAuMjEgNTEzLjA2IDI2Mi40NCBDNTExLjkxIDI2My42NiA1MDkuNTkgMjY4Ljc5IDUwNy44OSAyNzMuODUgQzUwNC42NyAyODMuNDUgNDk4LjM3IDI5My40MCA0OTMuNDkgMjk2LjYwIEM0OTAuNTUgMjk4LjUzIDQ4OC4wMCAzMDIuODkgNDg4LjAwIDMwNi4wMCBDNDg4LjAwIDMxMy4wMyA0OTcuMDEgMzE4LjkxIDUwOS4xMiAzMTkuNzggQzUxMi45OSAzMjAuMDUgNTE1Ljc5IDMyMC41NSA1MTUuMzMgMzIwLjg5IEM1MTQuODcgMzIxLjIzIDUxMy40NSAzMjMuNzUgNTEyLjE3IDMyNi41MCBDNTEwLjg5IDMyOS4yNSA1MDcuODUgMzM0LjkxIDUwNS40MiAzMzkuMDkgQzUwMi45OSAzNDMuMjYgNTAxLjAwIDM0Ny43MSA1MDEuMDAgMzQ4Ljk4IEM1MDEuMDAgMzUwLjI3IDUwMy4zNSAzNTQuMTYgNTA2LjM4IDM1Ny44OSBDNTEyLjg4IDM2NS44NyA1MTguNjQgMzc0Ljc0IDUyMS45NSAzODEuODYgIEw1NTAgNDcwSDE5MFoiLz48cGF0aCBmaWxsPSIjRUM4MjE1IiBkPSJNNTAxLjMyIDMxOC41NkM0OTIuNzUgMzE1Ljg4IDQ4OC4wMCAzMTEuMzcgNDg4LjAwIDMwNS45MCBDNDg4LjAwIDMwMi44OCA0OTAuNTggMjk4LjUwIDQ5My40OSAyOTYuNjAgQzQ5OC40NCAyOTMuMzYgNTA0LjY5IDI4My40MiA1MDcuOTYgMjczLjYyIEM1MDkuNjggMjY4LjQ1IDUxMS45NCAyNjMuNDYgNTEyLjk4IDI2Mi41MSBDNTE0Ljc4IDI2MC44OSA1MTUuMTcgMjYwLjkwIDUyMC4xOSAyNjIuNjUgQzUyOS4yNCAyNjUuODAgNTQwLjM2IDI2NS4xNCA1NTMuMTYgMjYwLjcwIEM1NjguNTkgMjU1LjM0IDU3My41MSAyNTUuOTUgNTc2LjAwIDI2My41MSBDNTgwLjM4IDI3Ni43OCA1NjIuMzEgMzAxLjc0IDU0MC4yNyAzMTIuODYgQzUyNy4zOSAzMTkuMzYgNTExLjM4IDMyMS43MSA1MDEuMzIgMzE4LjU2IFoiLz48ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg0NjUgMjY5KSByb3RhdGUoMCkgc2NhbGUoMSAxKSB0cmFuc2xhdGUoLTQ2NSAtMjY5KSI+PHBhdGggZmlsbD0iIzQ4MjkxMiIgZD0iTTQ1OS42OCAyODMuNTVDNDU0Ljg2IDI4MS44MyA0NTIuMDkgMjc5LjM3IDQ1MC4zNiAyNzUuMjggQzQ0NC43MSAyNjEuOTQgNDU3Ljk0IDI0OC43NyA0NzEuMzYgMjU0LjM4IEM0NzguMDQgMjU3LjE3IDQ4Mi4xMyAyNjUuOTUgNDc5Ljk0IDI3Mi44MiBDNDc4LjM4IDI3Ny43MCA0NzMuNDMgMjgyLjc5IDQ2OS4wNCAyODQuMDAgQzQ2NC42MyAyODUuMjMgNDY0LjM1IDI4NS4yMiA0NTkuNjggMjgzLjU1IFoiLz48L2c+PC9nPjwvZz48cGF0aCBmaWxsPSIjMTkzRjI4IiBkPSJNMzUxLjUwIDY1MC4zN0MzMTguMjUgNjQ2LjgzIDI5NS43MiA2NDAuNDkgMjcwLjAwIDYyNy40MiBDMjI5Ljg2IDYwNy4wMyAyMDAuNDYgNTc4LjQ3IDE3OC4wNCA1MzguMDggQzE3Mi43NyA1MjguNTcgMTY1Ljg4IDUxMy43OSAxNjYuNDUgNTEzLjIxIEMxNjYuNjIgNTEzLjA0IDE2OS42MyA1MTQuODggMTczLjEzIDUxNy4zMCBDMjIxLjAwIDU1MC4zMyAyODcuNjcgNTY5LjU4IDM2MS41MCA1NzEuNjggQzQwMy41MSA1NzIuODggNDQzLjkxIDU2Ni45OSA0ODMuMjIgNTUzLjk1IEM1MjIuNTYgNTQwLjg5IDU1MC4zNCA1MjUuMDAgNTc0LjY4IDUwMS42NCBDNTgwLjkxIDQ5NS42NiA1ODYuMDAgNDkxLjQ1IDU4Ni4wMCA0OTIuMjggQzU4Ni4wMCA0OTQuNDcgNTc4LjM5IDUxNi4xOSA1NzQuOTkgNTIzLjY3IEM1NzIuNTUgNTI5LjA3IDU3Mi4zMiA1MzAuMTkgNTczLjU5IDUzMC42NyBDNTc2LjU5IDUzMS44MyA1OTYuNjcgNTMwLjE3IDYwNC41MCA1MjguMTIgQzYyMi44MyA1MjMuMzMgNjQyLjgyIDUxMC41NSA2NTQuNzQgNDk1Ljk4IEM2NjEuNzMgNDg3LjQ1IDY2OS42MiA0NzEuNTcgNjcxLjYyIDQ2Mi4wMCBDNjczLjI3IDQ1NC4xMiA2NzMuMDMgNDQyLjY0IDY3MS4wNyA0MzUuOTkgQzY2Ny43OCA0MjQuNzkgNjU4LjI5IDQxNS40MyA2NDYuNjIgNDExLjg0IEM2MzQuODUgNDA4LjIyIDYxOS42MCA0MTAuNzAgNjA2Ljg3IDQxOC4zMSBMNjAxLjUwIDQyMS41MiA2MDAuNzMgNDI4LjUxIEM1OTkuNjcgNDM4LjEwIDU5Ni41OSA0NTAuNjEgNTkzLjcwIDQ1Ny4xMCBDNTkwLjczIDQ2My43NCA1NzguODggNDc3LjQxIDU2Ny4yMyA0ODcuNjAgQzUzNC41NiA1MTYuMjAgNDkyLjg1IDUzNS41OCA0NDEuNTAgNTQ2LjAzIEM0MTYuNTYgNTUxLjEwIDQwMS41MCA1NTIuNDUgMzcwLjAwIDU1Mi40MiBDMzM5LjMwIDU1Mi4zOSAzMjMuMzMgNTUxLjA2IDI5OC4wMCA1NDYuMzkgQzI3Ni4wNyA1NDIuMzYgMjQwLjk3IDUzMi45NiAyNDEuMDIgNTMxLjEzIEMyNDEuMDQgNTMwLjEyIDI1NC41OSA1MjAuODEgMjY2LjAwIDUxMy45NSBDMjg2LjE1IDUwMS44NCAzMjIuMzQgNDg1LjQxIDM1NC40NSA0NzMuODAgQzM2MC41MyA0NzEuNjAgMzgzLjk1IDQ2My41OSA0MDYuNTAgNDU1Ljk5IEM0NjEuNTcgNDM3LjQyIDQ4My4wNyA0MjguOTYgNTEyLjAwIDQxNC40NiBDNTQ1LjczIDM5Ny41NSA1NzEuNzggMzc3LjM4IDU4MS4xMSAzNjAuOTMgQzU4Ni44NSAzNTAuODAgNTg2LjQyIDM1MS4xOCA1ODkuNjAgMzUzLjU2IEM1OTMuMzEgMzU2LjMyIDU5OC42OCAzNjYuMjMgNjAwLjE1IDM3My4wMCBDNjAwLjgwIDM3Ni4wMiA2MDEuNDMgMzc4LjYzIDYwMS41NCAzNzguNzggQzYwMS42NSAzNzguOTQgNjA1LjczIDM3Ny44OCA2MTAuNjIgMzc2LjQzIEM2MjIuMTYgMzczLjAwIDY0MC4wMiAzNzIuMDcgNjUwLjY4IDM3NC4zNCBDNjc3LjI0IDM3OS45OSA2OTcuMjIgMzk3LjUxIDcwNS41NCA0MjIuNDYgQzcxOS4zMSA0NjMuNzkgNjk4LjU5IDUxNS44NCA2NTYuODkgNTQ0LjY3IEM2NDIuMjIgNTU0LjgxIDYyMS4yNCA1NjMuNjMgNjAzLjUwIDU2Ny4xMSBDNTk1Ljc1IDU2OC42NCA1NjUuMTAgNTY5LjAyIDU1NS45NSA1NjcuNzAgTDU1MC40MSA1NjYuOTEgNTQ3LjE0IDU3MS40NSBDNTQyLjA2IDU3OC41MiA1MjguMzcgNTkyLjYxIDUxOC44OSA2MDAuNTMgQzQ4OC40OCA2MjUuODkgNDUwLjk3IDY0Mi40MSA0MTAuMDAgNjQ4LjUwIEMzOTguOTQgNjUwLjE0IDM2MC43OSA2NTEuMzYgMzUxLjUwIDY1MC4zNyBaIi8+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzc1IDQ0NSkgcm90YXRlKDApIHNjYWxlKDEgMSkgdHJhbnNsYXRlKC0zNzUgLTQ0NSkiPjxwYXRoIGZpbGw9IiMxOTNGMjgiIGQ9Ik0yMDUuODYgNTE2LjczQzE5Mi4yOCA1MDkuODUgMTczLjE5IDQ5Ny42MSAxNjUuNzAgNDkwLjk5IEMxNjAuMzAgNDg2LjIxIDE1Ny42MyA0ODEuNDcgMTUzLjEwIDQ2OC42NCBDMTQzLjEwIDQ0MC4yOCAxMzguNzQgNDA2LjA3IDE0Mi40MiAzODUuMDAgQzE0NC40NyAzNzMuMjkgMTQ5Ljg2IDM2MS4wMCAxNTIuOTUgMzYxLjAwIEMxNTMuMzAgMzYxLjAwIDE1NC4xMiAzNjIuOTggMTU0Ljc2IDM2NS40MCBDMTYwLjU0IDM4Ny4wMCAyMDUuNTYgNDEyLjM3IDI2My4wMCA0MjYuMzkgQzI5OS4xMyA0MzUuMjEgMzMzLjYyIDQzOS4yNyAzODEuMDAgNDQwLjI4IEwzOTEuNTAgNDQwLjUwIDM3NS41MCA0NDUuODkgQzMxMy44NiA0NjYuNjUgMjczLjg5IDQ4NC44OSAyMzkuNzAgNTA3Ljg4IEMyMzQuMDkgNTExLjY1IDIyNy4yNiA1MTYuNjAgMjI0LjUyIDUxOC44NyBDMjIxLjc4IDUyMS4xNCAyMTkuMjQgNTIzLjAwIDIxOC44OCA1MjMuMDAgQzIxOC41MiA1MjMuMDAgMjEyLjY2IDUyMC4xOCAyMDUuODYgNTE2LjczIFoiLz48L2c+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDI0NSAyODApIHJvdGF0ZSgwKSBzY2FsZSgxIDEpIHRyYW5zbGF0ZSgtMjQ1IC0yODApIj48cGF0aCBmaWxsPSIjMTkzRjI4IiBkPSJNMjMxLjQ0IDI3NC4yM0MxOTguMzUgMjQ2LjQ0IDE5Mi42NiAyMDguMTAgMjE2LjYxIDE3NC4zMyBDMjE5LjAyIDE3MC45NCAyMjYuNDUgMTYyLjE2IDIzMy4xMyAxNTQuODMgQzIzOS44MiAxNDcuNTAgMjQ2Ljk4IDEzOS4yNSAyNDkuMDYgMTM2LjUwIEMyNTguMzYgMTI0LjE5IDI2NS4wMiAxMDcuMDcgMjY0Ljk4IDk1LjU5IEMyNjQuOTYgODguNzMgMjYyLjc0IDc4LjcwIDI1OS41OSA3MS4yMiBDMjU4LjE3IDY3LjgzIDI1Ny4wMCA2NC43OSAyNTcuMDAgNjQuNDYgQzI1Ny4wMCA2NC4xNCAyNTkuNzQgNjYuMDIgMjYzLjEwIDY4LjY2IEMyNzQuNjkgNzcuNzcgMjgzLjYzIDkxLjgzIDI4Ni41MCAxMDUuNTAgQzI5MS4zNiAxMjguNjUgMjgzLjk0IDE0Ny4wOCAyNTcuMTcgMTc4LjMwIEMyNTEuMTMgMTg1LjM0IDI0NC4wNiAxOTQuMjkgMjQxLjQ0IDE5OC4xOSBDMjI1LjY3IDIyMS43MCAyMjMuODAgMjQ3Ljk3IDIzNi4wOSAyNzMuMzYgQzIzNy42OSAyNzYuNjUgMjM4Ljg0IDI3OS40OSAyMzguNjYgMjc5LjY4IEMyMzguNDcgMjc5Ljg2IDIzNS4yMiAyNzcuNDEgMjMxLjQ0IDI3NC4yMyBaIi8+PC9nPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDI4NSAyODApIHJvdGF0ZSgwKSBzY2FsZSgxIDEpIHRyYW5zbGF0ZSgtMjg1IC0yODApIj48cGF0aCBmaWxsPSIjMTkzRjI4IiBkPSJNMjc5Ljg3IDI3My4yNEMyNzIuODQgMjY1Ljc5IDI2Ni45MiAyNTUuMzkgMjY0Ljk5IDI0Ny4xMiBDMjY0LjIyIDI0My44MyAyNjMuOTQgMjM4LjM5IDI2NC4yNiAyMzMuMTIgQzI2NS4yMiAyMTcuMjcgMjcxLjM0IDIwNS41OSAyODguMTggMTg3LjQ4IEMzMDUuNjAgMTY4Ljc1IDMxMS4wOSAxNjAuNjQgMzE0LjU1IDE0OC41NSBDMzE2LjI0IDE0Mi42NyAzMTYuMTYgMTMxLjU1IDMxNC4zNyAxMjMuNTAgTDMxMy43MSAxMjAuNTAgMzE2LjAxIDEyMi41MCBDMzE3LjI3IDEyMy42MCAzMjAuMjcgMTI3LjE0IDMyMi42NiAxMzAuMzcgQzMzMi4xNCAxNDMuMTYgMzMzLjcxIDE2MC42NiAzMjYuNjggMTc1LjQ2IEMzMjIuMTMgMTg1LjA1IDMxOS4yNyAxODkuMTYgMzA3LjQ1IDIwMy4xNCBDMjk0LjUwIDIxOC40NiAyODkuMjMgMjI2LjYzIDI4NS43MCAyMzYuODggQzI4MS43NiAyNDguMzAgMjgxLjYxIDI1OS42MSAyODUuMjQgMjcxLjc1IEMyODYuNTkgMjc2LjI5IDI4Ny4zNyAyODAuMDAgMjg2Ljk3IDI4MC4wMCBDMjg2LjU3IDI4MC4wMCAyODMuMzggMjc2Ljk2IDI3OS44NyAyNzMuMjQgWiIvPjwvZz48L2c+PC9zdmc+';
  const style = document.createElement('style');
  style.textContent = `
    #duckling-boot{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;margin:0;background:#fff8e9;opacity:1;transition:opacity 180ms ease;color:#193f28;font:16px/1.5 system-ui,sans-serif}
    #duckling-boot .boot-content{display:grid;justify-items:center;gap:20px;max-width:360px;padding:24px;text-align:center}
    #duckling-boot .boot-art{position:relative;width:min(240px,65vw);aspect-ratio:1}
    #duckling-boot img,#duckling-boot video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain}
    #duckling-boot video{opacity:0;transition:opacity 120ms ease}
    #duckling-boot video.is-playing{opacity:1}
    #duckling-boot p{margin:0}
    #duckling-boot button{font:inherit;font-weight:600;background:#193f28;color:#fff;border:0;border-radius:10px;padding:12px 24px;min-height:48px;cursor:pointer}
    #duckling-boot.is-fading{opacity:0;pointer-events:none}
    #duckling-boot [hidden]{display:none!important}
    @media(prefers-reduced-motion:reduce){#duckling-boot,#duckling-boot video{transition:none}}
    @media print{#duckling-boot{display:none!important}}
  `;
  document.head.append(style);
  const overlay = document.createElement('div');
  overlay.id = 'duckling-boot';
  overlay.className = 'app-startup';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-label', german ? 'Wird geladen…' : 'Loading…');
  overlay.innerHTML =
    '<div class="boot-content"><div class="boot-art"><img alt=""/><video class="boot-intro" muted playsinline aria-hidden="true"></video><video class="boot-loop" muted playsinline loop aria-hidden="true"></video></div><p hidden></p><button hidden type="button"></button></div>';
  const fallback = overlay.querySelector('img');
  fallback.src = poster;
  fallback.hidden = !reduced;
  const video = overlay.querySelector('.boot-intro');
  const loading = overlay.querySelector('.boot-loop');
  for (const clip of [video, loading]) {
    clip.muted = true;
    clip.preload = 'auto';
  }
  const message = overlay.querySelector('p');
  const reload = overlay.querySelector('button');
  reload.textContent = german ? 'Seite neu laden' : 'Reload page';
  reload.onclick = () => location.reload();
  document.body.append(overlay);

  let ready = false,
    introDone = reduced,
    looping = false,
    closing = false;
  let introFallback;
  const finish = () => {
    if (!api.active || closing || !ready || !introDone) return;
    closing = true;
    clearTimeout(introFallback);
    overlay.classList.add('is-fading');
    setTimeout(
      () => {
        video.pause();
        loading.pause();
        overlay.remove();
        style.remove();
        api.active = false;
        document.getElementById('root')?.removeAttribute('inert');
        window.dispatchEvent(new Event('duckling-startup-hidden'));
      },
      reduced ? 0 : 180,
    );
  };
  api.ready = () => {
    ready = true;
    finish();
  };
  api.fail = () => {
    clearTimeout(introFallback);
    video.pause();
    loading.pause();
    video.hidden = loading.hidden = true;
    fallback.hidden = false;
    message.textContent = german
      ? 'Die App konnte nicht geladen werden. Bitte lade die Seite erneut.'
      : 'The app could not be loaded. Please reload the page.';
    message.hidden = reload.hidden = false;
  };
  window.addEventListener('duckling-app-ready', api.ready);
  if (reduced) return;

  api.loadingAnimation = fetch('/branding/loading.mp4', { signal: AbortSignal.timeout(6000) })
    .then(async (response) =>
      response.ok ? URL.createObjectURL(await response.blob()) : undefined,
    )
    .catch(() => undefined);
  void api.loadingAnimation.then((source) => {
    if (!api.active || closing || !source) return;
    loading.src = source;
    loading.load();
    if (looping) void loading.play().catch(() => {});
  });
  const next = () => {
    if (!api.active || closing || looping) return;
    introDone = true;
    clearTimeout(introFallback);
    if (ready) {
      finish();
      return;
    }
    looping = true;
    video.pause();
    if (loading.src) void loading.play().catch(() => {});
  };
  loading.onplaying = () => {
    loading.classList.add('is-playing');
    video.classList.remove('is-playing');
  };
  video.onplaying = () => {
    video.classList.add('is-playing');
    if (!looping) {
      clearTimeout(introFallback);
      introFallback = setTimeout(next, 1800);
    }
  };
  video.onended = next;
  video.onerror = () => {
    video.classList.remove('is-playing');
    fallback.hidden = false;
    next();
  };
  overlay.addEventListener('click', (event) => {
    if (event.target !== reload) next();
  });
  video.src = '/branding/intro.mp4';
  void video.play().catch(next);
  introFallback = setTimeout(next, 1500);
})();
