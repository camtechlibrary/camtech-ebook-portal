# CamTech Digital Library (E-Book Portal)

The CamTech library e-book site for students and staff: https://camtech-ebook-portal.vercel.app

- Front end: React 19 + Vite, Tailwind CSS (built at build time).
- Back end: one Vercel serverless function, `api/portal.mjs`, with Upstash Redis.
- `api/catalog.mjs` scans the Drive folder and Vercel keeps the list for 15 minutes, so new books reach readers within about 15-30 minutes (admins see them at once).
- Backup: Admin -> Analytics -> Download backup, or weekly with `apps-script/Backup.gs`. Put one back with `restore_backup.mjs`.
- Books: PDF and EPUB files in a Google Drive folder, read in the browser. Readers cannot download by themselves: they ask, and an admin approves (see File requests).
- Apps Script (Google): `apps-script/` holds copies of the scripts that import open-licence books and clean the Drive folder.

## Environment variables (Vercel -> Settings -> Environment Variables)
| Name | What it is |
|---|---|
| `AUTH_SECRET` | Long random text used to sign login tokens. |
| `BOOKCLUB_URL` | Optional. The Book Club Apps Script /exec link (same as SCRIPT_URL in camtech-bookclub config.js). Turns on "Import from the Book Club site". |
| `KOHA_KEY` | Optional. The key that `koha/koha-sync.py setup` shows. Lets the library computer send returned books. |
| `BOOKCLUB_KEY` | Optional. The Book Club organiser password (ADMIN_KEY in that Apps Script). |
| `CRON_SECRET` | Optional. Any long random text; lets Vercel run the Book Club import every evening (vercel.json crons). |
| `BACKUP_KEY` | Optional. A long random password for the weekly backup (`apps-script/Backup.gs`). |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_LIBRARY_CHAT` | Optional. The bot token and the id of the library's private group. Sends a message for each new file request. |
| `ADMIN_EMAILS` | Optional. Admin emails, comma-separated. If not set, the list at the top of `api/portal.mjs` is used. |
| `VITE_GDRIVE_API_KEY` | Google API key that reads the Drive library folder. It is public (it is in the site's JavaScript), so restrict it (see below). |
| `VITE_GDRIVE_FOLDER_ID` | The Drive library folder. |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth *Web* client ID: "Sign in with Google", email confirmation at registration, and Upload Books. |
| `GOOGLE_CLIENT_ID` | Optional. The server uses it to check Google sign-ins; if missing it uses `VITE_GOOGLE_CLIENT_ID`. |
| Redis vars | Added by Vercel when you connect Upstash for Redis. |

Local development: `npm install`, then `npm run dev`. `npm run dev` does not run `api/portal.mjs`; test the back end on Vercel (a preview deployment is fine).

## Accounts, sign-in and security
- **Students and staff.** At registration a person picks Student or Staff. Students have a class/cohort, staff have a department. Admins can change a person's type in Admin -> View.
- **Email is confirmed with Google.** Registration starts with "Sign up with Google" using the @camtech.edu.kh account. The Google OAuth client must list the site address under *Authorized JavaScript origins*.
- **Sign in** with Google or with the portal password. "Sign in with Google" also lets a person set a new password if they forgot it.
- **Older accounts** (made before email checks) show a "Confirm now" banner. If the real owner signs in with Google, the account is confirmed, every other session is signed out and they choose a new password.
- **Login limits:** 8 wrong passwords for one email, or 40 from one network, block sign-in for 15 minutes. A wrong password and an unknown email get the same message. New passwords need 8+ characters.
- **Sessions:** changing a password, an admin's temporary password and "Sign out on all devices" end every older session; a page with an ended session goes back to the sign-in page.
- **Errors:** the server returns a plain "Server error" message; details go to the Vercel function logs.
- **PDF safety:** pdf.js 4.10 with `isEvalSupported: false` (all PDF loading goes through `src/pdfjs.js`).
- **EPUB safety:** EPUB pages are shown in a frame where the book's own scripts cannot run; outside pictures and styles are not loaded.
- **Security headers** (`vercel.json`): the site cannot be shown inside other sites, no MIME sniffing, strict referrer, no camera/microphone/location.

### Restrict the Drive API key (Google Cloud console -> APIs & Services -> Credentials -> the key)
1. Application restrictions: **Websites**, add `https://camtech-ebook-portal.vercel.app/*` (and any custom domain).
2. API restrictions: **Restrict key** -> only **Google Drive API**.

Books must stay shared as "Anyone with the link" for the key to read them, so a person who has a file's Drive link can still download it outside the portal. The portal itself gives a file only after an admin approves the request.

## Catalog
- The catalog is read from Google Drive each time someone signs in: 8 folders at a time, with automatic retry if Google asks to slow down. The last catalog is kept in the browser, so the library appears at once and is refreshed in the background ("Checking Google Drive for new books…").
- Only PDF and EPUB files are listed. Other files (Word, images…) are listed for admins in Drive Sync as "Skipped file".
- Folders whose name starts with **Not books** are never shown (files waiting to be deleted).
- **Collections** (search bar): All Books / STEM Resources / CamTech Advisor / Magazines.
  - `<library folder>/CamTech Advisor/<Professor name>/book.pdf` -> CamTech Advisor, one chip per professor. A folder called `Professor` only groups others: `Professor/BI` becomes the chip "Professor: BI". Chips without books are not shown. The folder name can be changed with `VITE_ADVISOR_FOLDER_NAME`.
  - A top-level folder called `Magazine(s)` (one sub-folder per magazine), or any folder named like a magazine (MIT Technology Review, Scientific American…) -> Magazines.
- **Categories:** each book is sorted from its file name, then from its folder name (`src/categorize.js`), into: General Education, Engineering, Data Science & AI Engineering, Robotic Engineering, Cybersecurity, Software Engineering, Business Intelligence, Architecture, Khmer. Pure maths and science go to General Education. Admins can move any book with its Edit button, and add, rename or remove categories with "Edit categories" (saved in Redis, `settings.categories`).
- **Removing accounts (admin):** Dashboard -> Students & Staff -> "Remove accounts": filter by activity, tick people and "Remove", or View -> "Remove account". The account waits in the Redis hash `removed` for 30 days ("Bring back", or the person signs in with Google again), then `eraseUser` in `api/portal.mjs` deletes everything about the person. Last activity is in the hash `seen`.
- **Answers (admin):** finishing a book adds it to the Redis hash `toreview`; Admin -> Answers lists it with a red number. Scored books move to `reviewed`. Daily quick checks are listed from `dailyqa` (45 days); `qanews` counts the new ones for each admin. A score or a rejection removes it.
- **Advisors (admin):** Catalog -> CamTech Advisor -> "Edit advisors": rename, add, reorder or remove professor buttons (saved in Redis, `settings.advisors`; Drive folders are not renamed). "Check Drive folders" lists saved advisors without a folder and creates the ones you tick. It can also move books (given to an advisor with Edit) into that advisor's folder, with Undo. Use a Google account that may move the files (camtech.library).
- **Views:** one view per person per book per day. Books are listed most-viewed first (featured / required books are pinned above that).

## Reading
- **PDF:** in-site reader (pdf.js) with the real page number; Resume opens the last page. If a PDF cannot be read, it opens in Google's basic viewer.
- **EPUB:** in-site reader, one part (chapter) at a time, with a table-of-contents list, Previous / Next and text size. Resume opens the last part.
- **Active reading time** counts only while the reader is open, the tab is visible and focused, and the person scrolled, clicked, pressed a key or changed page in the last 90 seconds. The server never accepts more than the real time that passed, and at most 3 hours per book per day (the day resets at midnight Cambodia time).

## Reading Challenge, terms and leaderboards
- **The Leaderboard page is the CamTech Reading Challenge ranking.** Name, dates and form links: `src/ReadingChallenge.jsx`. For a board with only the challenge days, add a term with those dates (Edit terms).
- **Reader track:** 15 active minutes on 1 book -> +100 by itself -> quick check ("one key idea") -> +100 more. Without the answer the day keeps its first 100 points, but it does not count for the streak, the All-Rounder or the level.
- **Researcher track:** 3+ different books, 2+ active minutes each, 12+ active minutes in total -> +100 by itself -> quick check (pick 2 sources + what you found) -> +100 more.
- **Overtime (after the base):** Reader +10 per 2 more active minutes; Researcher +10 per new book (2 active minutes). Max +200, so **400 points per day**. This rule counts from 28 December 2026; earlier days keep the old rule (+20 per 10 minutes or 2 books, max +100). Rules and their first days: `EXTRA` in `api/portal.mjs`.
- **Streak:** +50 for every 3 valid days (up to 2 rest days per week, never more than 2 days in a row). **All-Rounder:** 2 Reader days + 2 Researcher days in one week = +200 and a badge. **Finished e-book:** an admin scores the 10 answers 0 to 10 (Answers to check), each step = 50 points, up to 4 e-books a month (`EBOOK` in `src/libraryRules.js`). **Levels:** Starter 10, Regular 30, Devoted 60, Master 100 valid days.
- **Boards:** Overall, Top Readers, Top Researchers; for All / Students / Staff.
- **All time:** every point since the challenge started. It never resets (not at the end of a term or year).
- **Terms (admin):** Leaderboard -> "Edit terms": add each term's name, first day and last day. Each term gets its own board with only the points earned inside it. Saving recalculates everyone's term points (a progress bar shows it). Students and staff see their all-time points and every term's points on their Profile.
- **Book Club (in person):** Admin -> **Book Club**: pick the date, enter the book or topic, tick who came (or paste emails from a sign-in sheet) and save. Each attendee gets **+1000 points** (`CH.BOOK_CLUB_PTS`, 200 before 31 December 2026; old sessions count 1000 too) on the **Overall** board, for All time and for the term the session falls in; Top Readers / Top Researchers are not changed. Sessions can be edited or deleted later (points follow). Emails with no portal account are listed and get nothing until the person registers. Data in Redis: `bookclub` (sessions) and `bc:<email>`.
- On 30 December 2026 all points became 10 times bigger. Old days are counted again from their records; saved totals without `v` are converted by `readScore`.
- **Library books (paper):** the reader answers the same 10 questions on the A5 answer sheet (`public/answer-sheet-a5-english.pdf`, `-khmer.pdf`, also in A4 with more lines). When the book comes back, an admin gives 0, 50 or 100 for each answer in Admin -> **Library Books**: up to **1000 points** on Overall, half when late, at most 4 books a month, never the same title twice for one person (`src/libraryRules.js`). Matched by school email; people without an account are kept (Redis hash `library`) and get the points when they register.
- **Koha:** `koha/koha-sync.py` runs on a computer inside the campus network (Koha has a private address). Once a week (from Monday, the first time the computer is on campus) it reads saved report 27 (its SQL is in `koha/report.sql`) and sends all books that came back, so Admin -> Library Books shows them with person, title and late or on time. It gives no points, except 1000 for each book returned before 1 January 2027 (`EARLY` in `src/libraryRules.js`). Set up: `python3 koha/koha-sync.py setup`; by hand: `... run`; stop: `... remove`. The Koha password stays in `~/.config/camtech-koha/` on that computer.
- **Duplicate files:** Admin -> Drive Sync -> Find duplicates (`src/Duplicates.jsx`, `findDuplicates` in `src/bookTools.js`). Exact copies are found by checksum. Files go to the Drive bin, never deleted for good.
- All numbers live in `CH` at the top of `api/portal.mjs`. Finishing a book + 10 answers records completion for the bookshelf and analytics but gives no points (`CH.FINISH_BONUS = 0`).
- Data in Redis: `day:<email>` (one record per day), `scores` (totals per person), `settings.terms`.

## Help for new people
- `src/StartGuide.jsx`: three steps on the home page until the first reading day. `src/Help.jsx`: questions and answers, plus an admin guide only admins see.
- Library admins earn points and are ranked as staff, on the same rules as everyone.
- Themes are listed in `src/themes.js`. New users choose one as the last first-visit question (`src/Interests.jsx`); it is kept with the account (`setTheme` in `api/portal.mjs`). Small pictures: `public/theme-<id>.webp`.
- Khmer theme movement: `src/KhmerLife.jsx` (birds, sun, light on the water, shining crests) and `src/WaterBank.jsx` (water with a racing boat and a lantern on the two long boxes).
- Kbach frame around the books (Khmer): CSS in `index.html` (`--kbach-corners`, `.book-grid > .group::before/::after`), an original drawing.
- The Khmer theme also shows the site in Khmer: `src/khmer.js` swaps the words on the page, `src/khmerWords.js` is the list ("English ⇒ Khmer", one per line). A new English text without a line there stays in English. Book titles, names and answers are never translated (`translate="no"`).
- Snow (Christmas): CSS in `index.html` (`.box-snow`, `.book-cover::before`). Robots that sit on the books (Engineering): `src/SittingBot.jsx`; the movable bank on the two long boxes is `src/SnowBank.jsx` (`skin`).
- Christmas theme: `public/hero-christmas.webp` is an original picture (a snowy fir tree, the campus on a winter night); Berkshire Swash and Nunito fonts in `public/fonts` (SIL Open Font License). To hide it after the season, remove its line from `THEMES` in `src/themes.js`.
- Halloween theme: `public/hero-halloween.webp` is an original 3D picture; Almendra font (SIL Open Font License). Guests on the books: `src/HalloweenGuest.jsx`; the movable leaves: `src/SnowBank.jsx`; slime, cobwebs, spiders, header lights: CSS in `index.html`. To hide it after the season, remove its line from `THEMES` in `src/themes.js`.
- Khmer theme: `public/hero-khmer.webp` is an original picture (the whole of Angkor Wat and a lotus pond at sunrise); Marcellus, Alegreya Sans, Moul and Battambang fonts in `public/fonts` (SIL Open Font License).
- Engineering theme: `HeroScene` and `MajorButtons` in `src/coverArt.jsx` (robot picture `public/hero-robot.webp`, made for this portal; each button and dashboard opens its category; the dashboard numbers come from `majorStats`: books, opens, % opened), colours `--major` in `index.html`, Barlow fonts in `public/fonts` (SIL Open Font License).
- Winners (Leaderboard, admins): top 3 students and staff between two dates, action `winners`.
- Catalog Manager: `src/BookCleanup.jsx` hides second copies (`meta.hidden`). Drive files are not changed.

- Full screen reading: `big` in `src/App.jsx` (browser full screen for the whole page, so messages and the quick check still show). The bar at the top (`.reader-bar`) hides after 3 seconds and comes back when the mouse moves.

- **File requests** (`src/FileRequests.jsx`, actions `files`, `fileAsk`, `fileAnswer`, `fileGet`; Redis hash `files`): a reader asks for the file of a book in the reader, an admin approves or declines in Admin -> Dashboard, and that person can download it for 7 days (`FILE_DAYS` in `src/fileRules.js`). Files marked by a website that shares books without permission cannot be requested (`siteOnly`, same file).

## Profiles
- **On the leaderboard** every signed-in reader sees full names (since 29 December 2026). Photos and profiles stay hidden until the person chooses "Show my profile" (`user.showMe`). Admins see everyone. `public/privacy.html` says the same: change both together.
Every student and staff member has a **Profile** page (nav bar, or click your picture): photo, name, cohort or department, "About me", reading summary with all-time and per-term points, change password, sign out everywhere. Photos are cropped to a square and shrunk to a small JPEG in the browser and stored in Redis (`photos`). Leaderboards show full names, and a photo only when the person shows their profile. Admins can remove an unsuitable photo.

## Admin pages
- **Analytics:** daily/weekly/monthly active readers, hours read, completion rate, average time to finish and average quiz score per book and per subject. CSV export (opens in Excel) for engagement, books, categories, leaderboard (all-time + every term) and all users.
- **Catalog Manager:** edit title, author, category, tags; pin books as Featured; mark books "Required" for cohorts (or ALL). Saved in Redis; Drive files are not changed.
- **Upload Books:** uploads PDF/EPUB from the browser into Google Drive (STEM Resources, or CamTech Advisor -> professor). The admin who uploads signs in with Google and needs Editor access to the library folder.
- **Drive Sync:** new/removed books, skipped files, unreadable files, broken links ("Check all links"), scan errors. After a complete scan, saved covers of books no longer in Drive are deleted to keep the database small.
- **Covers:** Drive Sync -> "Generate missing covers" makes covers for books Drive has no thumbnail for (stored in Redis, `covers`).
- Admin pages are loaded only for admins, so students download less.

## Theme and files
Six themes, picked from the theme button in the header (or on the sign-in page) and remembered in the browser:
- **Light** and **Dark**.
- **Engineering**: dark navy; a robot reads a book and the five majors rise from it, one colour per subject.
- **Khmer**: lacquer red and gold; the whole of Angkor Wat at sunrise over a lotus pond, a row of Kbach ornament under the header.
- **Halloween**: purple and orange; a pumpkin with a witch hat on library books, a black cat, the campus by moonlight.
- **Christmas**: evergreen, red and gold; a snowy tree beside the campus, snow on the book covers.

Books with no cover picture get a line drawing for their subject (`src/coverArt.jsx`): neural network (Data & AI), robot arm (Robotics), shield (Cybersecurity), code brackets (Software), gears (Engineering), building (Architecture), temple tower (Khmer), chart (Business), open book (others). Each theme colours these drawings its own way.

Theme colours are CSS variables in `index.html` (`:root`, `:root.light`, `:root.engineer`, `:root.khmer`, `:root.halloween`, `:root.christmas`); `tailwind.config.js` maps Tailwind's colours to them. Logo files are in `public/`. The privacy policy is `public/privacy.html`.

Helper scripts (run on a computer with Calibre installed): `local_convert.mjs` converts EPUB files in a folder to PDF; `drive_convert.mjs` does the same for EPUBs in the Drive folder (needs `VITE_GDRIVE_FOLDER_ID` and `VITE_GDRIVE_API_KEY` in `.env.local`).
