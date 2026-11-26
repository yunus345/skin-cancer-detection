// Ayarlar yalnızca tarayıcıda (localStorage, api.md "Ayarlar"). Ayarlar ekranı adım 3e'de; burada okuma + varsayılanlar.

import { useState } from 'react';
import type { Mode } from './api';

export type Settings = {
  default_mode: Mode;
  gradcam_on_start: boolean;
  gradcam_opacity: number; // 0-1
  uncertain_warning: boolean;
  auto_summary: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  default_mode: 'normal',
  gradcam_on_start: true, // Figma Ayarlar 17:1045: açık
  gradcam_opacity: 0.6,
  uncertain_warning: true,
  auto_summary: true,
};

const KEY = 'derma-analiz:ayarlar';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS; // depolama kapalıysa ya da bozuk değer varsa varsayılanlar
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* depolama yoksa ayar yalnızca bu oturumda geçerli */
  }
}

export function useSettings(): Settings {
  const [settings] = useState(loadSettings);
  return settings;
}
