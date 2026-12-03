/**
 * Remove macrons (ā ē ī ō ū ȳ and their capitals), keeping every other character.
 * Used to accept typed answers without macrons ("amicus" for "amīcus").
 */
export function stripMacrons(text: string): string {
  return text.normalize('NFD').replace(/\u0304/g, '').normalize('NFC');
}