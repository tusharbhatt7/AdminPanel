// The class on <html> is the single source of truth. index.html stamps it before
// first paint, so reading it back (rather than storage) can never disagree with
// what is on screen.
const KEY = 'fc-theme';

const THEME_COLOR = { light: '#ffffff', dark: '#16191f' };

export const getTheme = () =>
    (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export const applyTheme = (theme) => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
    try {
        localStorage.setItem(KEY, theme);
    } catch {
        // private browsing — the class still applies for this session
    }
};
