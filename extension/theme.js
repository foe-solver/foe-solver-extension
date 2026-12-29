// The theme of the window and the menu: chosen in the menu, else the system's (look.css draws by `data-theme`).

/** Dresses the document `doc`; what it gives sets the theme chosen ('light', 'dark'; none: the system's). `page`: the
 * window whose word on the system's theme is taken: Chrome tells every picture-in-picture window that it is dark. */
export function dress(doc, page) {
  const system = page.matchMedia('(prefers-color-scheme: light)');
  let chosen = null;
  const draw = () => { doc.documentElement.dataset.theme = chosen ?? (system.matches ? 'light' : 'dark'); };
  draw();
  system.addEventListener('change', draw);
  doc.defaultView.addEventListener('pagehide', () => system.removeEventListener('change', draw));
  return theme => {
    chosen = theme ?? null;
    draw();
  };
}
