# Likes and comments

They are stored in a free Google Firebase project. No card is needed. Visitors don't make accounts: the first like or comment gives their browser a random id.

Free limits per day: 50,000 reads and 20,000 writes. One visit to an entry costs a few reads. If a limit is ever reached, likes and comments pause until the next day; the rest of the site keeps working.

## Set it up once

Run these inside this folder. Replace `PROJECT` with an id nobody else uses, such as `my-site-4821`.

1. Sign in with Google (a browser window opens):
   ```
   npx firebase-tools login
   ```
2. Make the project, the database and the web app:
   ```
   npx firebase-tools projects:create PROJECT
   npx firebase-tools firestore:databases:create "(default)" --location asia-south1 --project PROJECT
   npx firebase-tools apps:create WEB site --project PROJECT
   ```
3. Send the rules and switch sign-in on:
   ```
   npx firebase-tools deploy --only firestore,auth --project PROJECT
   ```
4. Make your own account, so your comments get the Author badge and you can delete anyone's. Open https://console.firebase.google.com, choose the project, then Authentication > Users > Add user. Copy the "User UID" it shows and put it in two places:
   - `OWNER_UID` in `js/config.js`
   - in place of `OWNER_UID` in `firestore.rules`, then run step 3 again
5. Show the two public values and put them in `FIREBASE` in `js/config.js`:
   ```
   npx firebase-tools apps:sdkconfig WEB --project PROJECT
   ```
   `projectId` and `apiKey` are safe to publish. They only say which project to talk to; `firestore.rules` decides what is allowed.
6. Push the site. To sign in as yourself, open `#/write` and use the form at the bottom.

## What the rules allow

- Anyone can read counts and comments.
- One like per visitor per entry. The counter only moves together with a real like.
- Ten comments per visitor per entry: name up to 40 characters, text up to 1000, no editing.
- A visitor can delete their own comments. The owner can delete any.

## Switch it off

Empty `projectId` in `js/config.js` and push. The buttons and comments disappear; nothing is deleted.
