# Cals and Reps privacy policy

Last updated: 25 December 2026

Cals and Reps is a fitness and nutrition tracker. It is built so that your information stays on your device.
{accounts}
It works without an account. If you choose to sign in with Google, a copy of what you log is kept in your account.
{end}

## What the app stores

{no accounts}
Your profile (sex, age, height, weights), daily targets, food log, custom foods, meal plan, workout log, weigh-ins, body measurements and shopping list are stored **only on your device**, in your browser's or app's local storage. There are no accounts and no advertising. The developer runs no server that receives this data.
{accounts}
Your profile (sex, age, height, weights), daily targets, food log, custom foods, meal plan, workout log, weigh-ins, body measurements and shopping list are stored on your device, in your browser's or app's local storage. Unless you sign in, they are kept nowhere else by us. There is no advertising.
{end}

Your phone's own backup can hold a copy too. If backup is switched on in Android's settings, Android may save the app's data in your own Google Drive, and an iPhone may include it in its iCloud backup. You control that copy in your phone's settings. We can't see it.

{accounts}
## Your account

Signing in is optional. If you sign in with Google to back up and sync, a copy of your data is kept in your account, so that you still have it if you lose your phone and can use it on another one.

- **From Google:** your name, your email address, a link to your profile picture, and the number Google uses for your account. We never see your Google password.
- **From the app:** your profile (sex, age, height, weights, how active you are, how you eat and which foods you leave out), daily targets and settings, food log, own foods and recipes, meal plan, water and steps, weigh-ins, body measurements, finished workouts, training plan and shopping list. Steps include those read from Health Connect, if you connected it.
- **From the connection:** when you signed in, your IP address, and the kind of browser or phone, as sign-in systems note to keep accounts safe. The server's logs hold the same about each request, for a short time.
- **Where it is kept:** in a database in Mumbai, India, run for us by Supabase. It travels there over an encrypted connection.
- **What it is for:** only to keep your copy and to bring it to the phones you sign in on. It is not used for advertising and is not sold.
- **Who can see it:** the server gives your data only to someone signed in to your account. The developer runs the database and can reach it too, and does so only to keep it working, to answer a request from you, or where the law requires it.
- **How long:** for as long as you have the account. Food logs older than about 13 months are taken off your phone to save space and stay in the account.
- **How to stop:** Signing out in Settings stops the copying and leaves the account as it is. Deleting the account removes it and everything in it. You can do that in the app (Settings, Delete account) or on the web page [Delete your account](https://cut-to-90.vercel.app/delete-account.html). It is gone from the server at once and from its backups within 7 days. What is on your phone stays there until you delete it too.

You can see and correct your data in the app at any time, and save all of it as a file (Settings, Your data, Save backup). For anything else, write to us at the address under Contact. If you are in India and are not satisfied with our answer, you can complain to the Data Protection Board of India.
{end}

## Anonymous usage statistics

The hosted app counts page views with Vercel Web Analytics so the developer can see how many people use each screen. It uses no cookies, collects no personal identifiers, and sends only the screen name (for example "today" or "train"), the page address, the referring site, and the browser, operating system, device type and country derived from the request. None of your food, weight or workout data is ever part of it.

## Error reports

If you allow error reports (you are asked once when you set up the app, and they are off unless you turn them on), the app sends an error report when it crashes to Sentry (sentry.io, servers in the United States) so the developer can find and fix the bug. A report contains the error message with long numbers removed, the code location, the app version, the screen you were on (for example "#today"), and your browser or Android WebView version. It never contains your food log, weights, profile, typed text, name or email, and the app does not set a user identifier. You can switch them on or off at any time in Settings, Send error reports. Reports are kept by Sentry for up to 90 days.

## AI food logging

AI food logging is optional and only runs when you use it. When you describe a meal or take a photo for it, the text you typed or the photo is sent over an encrypted connection to the app's server (Supabase), which passes it to an outside AI service to work out the foods and their nutrition. Your name, email, weight, profile and food log are never sent to that service. The server does not keep your text or photo; it keeps only a count of how many AI logs were used on a day, to apply the daily limit. That service's own privacy policy applies to the text or photo it receives.

For a packaged food with a brand, the server also looks for the product's nutrition panel. It first sends the product's name and brand to Open Food Facts (openfoodfacts.org), and nothing else. If the product is not there, the AI service may search the web for it, using the food's name, the words you typed and the country your request came from. The server works out the country from the connection, only to find the product as it is sold there, and does not keep it. Open Food Facts and the websites see a request from the server or from the AI service, not from your phone. The check screen names the website the numbers came from and links to it.

{accounts}
If you are signed in, our server sees which account is asking, so that it can count its logs. The AI service, Open Food Facts and the websites are never told.

{end}
Nothing is saved to your log until you check it and tap Add.

## Requests the app makes to other services

{accounts}
- **Signing in.** Google handles the sign-in and knows that you signed in to this app. Google's privacy policy applies to that. Requests to your account go to Supabase, which, like any host, receives your IP address.
{end}
- **Hosting.** The app is hosted on Vercel, which serves the app files and the food database. Like any web host, Vercel receives standard request information such as your IP address to deliver the files.
- **Barcode lookups.** When you scan or type a barcode, the barcode number is sent to Open Food Facts (openfoodfacts.org) to fetch the product's nutrition. Nothing else is sent. Open Food Facts' own privacy policy applies to that request.
- **Technique videos.** When you tap a video, it is loaded from YouTube in privacy-enhanced mode (youtube-nocookie.com). YouTube's privacy policy applies to playback. In the Android app the video player opens through a small page on the app's website (cut-to-90.vercel.app), so Vercel also receives that request, with the video's id and standard request information such as your IP address.

## Camera

The camera is used only while you scan a barcode or take a photo for AI food logging, and only after you allow it. Barcode images are read on your device and never saved or sent anywhere. A photo for AI food logging is sent as described under AI food logging and is not saved by the app.

## Steps

{no accounts}
If you connect Health Connect on Android, the app reads your daily step count from it, and nothing else. It never writes to Health Connect. The counts are kept with the rest of your data on your device and are not sent to us. You can stop this at any time in the app's Steps screen, or remove the permission in Health Connect.
{accounts}
If you connect Health Connect on Android, the app reads your daily step count from it, and nothing else. It never writes to Health Connect. The counts are kept with the rest of your data on your device. If you sign in, they are part of the copy in your account, used only to show them to you, and never for advertising. You can stop this at any time in the app's Steps screen, or remove the permission in Health Connect.
{end}

## Notifications

Reminders (weigh-in, food log, gym days) are off unless you turn them on in Settings. They are scheduled on your phone by the app itself; nothing is sent to a server to deliver them.

## Your control

- **Back up:** Settings, Your data, Save backup (in some browsers it reads Download backup) saves a copy of your data as a file you control. In the Android app and on an iPhone you choose where it goes, such as Google Drive or your phone's Files.
- **Export:** Settings, Your data, Export food log saves your food log as a CSV file you control.
- **Delete:** Settings, Your data, Delete all my data erases everything the app has stored on the device. Uninstalling the app or clearing site data also removes it.
{accounts}
- **Signed in:** Delete all my data also empties your account and your other phones. Uninstalling does not. To remove the account itself, use Delete account in Settings or the web page above.
{end}

## Health information

Cals and Reps provides general fitness and wellness information. It is not a medical device and does not provide medical advice, diagnosis or treatment. Talk to a qualified health professional before starting a diet or training program, especially if you are pregnant, have a medical condition, or have a history of disordered eating.

## Children

Cals and Reps is intended for adults aged 18 and over.

## Changes

If this policy changes, the new version will be published at this address with a new date.

## Contact

Questions about this policy can be sent to the developer contact email shown on the app's Google Play store listing.
