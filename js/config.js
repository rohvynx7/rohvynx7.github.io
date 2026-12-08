// Site configuration. Content lives in the separate my-content repository.
export const NAME = 'Rohit Karki';
export const GITHUB = 'https://github.com/rohvynx7';
export const CONTENT_BASE = 'https://raw.githubusercontent.com/rohvynx7/my-content/main';

// Section order, labels and exact empty-state messages.
export const SECTIONS = [
  { id: 'devlogs',  label: 'DevLogs',  empty: 'Nothing logged today.' },
  { id: 'projects', label: 'Projects', empty: "Check back when I've got something worth showing." },
  { id: 'renders',  label: 'Renders',  empty: 'Still rendering...' },
  { id: 'research', label: 'Research', empty: 'No research published here yet!' },
  { id: 'writings', label: 'Writings', empty: "Maybe I'm still thinking." },
];
