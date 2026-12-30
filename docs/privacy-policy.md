# Cals and Reps privacy policy

Last updated: 30 December 2026

Cals and Reps is a fitness and nutrition tracker. It is built so that your information is yours.
{no accounts}
It stays on your device.
{accounts}
You sign in with Google to use it. What you log is stored on your device, and a copy is kept in your account.
{end}

## What the app stores

{no accounts}
Your profile (sex, age, height, weights), daily targets, food log, custom foods, workout log, weigh-ins and body measurements are stored **only on your device**, in your browser's or app's local storage. There are no accounts and no advertising. The developer runs no server that receives this data.
{accounts}
Your profile (sex, age, height, weights), daily targets, food log, custom foods, workout log, weigh-ins and body measurements are stored on your device, in your browser's or app's local storage. A copy is kept in your account (see Your account), and nowhere else by us. There is no advertising.
{end}

Your phone's own backup can hold a copy too. If backup is switched on in Android's settings, Android may save the app's data in your own Google Drive, and an iPhone may include it in its iCloud backup. You control that copy in your phone's settings. We can't see it. In the Android app, the photos of your meals are left out of it.

**Photos of meals.** When you log a meal from a photo with AI food logging, the app keeps a small copy of that photo with the meal, only on this device, so that you can look at it later. It holds the picture and nothing else, not where or when it was taken. It is not part of a backup you save. Delete a photo by itself, or with its meal: it goes within a minute, or the next time the app is opened. If the meal is one of your favourites, its photo stays until you remove the favourite too. You can switch this off in Settings, and delete the photos kept so far.

{accounts}
## Your account

You need an account to start using the app, and signing in with Google is the only way to make one. A copy of your data is kept in it, so that you still have it if you lose your phone and can use it on another one. If you started before 28 December 2026 without an account, your log stays on your phone only, until you sign in.

- **From Google:** your name, your email address, a link to your profile picture, and the number Google uses for your account. We never see your Google password.
- **From the app:** your profile (sex, age, height, weights, how active you are, how you eat and which foods you leave out), daily targets and settings, food log, own foods, recipes and favourites, water and steps, weigh-ins, body measurements, finished workouts, your notes on exercises and training plan. If you used an earlier version, its meal plan and shopping list too. Steps, weigh-ins and workouts include those read from Health Connect, if you connected it.
- **From the connection:** when you signed in, your IP address, and the kind of browser or phone, as sign-in systems note to keep accounts safe. The server's logs hold the same about each request, for a short time.
- **Where it is kept:** in a database in Mumbai, India, run for us by Supabase. It travels there over an encrypted connection.
- **What it is for:** to keep your copy, to bring it to the phones you sign in on, and to turn on AI food logging with a number of free uses a day for each account. It is not used for advertising and is not sold.
- **Who can see it:** the server gives your data only to someone signed in to your account. The developer runs the database and can reach it too, and does so only to keep it working, to answer a request from you, or where the law requires it.
- **How long:** for as long as you have the account. Food logs older than about 13 months are taken off your phone to save space and stay in the account.
- **On an iPhone:** while you are signed in, in the browser, the website keeps a one-time code in a cookie, so that the app you add to your Home Screen can sign you in as well. The code says nothing about you, is good for one use, and ends after a day. It is the only cookie the website sets.
- **What stays on your phone:** the photos of your meals. They are not copied to your account.
- **How to stop:** Signing out in Settings stops the copying, leaves the account as it is and removes your data from that phone. The photos of your meals, which are in no account, stay on it for 30 days in case you sign in again; the app does not show them until then. If another person signs in on a phone that still has your log, the app asks whose it is. Choosing their own takes yours off the phone; anything your account does not have yet waits there, not shown, until you sign in again or somebody deletes all data on that phone. Deleting the account removes it and everything in it. You can do that in the app (Settings, Back up and sync, Delete account) or on the web page [Delete your account](https://calsandreps.vercel.app/delete-account.html). It is gone from the server at once and from its backups within 7 days. What is on your phone stays there until you delete it too.

You can see and correct your data in the app at any time, and save all of it as a file (Settings, Your data, Save backup). For anything else, write to us at the address under Contact. If you are in India and are not satisfied with our answer, you can complain to the Data Protection Board of India.
{end}

## Anonymous usage statistics

On the website, page views are counted with Vercel Web Analytics, so the developer can see how many people use each screen. The count uses no cookies, collects no personal identifiers, and sends only the screen name (for example "today" or "train"), the page address, the referring site, and the browser, operating system, device type and country derived from the request. None of your food, weight or workout data is ever part of it. The Android app sends no page views. This has nothing to do with error reports, which are off unless you turn them on.

**Counts of what happens in the app.** So that we can see where people get stuck, the website and the Android app add to a few numbers on our own server, which Supabase runs for us. Each number is one total for a day, a thing that happened and a kind of app (website, Android app or test app):

- which steps of setting up were reached, and whether it was finished
{accounts}
- a sign-in that did not work, somebody coming back to their account on a new phone, and AI logging or syncing that failed
{end}
- a first food and how it was logged (search, AI, a saved meal, typed calories or one of the app's dishes), a first workout, and whether the app is still used after 7 and after 30 days
- a food search with no result

Nothing says who it was: no name, email address or number that stands for you or your phone, no food, weight or workout, and not what you searched. Your phone remembers what it has counted, so that each thing is counted once. Like any server, ours notes the IP address of a request in its logs for a short time. Turn the counting off at any time in Settings, App and reminders, Count how the app is used.

**Foods you ask for.** When a search finds nothing, you can tap Tell us about this food. Only the words you typed are sent to our server, without anything that says who you are, and only when you tap. We use them to decide which foods to add.

**Feedback.** Send feedback, in Settings, opens your mail app with our address and the app's version filled in. Nothing is sent unless you send the mail, and like any mail it shows us your email address.

## Error reports

Error reports are off unless you turn them on. You are asked when you set up the app, or once later if you were never asked. The answer counts only for the phone or browser you give it on. While reports are on and something in the app fails, the app sends one to Sentry (sentry.io), a company that collects them for us, so that the developer can find and fix the mistake. That includes faults you may not notice, such as a save that your phone refused, or a number that cannot be right, like a total that is not the sum of its foods. The report then says only what kind of fault it is, never the number. While they are off, nothing is sent to Sentry, and the app works the same.

- **What a report holds:** what kind of error it was, and its message, cleaned so that nothing you typed or logged is left in it. The place in the app's own code. The names of the last ten screens at most, ending with the one you were on (for example "today" or "train"). The exact version of the app, and whether it is the Android app or the website. The main version number of your browser or Android WebView, and of Android or iOS. Whether you were online, and the time.
- **What it never holds:** your food, your searches, your weight or body measurements, your targets, steps or workouts, anything you typed, your name or email address, or any number that stands for you or your phone.
- **Your IP address:** like any server, Sentry's receives your IP address with the report. It is set to keep neither the address nor the place it points to.
- **Where and for how long:** a report travels over an encrypted connection to Sentry's servers in the United States. Sentry deletes it after 90 days at most, and its backup copies within 14 days after that.
- **Without a connection:** at most five reports wait on your phone, for up to 14 days, and are sent when there is one.
- **How to stop:** turn off Send error reports in Settings at any time. Reports that are still waiting are deleted then. Reports already sent don't say whose they are, so nobody can pick out yours, and they are deleted with the others.

## AI food logging

AI food logging is optional and only runs when you use it. When you describe a meal or take a photo for it, the text you typed or the photo is sent over an encrypted connection to the app's server (Supabase), which passes it to an outside AI service to work out the foods and their nutrition. Your name, email, weight, profile and food log are never sent to that service. The server does not keep your text or photo (a small copy of the photo stays on your device, see What the app stores); it keeps only a count of how many AI logs were used on a day, to apply the daily limit. That service's own privacy policy applies to the text or photo it receives.

For a packaged food with a brand, the server also looks for the product's nutrition panel. It first sends the product's name and brand to Open Food Facts (openfoodfacts.org), and nothing else. If the product is not there, the AI service may search the web for it, using the food's name, the words you typed and the country your request came from. The server works out the country from the connection, only to find the product as it is sold there, and does not keep it. Open Food Facts and the websites see a request from the server or from the AI service, not from your phone. The check screen names the website the numbers came from and links to it.

{accounts}
AI food logging is on for everyone who is signed in. Our server sees which account is asking, so that it can count its logs. The AI service, Open Food Facts and the websites are never told.

{end}
Nothing is saved to your log until you check it and tap Add or Save.

## Requests the app makes to other services

{accounts}
- **Signing in.** Google handles the sign-in and knows that you signed in to this app. Google's privacy policy applies to that. Requests to your account go to Supabase, which, like any host, receives your IP address.
{end}
- **Hosting.** The app is hosted on Vercel, which serves the app files and the food database. Like any web host, Vercel receives standard request information such as your IP address to deliver the files.
- **Barcode lookups.** When you scan or type a barcode, the barcode number is sent to Open Food Facts (openfoodfacts.org) to fetch the product's nutrition. Nothing else is sent. Open Food Facts' own privacy policy applies to that request.
- **Technique videos.** When you tap a video, it is loaded from YouTube in privacy-enhanced mode (youtube-nocookie.com). YouTube's privacy policy applies to playback. In the Android app the video player opens through a small page on the app's website (calsandreps.vercel.app), so Vercel also receives that request, with the video's id and standard request information such as your IP address.

## Camera

The camera is used only while you scan a barcode or take a photo for AI food logging, and only after you allow it. Barcode images are read on your device and never saved or sent anywhere. A photo for AI food logging is sent as described under AI food logging. Once you add the meal, a small copy is kept with it on your device, unless you switched that off; otherwise the app keeps nothing of it.

## Health Connect

If you connect Health Connect on Android, the app reads from it what you allow, of these five and nothing else:

- **Steps:** your count for each day, shown against your daily goal.
- **Weight:** to fill in the days on which you did not log a weigh-in yourself.
- **Workouts:** walks, runs and sports of 10 minutes or more that a watch or another app recorded, shown in your list of workouts.
- **Distance and calories burned:** shown with each of those workouts. They do not change your calorie target.

The first time, it reads the last 30 days. It never writes to Health Connect.
{no accounts}
What it read is kept with the rest of your data on your device and is not sent to us.
{accounts}
What it read is kept with the rest of your data on your device. If you sign in, it is part of the copy in your account. It is used only to show it to you, never for advertising, and never given to anybody else.
{end}
You choose what the app may read in Health Connect, and can stop it at any time in the app (Settings, Health Connect) or there.

## Notifications

Reminders (weigh-in, food log, gym days) are off unless you turn them on in Settings. They are scheduled on your phone by the app itself; nothing is sent to a server to deliver them.

## Your control

- **Back up:** Settings, Your data, Save backup (in some browsers it reads Download backup) saves a copy of your data as a file you control. In the Android app and on an iPhone you choose where it goes, such as Google Drive or your phone's Files.
- **Export:** Settings, Your data, Export food log saves your food log as a CSV file you control.
- **Delete:** Settings, Your data, Delete all my data erases everything the app has stored on the device. Uninstalling the app or clearing site data also removes it.
{accounts}
- **Signed in:** Delete all my data also empties your account and your other phones. Uninstalling does not. To remove the account itself, use Settings, Back up and sync, Delete account, or the web page above.
{end}

## Health information

Cals and Reps provides general fitness and wellness information. It is not a medical device and does not provide medical advice, diagnosis or treatment. Talk to a qualified health professional before starting a diet or training program, especially if you are pregnant, have a medical condition, or have a history of disordered eating.

## Children

Cals and Reps is intended for adults aged 18 and over.

## Changes

If this policy changes, the new version will be published at this address with a new date.

## Contact

Questions about this policy, or about your data, can be sent to the developer at [tejesht08@gmail.com](mailto:tejesht08@gmail.com).
