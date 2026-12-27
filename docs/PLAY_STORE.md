# Getting Cals and Reps onto Google Play: what only you can do

In this order. Everything Claude can do for the first upload is done or needs one of these first. The full list with every test is in `docs/RELEASE_CHECKLIST.md`.

## This week

1. **Send the letter below** to the makers of the Indian dish data, as a courtesy. It is worth one e-mail, but the launch does not wait for the answer (looked up again on 27 December 2026): their paper is under CC BY 4.0, which allows use in an app, a paid one too, with credit; it says that all files are “publicly and freely available” and that “the private and third sectors” can use the databank. Only the data files themselves carry no licence text, and that is what the letter asks about. The credit under Settings, About is what the licence asks for: never take it out, and never say that the numbers are our own or made by AI.
2. **Make a Google Play developer account** at play.google.com/console: US$25 once, and proof of who you are (a few days). Personal account.
3. **Make the upload key** on your PC and put the four secrets into GitHub: `docs/ANDROID.md`, step by step. From then on every push to main makes a file that Google Play takes.
4. **Ask 15 to 20 people with Android phones** whether they will test. Google wants 12 of them for 14 days in a row before the app may go public. This is the longest wait of all.

## Once the account is there

5. Tell Claude the two SHA-1 numbers from Play Console (App integrity), or put them into Google Cloud as two more Android clients. Without them nobody who installs from the store can sign in.
6. **Upload** the file to a closed test, with the texts of `docs/STORE_LISTING.md` and the pictures of `docs/store/`.
7. **Answer Google's forms**: privacy, data safety, health apps, content rating, target audience 18 and over. The answers are written down in `docs/STORE_LISTING.md`.
8. **Supabase Pro** (US$25 a month): the app and the privacy policy promise that backups of a deleted account are gone within 7 days, which only that plan does. Free projects are also put to sleep when nobody uses them for a week.
9. In Sentry, accept the Data Processing Addendum (Organization settings, Legal and compliance).

## On your own phone, half an hour

10. Sign in with Google in the test app, log something, then sign in on a second phone and see it there.
11. Put the widget on the home screen, connect your steps, scan the barcode of a packet.

## Later, before any money is asked for

12. Vercel's free plan is for things that earn nothing. Before the paid tier: Vercel Pro or another host.
13. An own web address. Then Google's sign-in page can say "Cals and Reps" in place of a long technical address.

## The letter

To: awasthi@anuvaad.org.in (the contact on anuvaad.org.in/indian-nutrient-databank)

Subject: The Indian Nutrient Databank in a free app

> Dear Ananya Awasthi and team,
>
> I make Cals and Reps, a free Android app for people in India who want to log what they eat (https://calsandreps.vercel.app). For its Indian dishes it uses values from the Indian Nutrient Databank (Vijayakumar, Dubasi, Awasthi and Jaacks, 2024), which your paper calls open access and which is published under CC BY 4.0. I found no licence with the data files themselves, so I would like to make sure that the same licence is meant for them.
>
> Is it all right with you that the app uses the recipe names and their nutrient values? The app names the databank and its authors under Settings, About, and says on each dish that its numbers are an estimate of a standard recipe. The app is free. A paid extra for AI logging may come later; the dishes would stay free.
>
> We changed three things: deep-fried dishes count only the oil they take up, two dishes weighed with their cooking water are left out, and five that named no water got the water of a sister recipe.
>
> If you would like other words for the credit, or have conditions, please tell me and I will follow them.
>
> Kind regards,
