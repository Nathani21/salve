import { findScene } from '../data/scenes.js';
import { renderChat } from './chat-screen.js';
import { renderPicker } from './picker.js';

/**
 * Hash routes, so each screen has a link and Back works with no router:
 *   #/               the scene list
 *   #/scene/<id>     a scene's chat
 */
export function sceneIdFromHash(hash: string): string | null {
  const match = /^#\/scene\/([a-z]+(?:-[a-z]+)*)$/.exec(hash);
  return match ? match[1]! : null;
}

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
