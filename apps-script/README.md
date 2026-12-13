# Google Apps Script (project "E Book")

Copies of the scripts that run in Google Apps Script, kept here as a backup and to see changes over time.
The live copies are in https://script.google.com, project **E Book**. After you change a script there, paste the new version here too (and the other way round).

| File | What it does | Runs |
|---|---|---|
| `DOABImporter.gs` | Downloads **open-licence books only** (Creative Commons or public domain) from Crossref + Unpaywall (and OAPEN/DOAB, which currently block Google's servers) into `Open Books - <subject>` folders. Also downloads the books staff list in the Google Sheet **CamTech Library - Book wishlist**. Writes the source and licence into each file's Description. | Every 10 minutes. Turn on with `startAutoImport`, off with `stopAutoImport` (run as camtech.library). |
| `Cleanup.gs` | Finds files that are not books (papers, articles, reports), lists them in the sheet **CamTech Library - Not books review**, and puts the ones marked MOVE in the Bin. Keeps MIT, Scientific American and CamTech Advisor. | By hand: `startAutoScan`, then `startAutoBin`. Each stops by itself when FINISHED. |
| `Code.gs` | Cleans up book file names (removes leading numbers and codes, looks up real titles). | By hand. |

Rules:
- Run the triggers as **camtech.library@camtech.edu.kh**. It owns the library files, so only it can move or bin them, and the books it saves belong to the library.
- Never point the importer at pirate sites (Z-Library, OceanofPDF and similar). Only books with an open licence are allowed.
- Apps Script can run about 6 hours a day in total for a school account; each import run stops after 2 minutes.
