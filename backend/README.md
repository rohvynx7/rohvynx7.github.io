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

# Emails to subscribers

The footer has a sign-up form. Addresses go into the `subscribers` table. When you publish a **new** entry on the Write page (edits don't send), the box "Email subscribers" next to Publish emails everyone on the list. Each email has an unsubscribe link that removes the address. Only the author can send; the check happens in the function.

Free limits: Brevo's free plan allows 300 emails a day.

## Set it up once

1. Supabase > SQL Editor > New query: paste all of `subscribers.sql`, Run. Safe to run again (it adds the unsubscribe token).
2. Make a free account at https://www.brevo.com. In Brevo, open Senders (under Senders, Domains & Dedicated IPs; the menu name may differ) and add the email address you want the mail to come from. Click the verification link Brevo sends to that address. No domain is needed.
3. In Brevo, open SMTP & API > API Keys, make a key, copy it.
4. Supabase > Edge Functions > Secrets: add `BREVO_API_KEY` (the key from step 3) and `SENDER_EMAIL` (the verified address). Optional: `SENDER_NAME` (default: Rohit Karki).
5. Supabase > Edge Functions > Deploy a new function. Name it `notify-subscribers`, paste the whole of `notify-subscribers.js`, switch **Enforce JWT verification** OFF, Deploy.
6. On the Write page, sign in with the form at the bottom. The "Email subscribers" box then appears for new entries.

If the emails don't go out, the Write page says why. The entry is still published.
