export function scaleApp(zoom: number) {
  const appEl = document.getElementsByClassName(
    "daap-forcerefresh-app",
  )?.[0] as HTMLDivElement;

  if (appEl) {
    const appElRect = appEl.getBoundingClientRect();
    appEl.style.transformOrigin = "top left";
    appEl.style.transform = `scale(${zoom})`;

    const appHeightCssProp = `calc((100vh - ${appElRect.top}px) / ${zoom ?? 1})`;
    const appWidthCssProp = `calc((100vw - ${appElRect.left}px) / ${zoom ?? 1})`;

    appEl.style.setProperty("--daap-forcerefresh-app-height", appHeightCssProp);
    appEl.style.setProperty("--daap-forcerefresh-app-width", appWidthCssProp);
    appEl.style.width = appWidthCssProp;
    appEl.style.height = appHeightCssProp;

    // CSS transforms don't change the layout box, so the inflated physical
    // height causes the parent container to expand and the page background
    // to bleed through below the visual app area. Clip the parent to the
    // actual visible dimensions so no page content shows below the app.
    const rootEl = appEl.parentElement;
    if (rootEl) {
      rootEl.style.height = `calc(100vh - ${appElRect.top}px)`;
      rootEl.style.overflow = "hidden";
    }
  }
}
