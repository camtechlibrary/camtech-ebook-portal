import React from 'react';
import { HelpCircle, Mail } from 'lucide-react';
import HowPoints from './HowPoints.jsx';

const CONTACT = 'camtech.library@camtech.edu.kh';
const BOOK_CLUB = 'https://camtech-bookclub.vercel.app/';
const FAQ = [
  ['Reading and points', [
    ['How do I get points?', 'Read one book for 15 minutes in a day to get 100 points. Then answer the quick check to get 100 more. After that, every 2 more minutes gives 10 extra points. You can get up to 400 points a day from reading. Finishing an e-book and answering the 10 questions gives up to 500 points. Coming to a Book Club session gives 1000 points.'],
    ['Why did the reading timer stop?', 'It pauses if you do nothing for 90 seconds, or if you go to another tab or app. Scroll, click or turn a page and it starts again.'],
    ['I read a book but got no points. Why?', 'You need 15 minutes in one book on the same day. That gives 100 points. Then a yellow button appears for the answer, which gives 100 more: "Quick check ready". You can answer it any time until midnight.'],
    ['Does time in different books add up?', 'For the Reader goal, the 15 minutes must be in one book. If you like to look at many books, use the Researcher goal: 3 different books, at least 2 minutes each, 12 minutes in total.'],
    ['Do I get points for library books?', 'Yes, up to 1000 points for a book. Ask for the answer sheet when you borrow a paper book. Read the book, answer the 10 questions in your own words, and bring back the book and the sheet together. The library checks your answers and adds the points.'],
    ['Do points go back to zero?', 'No. All-time points stay forever. Each term and the Reading Challenge also have their own ranking.'],
  ]],
  ['Leaderboard and profile', [
    ['Who can see my name and photo?', 'Everyone who signs in sees your name and points on the leaderboard. Your photo and class or department are shown only if you click "Show my profile". Library staff can see your account. Nobody else sees your email or which books you read.'],
    ['Why am I not on the leaderboard?', 'You appear after your first points. Library admins are ranked with staff.'],
  ]],
  ['Books', [
    ['How do I change the theme?', 'Click the theme button at the top of the page, next to Help. Your theme is kept with your account, so you see it on every device.'],
    ['How do I find books for my major?', 'Click "Choose subjects" above the books, or change them in Profile. Books for your subjects then come first.'],
    ['The book I want is not here.', 'Click "Request a book" above the book list. If someone already asked for it, add your vote.'],
    ['Can I download a book?', 'Yes, if the library agrees. Open the book and click "Request file", then write why you need it. When it is approved, a Download button appears on the home page for 7 days. Some books can only be read here. The file is for your own study only: please do not share it.'],
    ['A book does not open.', 'Check your internet and try again. If it still does not open, email the library with the title.'],
  ]],
  ['Book Club', [
    ['How do I join?', <>Register for the next session on the <a className="text-amber-400 hover:underline" href={BOOK_CLUB} target="_blank" rel="noopener noreferrer">Book Club page</a> with your school email. Use the same email as here, so the points reach you.</>],
    ['I came to a session but have no points.', 'The organiser confirms who came, then the points arrive by themselves. If they are missing after a day, tell the library.'],
  ]],
  ['Account', [
    ['I forgot my password.', 'Click "Sign in with Google" with your school account. Then you can set a new password in Profile.'],
    ['Can I use it like an app on my phone?', 'Yes. Open the browser menu and choose "Add to Home screen" or "Install app".'],
  ]],
];
// For the person who runs the portal. No passwords or keys here.
const ADMIN = [
  ['Every week', ['The red number on Admin shows new answers and file requests. Open Admin → Answers: give a score for finished books, and read the daily answers.', 'Admin → Dashboard: check new accounts and book requests.', 'Admin → Library Books: when a book comes back with its answer sheet, give the score. The list of returned books comes from Koha by itself once a week, when the library laptop is on the campus network.', 'Admin → Dashboard → File requests: approve or decline. Approve only files the library may share.', 'Before each Book Club session, add it on the Book Club dashboard and send the vote link. During the session press Attended or Absent. Use "Add person" for someone who did not reply.', 'The backup runs by itself on Sunday night. Check that a new file is in the private "Portal backups" folder in Google Drive. Never share that folder.']],
  ['New books', ['Upload with Admin → Upload Books, or put the PDF or EPUB in the right category folder in Google Drive. It appears within about 30 minutes.', 'Admin → Catalog Manager: fix titles and hide duplicate copies.']],
  ['New term or new year', ['Leaderboard → Edit terms: add the name and dates. Points never reset.', 'Leaderboard → Winners: choose the dates, then print.', 'Reading Challenge name, dates and form links: src/ReadingChallenge.jsx in the portal code.', 'Book Club holidays: CLOSED in config.js in the Book Club code.']],
  ['People who left', ['Admin → Dashboard → Students & Staff: click "Remove accounts", choose "Not active for 90 days", tick the people, then click Remove. For one person: View → Remove account.', 'You can bring a removed account back for 30 days (same place, under "Removed accounts"). If the person signs in with Google in that time, it comes back by itself. After 30 days everything about them is deleted.']],
  ['If something is wrong', ['A person cannot sign in: Admin → Dashboard → View → reset password.', 'Book Club points do not arrive: Admin → Book Club → Import now. If it says the password is wrong, BOOKCLUB_KEY in Vercel must be the same as ADMIN_KEY in the Book Club Apps Script, then redeploy.', 'Books do not load for anyone: check the Google Drive folder is still there and still shared as before.', 'After a bad update: Vercel → Deployments → the last good one → Promote to Production.', 'Data was lost: restore_backup.mjs in the code explains the steps.']],
  ['Where everything lives', ['Accounts used: camtech.library@camtech.edu.kh for Google Drive and Apps Script; GitHub "camtechlibrary"; Vercel.', 'Code: camtechlibrary/camtech-ebook-portal and camtechlibrary/camtech-bookclub. Each README has the full details.', 'Admin list: ADMIN_EMAILS in Vercel for the portal, ADMIN_EMAILS_DEFAULT in the Apps Script for the Book Club.']],
];

export default function Help({ isAdmin }) {
  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="border-b border-slate-800 pb-5"><h2 className="text-2xl font-bold text-slate-100 font-serif flex items-center gap-2"><HelpCircle className="w-6 h-6 text-amber-400" /> Help</h2><p className="text-slate-400 text-sm">Click a question to see the answer.</p></div>
      {FAQ.map(([group, list]) => (
        <section key={group}>
          <h3 className="font-bold text-slate-100 font-serif mb-2">{group}</h3>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl divide-y divide-slate-800">
            {list.map(([q, a]) => <details key={q} className="px-5 py-3.5"><summary className="cursor-pointer text-sm font-semibold text-slate-200 hover:text-amber-400">{q}</summary><p className="mt-2 text-sm text-slate-300 leading-relaxed">{a}</p></details>)}
          </div>
        </section>))}
      <HowPoints />
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5"><h3 className="font-bold text-slate-100 font-serif">Still need help?</h3><p className="mt-1 text-sm text-slate-300">Visit the CamTech Library Service Desk, or write to <a href={`mailto:${CONTACT}`} className="text-amber-400 hover:underline inline-flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{CONTACT}</a>.</p></section>
      {isAdmin && (
        <section className="border-t border-slate-800 pt-8 space-y-5">
          <div><h3 className="text-xl font-bold text-slate-100 font-serif">Admin guide</h3><p className="text-sm text-slate-400">Only admins see this part. It is enough for another person to run both sites.</p></div>
          {ADMIN.map(([t, list]) => <div key={t}><h4 className="text-sm font-bold text-slate-200">{t}</h4><ul className="mt-1.5 list-disc pl-5 space-y-1.5 text-sm text-slate-300">{list.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
        </section>)}
    </div>
  );
}
