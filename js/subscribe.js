// Email sign-up form in the footer. Addresses go to the `subscribers` table (backend/subscribers.sql). Nobody can read them from the site.
import { explain } from './backend.js';
import { h } from './dom.js';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const Subscribe = (api) => {
  const input = h('input', { type: 'email', maxlength: 254, autocomplete: 'email', placeholder: 'your@email.com', 'aria-label': 'Email address', required: true });
  const button = h('button', { class: 'button', type: 'submit' }, 'Subscribe');
  const status = h('p', { class: 'note', 'aria-live': 'polite' });
  const form = h('form', { class: 'signup', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const email = input.value.trim().toLowerCase();
    status.textContent = '';
    if (!EMAIL.test(email) || email.length > 254) { status.textContent = 'That email address does not look right.'; return; }
    button.disabled = true;
    try {
      const added = await api.subscribe(email);
      if (added) input.value = '';
      status.textContent = added ? "Thanks. You're on the list." : "You're already on the list.";
    } catch (err) { status.textContent = explain(err); }
    finally { button.disabled = false; }
  } },
  h('p', { class: 'note' }, 'Get an email when something new is posted.'),
  input, button, status);
  return form;
};
