import { findScene } from '../data/scenes.js';
import { sceneIdFromHash } from '../lib/routes.js';
import { renderChat } from './chat-screen.js';
import { renderPicker } from './picker.js';

/** Shows the screen for the current hash (see `src/lib/routes.ts`) and follows hash changes. */
export function startApp(root: HTMLElement): void {
  let close: (() => void) | null = null;

  function show(): void {
    close?.();
    close = null;
    const id = sceneIdFromHash(location.hash);
    const scene = id ? findScene(id) : undefined;
    if (scene) {
      document.title = `${scene.title} — salvē`;
      close = renderChat(root, scene);
    } else {
      document.title = 'salvē — chat in Latin';
      renderPicker(root);
    }
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', show);
  show();
}
