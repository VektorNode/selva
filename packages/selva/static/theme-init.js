// Apply ModeWatcher's stored preference before the page paints.
{
	const root = document.documentElement;
	let mode;
	let theme;
	try {
		mode = localStorage.getItem('mode-watcher-mode');
		theme = localStorage.getItem('mode-watcher-theme');
	} catch {
		// Private or sandboxed embeds may block access to storage.
	}
	const dark =
		mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
	root.classList.add(dark ? 'dark' : 'light');
	root.style.colorScheme = dark ? 'dark' : 'light';
	if (theme) root.dataset.theme = theme;
}
