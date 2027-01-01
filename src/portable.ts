/** The game as something that is on the device: opens without a network, sits on the home screen, says when there is a newer one. */
type Prompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
const nav = navigator as Navigator & { standalone?: boolean; connection?: { saveData?: boolean } };

export const portable = {
  /** Every place in the game can be reached without a network. */
  stocked: false,
  /** A newer version lies ready. */
  fresh: null as ServiceWorker | null,
  onchange: () => {},
  ask: null as Prompt | null,
  /** Opened from the home screen, not in a browser's window. */
  get home() {
    return nav.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  },
  /** Apple's browsers do not offer to install anything; the player has to be told where the button is. */
  get apple() {
    if (self !== top) return false; // inside another page, that button would install the other page
    return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  },
  async install() {
    const p = portable.ask;
    if (!p) return;
    await p.prompt();
    if ((await p.userChoice).outcome === 'accepted') portable.ask = null;
    portable.onchange();
  },
  /** Put the newer version in place and open it. */
  renew() {
    nav.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    portable.fresh?.postMessage({ go: true });
  },
  /** Ask the browser not to clear the saves when it wants room. Some ask the player, so wait until there is something to keep. */
  hold() {
    void nav.storage?.persist?.().catch(() => {});
  },
  async start(small: boolean) {
    addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      portable.ask = e as Prompt;
      portable.onchange();
    });
    if (!import.meta.env.PROD || !nav.serviceWorker) return;
    try {
      const r = await nav.serviceWorker.register('./sw.js', { scope: './' });
      const waits = () => {
        // (without a controller this is the first visit, not a newer version)
        if (!r.waiting || !nav.serviceWorker.controller) return;
        portable.fresh = r.waiting;
        portable.onchange();
      };
      waits();
      r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', waits));
      document.addEventListener('visibilitychange', () => !document.hidden && void r.update().catch(() => {}));
      nav.serviceWorker.addEventListener('message', e => {
        if (!(e.data as { stocked?: boolean })?.stocked) return;
        portable.stocked = true;
        portable.onchange();
      });
      const w = await nav.serviceWorker.ready,
        size = small ? 'small' : 'large';
      w.active?.postMessage({ models: size }); // it cannot start without them
      if (!nav.connection?.saveData) setTimeout(() => w.active?.postMessage({ stock: size }), 15e3); // after the game itself has what it needs
    } catch (e) {
      console.info('not kept for playing offline:', (e as Error).message);
    }
  },
};
