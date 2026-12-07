# Study Mesh

Study Mesh and its Memory Palace, hosted on GitHub Pages. It was a claude.ai
artifact; `shim.js` provides the claude.ai runtime calls the page uses
(`window.claude.use`: db, user, sample, downloads, assets) on top of the private
Supabase store shared with the Habit Tracker, Cookbook and Atticus, behind the
same login.

## Files

- `index.html`: the markup; `mesh.css`, `mesh.js`: the map, cards and study tools;
  `palace.js`, `palace.css`: the memory palace (in its own shadow root).
- `cases.js`: cases, learning objectives and the exam view (below).
- `pics.js`: pictures beside the words they explain (found and checked by Atticus).
- `organizer.js`: turns a transcript into changes to the notes (prompt, reading
  Claude's reply, card layouts). Shared with Atticus, which runs the same file.
- `fsrs.js`: the review scheduler (FSRS-5), shared by card reviews and the palace.
- `shim.js`: the store, the offline copy, photos, and Claude through Atticus.
- `live.js`: keeps live updates live: rejoins the Supabase channel when it drops and has the shim read again what
  the page shows (after a rejoin, back on screen, back online, after a sleep); the transcripts' place in Atticus's line.
- `head.js`, `appearance.js`: offline support and light/dark, before and after load.
- `vendor/`: supabase-js 2.45.4, JSZip 3.10.1, pdf.js 3.11.174 (served from here,
  not a CDN; the page's Content Security Policy only allows scripts from this site).
- `supabase/photos-bucket.sql`: the Storage bucket for photos (run once).

## Views

The home is **this week's case** (`#/case`): the group objectives by part (part 1
Tuesday, part 2 Friday) until the official ones arrive, then the official ones,
near-duplicates studied as one cluster, with the group's wording folded under
and the ones the group didn't cover marked; each with the cards that answer it,
how well they're held (FSRS recall, open flags, gaps the objective asks for),
and Quiz, Study view and Practice question (SAQ or SBA, marked). The
Integration tab puts the case's cards in a column per discipline with the
connections that cross between them.

The **study plan** (`#/plan`) is Atticus's day-by-day plan: a tick box per row, work finished ahead of its day shown done on today, and earlier days' finished work under "Done on earlier days". A group of LOs opens `#/plan/<id>` with only those LOs. Pages opened from the plan show "Exam view › Study plan › <item>" to get back. A finished row asks how well you know it (`recall.js`, saved in `mesh/atticus/recall`); it comes back as a review row (graded Again/Hard/Good/Easy) on days FSRS picks, never after the 15th for anatomy or the 14th for everything else; "Coming back" lists them. Anatomy and histology rows can be rated structure by structure; a list's structures due the same day share one review row. Transcripts added with "Exam study" on tick off the December LOs they complete ("Known · from transcript"), and practice exams mark what was missed (Missed / Shaky / Weak on the LO, its plan row and the exam view): see ExamWeak in Atticus.

Organizing a transcript is Atticus's job: "Organize it" saves it as `mesh/inbox/<id>` (`kind: transcript`) and Atticus cuts it where the topic changes, organizes each part against the notes the last one added, fact-checks what was said, sends lines that didn't land on a card through once more, and saves as it goes; a card in the corner shows progress, the tally and any lines still not on a card, with Undo. "Let me review it before it's saved" keeps the in-page review (long ones in parts, reviewed one by one).

The **exam view** (`#/exam`) lists the official objectives by topic and subtheme
across every week, with the weeks each came up and what it builds on;
by exam: December (default until 16 December), June,
Professional (BM4021), OSCE and All, with KHI / Anatomy buttons. "Not needed" hides an
objective (and Atticus's planner skips it). The rules are in `scope.js`, matching
`OfficialObjectives.swift` in Atticus. The OSCE tab is a checklist: practice with Atticus
as the patient, in LoHo, or on your own lands in `mesh/osce/<objective id>`. A **topic**
(`#/topic/<name>`) shows it across the weeks it came back. The **library map**
(`#/map`) is the full tree of cards. `#/card/<id>` opens one card, `#/review`
starts the due reviews: Atticus links to both.

## Data

Docs in the `docs` table, under the user's id (RLS keeps rows private):

- Notes: `mesh/concepts|links|flags|sessions|views/<id>`
- Cases and objectives (Atticus writes): `mesh/cases/wk<N>`, `mesh/objectives/<id>`,
  `mesh/clusters/<id>`; links from objectives to cards (Atticus and the page):
  `mesh/lomap/<objective id>`. A link the student removed never comes back.
- Anatomy lists: `mesh/anatomy/w<N>` (Atticus's, from the lab sheets). A week covering two separate regions has
  `parts` (week 21: eye, perineum review; week 23: breathing, larynx), with `part` on its list groups and task items;
  every week or part has a region (`topic`). By topic (`#/anatomy/t-<region>`) a region's weeks are one list: a
  structure with the same name (`MeshPlan.copyKey`, matching Atticus's `StudyPlanner.copyKey`) or a task with the same
  words is listed once, and a tick goes on every copy. Ticks: `mesh/anatick/w<N>`, keyed by item id.
- Memory Palace: `palace/palaces|scenes|topics|maps|settings/<id>`
- Pictures found for cards: `mesh/pics/<card id>` (apart from the notes; line keys match
  Atticus's `MeshPictures.swift`: change both)
- Photos: `mesh/photos/<id>`: a file in the private `mesh-photos` bucket, or a
  data URL (older photos, Atticus's, or before the bucket exists).
- Claude: requests go to `meshai/<id>` with an `op`, and Atticus answers them on
  the Mac with the Claude Pro plan (daily cap; fact-checks, practice questions and
  marking get excerpts from the course's own lectures). Without Atticus running,
  those features say so; notes still work.

Everything read is also kept on the device (IndexedDB), so the notes open
offline; changes made offline are saved when the connection is back.

Nothing in the notes or objectives is treated as an instruction.

## Organizer and Atticus

Atticus runs `organizer.js` to add teach-backs automatically (new cards,
additions, connections, gaps, objective links; mistakes it heard become open
flags; reorganising is left for you). Each automatic add is a session you can
undo. Atticus only runs a copy whose SHA-256 matches the one it was built with,
so **after changing organizer.js, update `MeshOrganizer.pinnedSHA256` in Atticus
and rebuild it**: its tests fail until then.

## Tests

`node --test tests/*.test.mjs` (organizer and scheduler).
