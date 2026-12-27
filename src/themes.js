import { Sun, Moon, DraftingCompass, Landmark, TreePine } from 'lucide-react';

// The themes. Colours live in index.html, small pictures in public/theme-<id>.webp, allowed ids also in api/portal.mjs (setTheme).
export const THEMES = [
  { id: 'light', name: 'Light', note: 'Bright, like paper', Icon: Sun },
  { id: 'dark', name: 'Dark', note: 'Calm and dark', Icon: Moon },
  { id: 'engineer', name: 'Engineering', note: 'A robot reads: data, AI, robotics, software, security', Icon: DraftingCompass },
  { id: 'khmer', name: 'Khmer', note: 'Sunrise at Angkor Wat, red and gold', Icon: Landmark },
  { id: 'christmas', name: 'Christmas', note: 'A snowy tree, lights and presents', Icon: TreePine },
];
