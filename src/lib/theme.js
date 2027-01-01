// The class on <html> is the single source of truth. index.html stamps it before
// first paint, so reading it back (rather than storage) can never disagree with
// what is on screen.
const KEY = 'fc-theme';

export const getTheme = () =>
    (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export const applyTheme = (theme) => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    try {
        localStorage.setItem(KEY, theme);
    } catch {
        // private browsing — the class still applies for this session
    }
};
