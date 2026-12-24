# Daylist

A to-do list where every finished task plants a tree. Based on https://github.com/nickburser122/To-Do. Open `/index.html` on HTTPS or localhost. No build step or public deployment. `?new` opens with the add bar focused; `?title=`, `?text=` and `?url=` prefill it (used by the installed app's share menu).

## Adding tasks

Type one line and press Enter: `Call Sam tomorrow 5pm #Personal !`. Dates: today, tomorrow, weekdays, next week, in 3 days, Dec 5, 2027-01-31, someday. Times: 5pm, 5:30pm, 17:30. Repeats: every day, every weekday, every monday, every 2 weeks, every month, every year. `#` picks an existing list by its name or first letters; `!` stars. Select a chip to keep that word as plain text. The sliders button opens the full form. Paste several lines to add them all at once; indented lines become steps.

## Design

The header is a cut-paper landscape. The sun rises with the share of tasks done, each completed task plants a tree (up to 12), and a finished list gets rays. Lists tint the sky; dark mode is night. Gabarito for headings, DM Sans for text.

## Using it

Today includes the week picker, with dots for open tasks, and offers to move unfinished earlier tasks to today. The sunrise button moves a task to tomorrow. Use the sidebar for search, Upcoming, Starred, All tasks, Completed, Overdue and custom lists. Edit a title for notes, dates, owner labels and subtasks. Settings changes the default owner, removes unedited examples and selects System (default), Light or Dark. N focuses the add bar; / or Ctrl/Cmd K searches; Ctrl/Cmd Z undoes up to 30 changes in this tab. J and K move through tasks, then X completes, T moves to tomorrow, S stars and F starts a focus session.

- Repeat: finishing a repeating task creates the next one. Undo or reopening takes it back.
- Drag a task to a day in the week picker, to Today or to a list (mouse only).
- Focus: a 15, 25 or 50 minute timer that grows a tree. It survives a reload and adds its minutes to the task. The chime needs the app to stay open.
- Forest: six months of finished tasks, current and best daily runs, and focused time.

`index.html` holds the icons, theme and landscape so the header paints before any other script loads. `app.js` renders 80 records initially and `capture.js` reads typed tasks. `worker.js` handles IndexedDB (`daylist` v1, `items` store: config with lists/name/version and tasks by id), queries, repeats, undo, imports and the focus tick, and keeps open tabs in step. Tasks may also carry `repeat` (`1d`, `wd`, `2w`…), `anchor`, `next`, `fresh` and `focus` (minutes); older records work without them.

`sw.js` caches the app for offline use and faster repeat visits. Increase `VERSION` in it with every release, or returning visitors keep the old files. Excel support is cached after its first use.

localStorage: `daylist.theme`, `daylist.last` (a copy of today's first 30 tasks for instant display), `daylist.focus` and `daylist.focusLength`. Data belongs to this browser and origin, not the repository. Keep JSON backups before moving sites or clearing browser data. No accounts, notifications or live sync.

## Import & export

`formats.js` processes files locally. Choose all tasks or one list when exporting. Imports up to 20 MB are reviewed before saving. Non-JSON imports create new tasks, including duplicates; choose a destination list or use lists in the file. Undated tasks appear under All tasks, not Today.

- Daylist JSON: task/list backup. Adds missing task IDs, merges lists by name, excludes settings and undo history.
- CSV and XLSX: use Title, Name or Task in row one. Optional Status (Done, Completed or Yes for finished), Owner, List, Notes, Start date and Due date (YYYY-MM-DD), Time (HH:mm), Repeat, Starred, Subtasks (semicolon-separated titles or JSON array). Select one worksheet per import. Other columns are ignored. CSV output escapes potential formulas.
- Notion: export Markdown & CSV, unzip, then import a database CSV or choose Convert CSV to Excel for a standalone XLSX with all columns as text, skipping blank rows. No workspace access, formulas, relation behavior, views or attachments. Import Daylist CSV in Notion as a flat table.
- Markdown: exchange `.md` checklists with Obsidian, Joplin or Notion. `##` headings are lists, `- [ ]` and `- [x]` are tasks, deeper checkboxes flatten to one subtask level. Not a full note, vault or JEX converter. Use JSON for fidelity.

Local dependencies: Lucide icons (Lucide-LICENSE.txt), Papa Parse, DM Sans, Gabarito, SheetJS CE 0.20.3 (SheetJS-LICENSE.txt). Next: measure LCP on the published URL, add PNG app icons for iOS, exercise round trips with representative files, cross-browser storage quotas and mobile downloads before publishing.
