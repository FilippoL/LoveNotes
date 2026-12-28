# Firebase setup

Stay on the free Spark plan. Do not add a billing account.

1. Create a project in the [Firebase console](https://console.firebase.google.com/).
2. Authentication, Sign-in method: enable Email/Password.
3. Firestore Database: create in production mode, in a region near your users.
4. Project settings, Your apps: add a **Web** app and copy its config into `.env`
   (see `.env.example`).
5. Deploy the rules:

   ```bash
   npx firebase login
   npx firebase deploy --only firestore --project <project-id>
   ```

Deploy by hand after every rules change, after `npm run test:rules` passes.

Free limits to watch: 50,000 reads and 20,000 writes per day, and about 1 GiB of
storage in total. A full-length voice note is about 320 KB.
