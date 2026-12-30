import { Sun, Moon, DraftingCompass, Landmark, TreePine, Ghost } from 'lucide-react';

// The themes. Colours live in index.html, small pictures in public/theme-<id>.webp, allowed ids also in api/portal.mjs (setTheme).
export const THEMES = [
  { id: 'light', name: 'Light', note: 'Bright, like paper', Icon: Sun },
  { id: 'dark', name: 'Dark', note: 'Calm and dark', Icon: Moon },
  { id: 'engineer', name: 'Engineering', note: 'A robot reads: data, AI, robotics, software, security', Icon: DraftingCompass },
  { id: 'khmer', name: 'Khmer', note: 'Sunrise at Angkor Wat, red and gold', Icon: Landmark },
  { id: 'halloween', name: 'Halloween', note: 'A pumpkin with a witch hat, a cat and the moon', Icon: Ghost },
  { id: 'christmas', name: 'Christmas', note: 'A snowy tree, lights and presents', Icon: TreePine },
];

// Pointing at a theme in the menu already loads its picture, letters and (Khmer) words, so the change looks finished at once.
const FONTS = { engineer: ['Barlow', 'Barlow Semi Condensed'], khmer: ['Marcellus', 'Alegreya Sans', 'Moul', 'Battambang'], halloween: ['Almendra', 'Nunito'], christmas: ['Berkshire Swash', 'Nunito'] };
const HERO = { engineer: 'hero-robot', khmer: 'hero-khmer', halloween: 'hero-halloween', christmas: 'hero-christmas' };
const done = new Set();
export function warmTheme(id) {
  if (!HERO[id] || done.has(id)) return;
  done.add(id);
  new Image().src = `/${HERO[id]}.webp`;
  FONTS[id].forEach((f) => ['400', '700'].forEach((w) => document.fonts?.load(`${w} 16px "${f}"`, id === 'khmer' ? 'Aក' : 'A').catch(() => {})));
  if (id === 'khmer') import('./khmer.js').catch(() => {});
}
