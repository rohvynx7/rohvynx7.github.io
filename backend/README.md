# Likes and comments

They are stored in a free Supabase project. No card is needed. Visitors don't make accounts: the first like or comment gives their browser a random anonymous id.

The free plan pauses a project after a week with no activity; open the dashboard and press Restore. Likes and comments are the only thing affected.

## Set it up once

1. Sign in at https://supabase.com and make a new project (any name, pick the nearest region). Wait for it to finish starting.
2. Authentication > Sign In / Providers: switch **Allow anonymous sign-ins** on. Email sign-in stays on.
3. SQL Editor > New query: paste all of `supabase.sql`, Run.
4. Make your own account, so your comments get the Author badge and you can delete anyone's: Authentication > Users > Add user (email + password, tick auto-confirm). Copy its User UID and put it in two places:
   - `OWNER_UID` in `js/config.js`
   - in place of the all-zero id in `is_owner()` in `supabase.sql`, then run the SQL again
5. Project Settings > API: copy the Project URL and the `anon` public key into `SUPABASE` in `js/config.js`. Both are safe to publish; the row rules in `supabase.sql` decide what is allowed. Never publish the `service_role` key.
6. Push the site. To sign in as yourself, open `#/write` and use the form at the bottom.

## What the rules allow

- Anyone can read counts and comments.
- One like per visitor per entry.
- Ten comments per visitor per entry: name up to 40 characters, text up to 1000, no editing.
- A visitor can delete their own comments. The owner can delete any.

## Switch it off

Empty `url` in `js/config.js` and push. The buttons and comments disappear; nothing is deleted.
