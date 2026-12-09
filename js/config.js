// Site configuration. Content lives in the separate my-content repository.
export const NAME = 'Rohit Karki';
export const GITHUB = 'https://github.com/rohvynx7';
const REMOTE = 'https://raw.githubusercontent.com/rohvynx7/my-content/main';
// Local preview only: on localhost, ?content=/my-content reads content from a local folder.
const local = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('content');
export const CONTENT_BASE = local || REMOTE;

// Section order, labels and exact empty-state messages.
export const SECTIONS = [
  { id: 'devlogs',  label: 'DevLogs',  empty: 'Nothing logged today.' },
  { id: 'projects', label: 'Projects', empty: "Check back when I've got something worth showing." },
  { id: 'renders',  label: 'Renders',  empty: 'Still rendering...' },
  { id: 'research', label: 'Research', empty: 'No research published here yet!' },
  { id: 'writings', label: 'Writings', empty: "Maybe I'm still thinking." },
];

// Links in entries that fill with ink on hover: hostname -> colour ('fg' = the page's text colour).
export const LINK_INKS = { 'roblox.com': '#00a2ff', 'x.com': 'fg', 't3.gg': '#f9a8d4' };
