# Photos of meals

25 December 2026. The owner: "when I log something with the AI camera in the app, the food gets logged, but there is no image that is being shown. If I want to see later what exactly have I tracked." Built the same day: the photo stays on the phone. In the account it is the third step, after Google sign-in.

## What it does

- A meal added from a photo (camera or gallery) keeps it. A described meal has none, and nothing stands in its place.
- On Today and in the lists by day (food log, Macros, Nutrients) the photo stands small before its row, once for a meal of several foods. A tap opens it large (`src/views/mealphoto.ts`) with what the meal gave, Edit, and Delete photo. Closing it leads back to the list it was opened from.
- Deleting the meal deletes the photo, half a minute later, so that Undo still finds it. Delete photo takes it away wherever the meal was copied to, and the foods stay.
- A meal is logged whatever becomes of its photo. Without room (less than 50 MB left) or with a store that fails, the photo is taken out of the foods again and a message says so.

## How it is kept (`src/photos.ts`)

- The food log holds only the photo's name, `Entry.pic`, the same on every food of the meal and on its copies. The name is made by `uid()`; `cleanEntry()` lets no other in, because it becomes the name of a file.
- The photo is kept apart from the log, so nothing that goes wrong with one can touch the other. **On the website** in a database of its own, `cutto90-photos`. **In the Android app** as files in `photos/`.
- Files on Android because of Google's own backup of the app: over 25 MB it is not made at all, and nobody is told. A few months of photos would have ended it for the food log too. `res/xml/backup.xml` (Android 12 on) and `backup_old.xml` leave that folder out and nothing else. From phone to phone directly the photos go along.
- Two sizes: the short side 144 px for lists, the long side 720 px for looking. About 80 KB together, 80 MB a year at three a day. Drawn on a canvas, so no place, time or phone is left in the file.
- What no meal has any more goes at the next start (`tidyPhotos()`), never a photo of the last ten minutes, which another window may be logging.

## Not in it

- The backup file and the account. Settings says so as soon as there is a photo, and the privacy policy does.
- Adding a photo to a meal that was typed or searched, and a photo of a label taken for one food of a meal.

## Next: in the account

A private bucket in Supabase Storage, a folder for each account, only its owner can read or write there (row-level security on `storage.objects`), the same names. The free plan holds 1 GB, Pro 100 GB. It needs its own switch or a sentence in the sign-in sheet, the policy, the data safety answers (Photos) and the deletion page, and a limit for each account.
