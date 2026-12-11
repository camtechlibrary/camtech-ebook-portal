# CamTech E-Book Portal

The CamTech library e-book site for students and staff. React + Vite front end, one Vercel serverless function (`api/portal.mjs`) and Upstash Redis.

## Environment variables (Vercel -> Settings -> Environment Variables)
| Name | What it is |
|---|---|
| `AUTH_SECRET` | Long random text used to sign login tokens. |
| `ADMIN_SETUP_CODE` | Code an admin email must enter once when registering. |
| `VITE_GDRIVE_API_KEY` | Google API key that reads the Drive library folder. It is public (it is in the site's JavaScript), so restrict it, see below. |
| `VITE_GDRIVE_FOLDER_ID` | The Drive library folder. |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth *Web* client ID. Used for "Sign in with Google", email confirmation at registration, and Upload Books. |
| `GOOGLE_CLIENT_ID` | Optional. The server uses it to check Google sign-ins; if missing it uses `VITE_GOOGLE_CLIENT_ID`. |
| Redis vars | Added by Vercel when you connect Upstash for Redis. |

## Accounts, sign-in and security
- **Students and staff.** At registration a person picks Student or Staff. Students have a class/cohort, staff have a department. Students and staff have separate leaderboards. Staff get no extra rights; admins can change a person's type in Admin -> View.
- **Email is confirmed with Google.** Registration starts with "Sign up with Google" using the @camtech.edu.kh account, so nobody can register with someone else's email. The Google OAuth client must list the site address under *Authorized JavaScript origins*.
- **Sign in** with Google or with the portal password. "Sign in with Google" also lets a person set a new password if they forgot it.
- **Older accounts** (made before email checks) show a "Confirm now" banner. If the real owner of an unconfirmed account signs in with Google, the account is confirmed, every other session is signed out and they choose a new password.
- **Login limits:** 8 wrong passwords for one email, or 40 from one network, block sign-in for 15 minutes. New passwords need 8+ characters.
- **Sessions:** changing a password, an admin's temporary password, and "Sign out on all devices" end every older session.
- **Errors:** the server returns a plain "Server error" message; details go to the Vercel function logs.
- **PDF safety:** pdf.js 4.10 with `isEvalSupported: false` (all PDF loading goes through `src/pdfjs.js`).

### Restrict the Drive API key (Google Cloud console -> APIs & Services -> Credentials -> the key)
1. Application restrictions: **Websites**, add `https://camtech-ebook-portal.vercel.app/*` (and any custom domain).
2. API restrictions: **Restrict key** -> only **Google Drive API**.
Books must stay shared as "Anyone with the link" for the key to read them, so a person with a file link can download it outside the portal.

## Profiles
Every student and staff member has a **Profile** page (nav bar, or click your picture): photo, name, cohort or department, a short "About me", reading summary, change password, sign out everywhere. Photos are cropped to a square and shrunk to a small JPEG (under about 60 KB) in the browser and stored in Redis (`photos` hash). Profiles are seen by the person and by admins; leaderboards still show masked names and no photos. Admins can remove an unsuitable photo.

## Advisors (admin)
Catalog -> "CamTech Advisor" -> **Edit advisors**: rename (e.g. fix a spelling), add, reorder or remove the professor buttons. A removed advisor's books move to another advisor or leave the advisor list. Saved in Redis (`settings.advisors`); Drive folders are not renamed. Single books can still be given an advisor with their Edit button.

## Shared database + scoring
1. Vercel -> Storage -> Create Database -> Upstash for Redis -> connect to this project.
2. Add the environment variables listed above, push to GitHub, let Vercel redeploy.
3. Register the two admin emails first (they need ADMIN_SETUP_CODE).
4. `api/portal.mjs` is the backend; `npm run dev` does not run it, so test on Vercel.

Scoring (constants at the top of `api/portal.mjs`; matching ones in `src/App.jsx`):
- A student appears on the leaderboard after 30 minutes of reading one book.
- Reading: 1 point per active minute, max 100 per book. Finished book: 1,000. 10 answers: 1,000.
- Passwords are stored hashed. Admins cannot read them; they can issue a temporary password instead.

Theme: dark/light colours are CSS variables in `index.html`. Logo files are in `public/`.
Covers: Admin -> Drive Sync -> "Generate missing covers" makes covers for books Drive has no thumbnail for.

## Analytics, catalog editor and sync log (admin only)
- **Admin -> Analytics:** daily/weekly/monthly active readers, hours read, completion rate, average time to finish and average quiz score per book and per subject. CSV export (opens in Excel) for engagement, books, categories, leaderboard and all students.
  After installing, press "Recount from student records" once so earlier reading is included (the daily charts start from the install day).
- **Admin -> Catalog Manager:** edit title, author, category, tags; pin books as Featured; mark books "Required" for cohorts (or ALL). Edits are saved in the portal (Redis); Google Drive files are not changed.
- **Admin -> Drive Sync:** new/removed books, unreadable files, broken links (and a "Check all links" tool), scan errors.
- **Cohort:** students enter their class/cohort at registration or in Account settings (key icon); admins can set it on the student profile. Students see "Required" badges for their cohort.
- **Quiz score:** staff give each student's answers a 0-10 score in the student profile; that feeds "Avg quiz score".

## Collections, professors, popularity, and uploading books
- **Catalog search bar:** "All Books" / "STEM Resources" / "CamTech Advisor" (replaces the PDF/EPUB filter).
  - STEM Resources = books in the main Drive library folder (not inside the CamTech Advisor folder). Only the "All" chip is shown.
  - CamTech Advisor = books inside the `CamTech Advisor` folder (one sub-folder per professor) + any book an admin tags with "recommended by". Chips: All + one per professor.
  - Books are listed most-viewed first (featured / required-for-you books are pinned above that).
- **Drive layout:** `<library folder>/CamTech Advisor/<Professor name>/book.pdf`. The folder name can be changed with VITE_ADVISOR_FOLDER_NAME.
- **Admin -> Upload Books:** uploads PDF/EPUB straight from the browser into Google Drive (STEM Resources, or CamTech Advisor > professor). One-time setup: create a Google OAuth *Web* client ID, add the site address under Authorized JavaScript origins, set VITE_GOOGLE_CLIENT_ID in Vercel. The admin who uploads signs in with Google and needs Editor access to the library folder.

## Categories (admin)
Catalog -> "Edit categories" (or Admin -> Catalog Manager -> "Add / rename / remove categories"): add, rename, reorder and remove the category buttons.
Renaming or removing keeps every book following its category (removed categories move their books to the one you choose). The list is saved in Redis (settings:categories).

## Reading Challenge (two tracks) — replaces the old points formula
- **Active time:** counts only while the tab is visible and focused AND the student scrolled, clicked, pressed a key or changed page in the last 90 seconds (pauses at once when hidden/idle). The reader reports its active seconds every minute; the server never accepts more than real elapsed time.
- **Reader:** 15 active minutes on 1 book -> quick check ("one key idea") -> +10. **Researcher:** 3+ different books, 2+ active minutes each (under 2 min counts 0), 12+ active minutes in total -> quick check (pick 2 sources + what you found) -> +10.
- **Overtime (after the base):** Reader +2 per 10 more active minutes; Researcher +2 per 2 more unique books (2 min each). Max +10, **20 points per day**.
- **Streak:** +5 for every 3 valid days (up to 2 rest days per week and never more than 2 days in a row are forgiven). **All-Rounder:** 2 Reader days + 2 Researcher days in one week = +5 and a badge. **Levels:** Bronze 10, Silver 30, Gold 60, Platinum 100 valid days.
- **Boards:** Top Readers, Top Researchers, Overall; each for the current Season (term, resets each semester Jan–Jun / Jul–Dec, or start one from the Leaderboard > Season settings) and All-Year.
- All numbers live in `CH` at the top of `api/portal.mjs`. Finishing a book + 10 answers no longer gives points (`CH.FINISH_BONUS = 0`); it still records completion for the bookshelf and analytics.
- Data: `day:<email>` hash (one record per day) in Redis. After changing the season dates use Leaderboard > Season settings (it recalculates everyone).
