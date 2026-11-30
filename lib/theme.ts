export type Theme = 'system' | 'light' | 'dark';

const preferenceKey = 'stillworth-theme';

export const themeInit = `try {
  const theme = localStorage.getItem('${preferenceKey}');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {}`;

export function currentTheme(): Theme {
  const theme = document.documentElement.dataset.theme;
  return theme === 'dark' || theme === 'light' ? theme : 'system';
}

export function updateThemeColor() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.body).backgroundColor);
}

export function setTheme(theme: Theme) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  updateThemeColor();
  try {
    localStorage.setItem(preferenceKey, theme);
  } catch {
    // The current theme still works if the browser blocks localStorage.
  }
}
