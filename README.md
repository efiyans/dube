# ዱቤ መዝገብ (shop credit book)

## 1. Firebase
1. Create a project, then add a Web app. Copy its values into `firebase-config.js`.
2. Authentication > Sign-in method > enable Email/Password.
3. Create a Firestore database (production mode).
4. Firestore > Rules: paste `firestore.rules` and Publish.

## 2. GitHub Pages
1. Create a public repository and upload all these files to its root.
2. Settings > Pages > Deploy from a branch > main, / (root).
3. In Firebase > Authentication > Settings > Authorized domains, add `yourname.github.io`.

## 3. Make it an app
- Quick: open the link in Chrome on Android > menu > Add to Home screen / Install app.
- APK: enter the link at https://www.pwabuilder.com and package for Android.

## Test before giving it to a shop
Add a customer, add credit and a payment, check the balance, send a reminder,
then repeat in airplane mode and reconnect.
