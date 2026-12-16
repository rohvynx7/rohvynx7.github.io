// Site configuration. Content lives in the separate my-content repository.
export const NAME = 'Rohit Karki';
export const GITHUB = 'https://github.com/rohvynx7';
export const CONTENT_REPO = { owner: 'rohvynx7', name: 'my-content', branch: 'main' };
const REMOTE = `https://raw.githubusercontent.com/${CONTENT_REPO.owner}/${CONTENT_REPO.name}/${CONTENT_REPO.branch}`;
// Local preview only: on localhost, ?content=/my-content reads content from a local folder.
export const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const local = IS_LOCAL && new URLSearchParams(location.search).get('content');
export const CONTENT_BASE = local || REMOTE;
// Backup copy for networks that block the address above (some Indian providers do). It can be up to a day behind.
export const CONTENT_MIRROR = local ? null : `https://cdn.jsdelivr.net/gh/${CONTENT_REPO.owner}/${CONTENT_REPO.name}@${CONTENT_REPO.branch}`;

// Likes and comments (setup: backend/README.md). These two values are public by design; backend/supabase.sql does the protecting.
// Left empty, likes and comments are hidden on the live site, and on localhost they are kept in this browser only.
export const SUPABASE = { url: 'https://jojxacgmzqsaixxvvyni.supabase.co', anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpvanhhY2dtenFzYWl4eHZ2eW5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczOTUyMDUsImV4cCI6MjExMjk3MTIwNX0.3d1VAvK-cRffyZ0qfintb-GlKQrXJq8XTgtdW00K6MU' };
// The site owner's user id: gets the "author" badge and may delete any comment.
export const OWNER_UID = 'a639247a-c7e9-407c-8d6e-bb5e0cb505b5';

// Section order, labels and exact empty-state messages. noun = what one entry is called.
// calendar: month of moons above the list. gallery: picture wall instead of rows.
export const SECTIONS = [
  { id: 'devlogs',  label: 'DevLogs',  noun: 'log',     empty: 'Nothing logged today.', calendar: true },
  { id: 'projects', label: 'Projects', noun: 'project', empty: "Check back when I've got something worth showing." },
  { id: 'renders',  label: 'Renders',  noun: 'render',  empty: 'Still rendering...', gallery: true },
  { id: 'research', label: 'Research', noun: 'paper',   empty: 'No research published here yet!' },
  { id: 'writings', label: 'Writings', noun: 'piece',   empty: "Maybe I'm still thinking." },
];

// Links in entries that fill with ink on hover: hostname -> colour ('fg' = the page's text colour).
export const LINK_INKS = { 'github.com': 'fg', 'roblox.com': '#00a2ff', 'x.com': 'fg', 't3.gg': '#f9a8d4', 'youtube.com': '#ff0033', 'instagram.com': '#ff0069' };
