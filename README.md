# Daylist

A to-do list where every finished task plants a tree. Based on https://github.com/nickburser122/To-Do. Open `/index.html` on HTTPS or localhost. No build, parameters or public deployment.

## Adding tasks

Type one line and press Enter: `Call Sam tomorrow 5pm #Personal !`. Dates: today, tomorrow, weekdays, next week, in 3 days, Dec 5, 2027-01-31, someday. Times: 5pm, 5:30pm, 17:30. `#` picks an existing list by its name or first letters; `!` stars. Select a chip to keep that word as plain text. The sliders button opens the full form.

## Design

The header is a cut-paper landscape. The sun rises with the share of tasks done, each completed task plants a tree (up to 12), and a finished list gets rays. Lists tint the sky; dark mode is night. Gabarito for headings, DM Sans for text.

## Using it

Today includes the week picker, with dots for open tasks, and offers to move unfinished earlier tasks to today. The sunrise button moves a task to tomorrow. Use the sidebar for search, Upcoming, Starred, All tasks, Completed, Overdue and custom lists. Edit a title for notes, dates, owner labels and subtasks. Settings changes the default owner, removes unedited examples and selects System (default), Light or Dark. N focuses the add bar; / or Ctrl/Cmd K searches; Ctrl/Cmd Z undoes up to 30 changes in this tab.

`app.js` renders 80 records initially, `capture.js` reads typed tasks, `scene.js` draws the landscape. `worker.js` handles IndexedDB (`daylist` v1, `items` store: config with lists/name/version and tasks by id), queries, undo and imports. Theme uses localStorage `daylist.theme`. Data belongs to this browser and origin, not the repository. Reload stale tabs. Keep JSON backups before moving sites or clearing browser data. No accounts, notifications or live sync.

## Import & export

`formats.js` processes files locally. Choose all tasks or one list when exporting. Imports up to 20 MB are reviewed before saving. Non-JSON imports create new tasks, including duplicates; choose a destination list or use lists in the file. Undated tasks appear under All tasks, not Today.

- Daylist JSON: task/list backup. Adds missing task IDs, merges lists by name, excludes settings and undo history.
- CSV and XLSX: use Title, Name or Task in row one. Optional Status (Done, Completed or Yes for finished), Owner, List, Notes, Start date and Due date (YYYY-MM-DD), Time (HH:mm), Starred, Subtasks (semicolon-separated titles or JSON array). Select one worksheet per import. Other columns are ignored. CSV output escapes potential formulas.
- Notion: export Markdown & CSV, unzip, then import a database CSV or choose Convert CSV to Excel for a standalone XLSX with all columns as text, skipping blank rows. No workspace access, formulas, relation behavior, views or attachments. Import Daylist CSV in Notion as a flat table.
- Markdown: exchange `.md` checklists with Obsidian, Joplin or Notion. `##` headings are lists, `- [ ]` and `- [x]` are tasks, deeper checkboxes flatten to one subtask level. Not a full note, vault or JEX converter. Use JSON for fidelity.

Local dependencies: Lucide, Papa Parse, DM Sans, Gabarito, SheetJS CE 0.20.3 (SheetJS-LICENSE.txt). Next: exercise round trips with representative files, cross-browser storage quotas and mobile downloads before publishing.
