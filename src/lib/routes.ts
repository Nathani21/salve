/**
 * Hash routes, so each screen has a link and Back works with no router:
 *   #/               the scene list
 *   #/scene/<id>     a scene's chat
 */

/** The scene id in a `#/scene/<id>` hash, or null for any other hash (including malformed ids). */
export function sceneIdFromHash(hash: string): string | null {
  const match = /^#\/scene\/([a-z]+(?:-[a-z]+)*)$/.exec(hash);
  return match ? match[1]! : null;
}
