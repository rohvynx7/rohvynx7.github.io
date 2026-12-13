// Runs before the first paint (plain script, in <head>), so the saved theme never flashes. Default: dark.
try { document.documentElement.dataset.theme = localStorage.getItem('theme') || 'dark'; } catch { document.documentElement.dataset.theme = 'dark'; }
