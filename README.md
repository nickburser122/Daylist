# Daylist

Static copy of https://github.com/nickburser122/To-Do (6a126dc), extended with themes and local transfers. Open `/index.html` on HTTPS or localhost. No build, parameters or public deployment.

Today includes the week picker and progress. Use the sidebar for search, Upcoming, Starred, All tasks, Completed, Overdue and custom lists. Edit a title for notes, dates, owner labels and subtasks. Settings changes the default owner, removes unedited examples and selects System (default), Light or Dark. N adds; / or Ctrl/Cmd K searches; Ctrl/Cmd Z undoes up to 30 changes in this tab.

`app.js` renders 80 records initially. `worker.js` handles IndexedDB (`daylist` v1, `items` store: config with lists/name/version and tasks by id), queries, undo and imports. Theme uses localStorage `daylist.theme`. Data belongs to this browser and origin, not the repository. Reload stale tabs. Keep JSON backups before moving sites or clearing browser data. No accounts, notifications or live sync.

## Import & export

`formats.js` processes files locally. Choose all tasks or one list when exporting. Imports up to 20 MB are reviewed before saving. Non-JSON imports create new tasks, including duplicates; choose a destination list or use lists in the file. Undated tasks appear under All tasks, not Today.

- Daylist JSON: task/list backup. Adds missing task IDs, merges lists by name, excludes settings and undo history.
- CSV and XLSX: use Title, Name or Task in row one. Optional Status (Done, Completed or Yes for finished), Owner, List, Notes, Start date and Due date (YYYY-MM-DD), Time (HH:mm), Starred, Subtasks (semicolon-separated titles or JSON array). Select one worksheet per import. Other columns are ignored. CSV output escapes potential formulas.
- Notion: export Markdown & CSV, unzip, then import a database CSV or choose Convert CSV to Excel for a standalone XLSX with all columns as text, skipping blank rows. No workspace access, formulas, relation behavior, views or attachments. Import Daylist CSV in Notion as a flat table.
- Markdown: exchange `.md` checklists with Obsidian, Joplin or Notion. `##` headings are lists, `- [ ]` and `- [x]` are tasks, deeper checkboxes flatten to one subtask level. Not a full note, vault or JEX converter. Use JSON for fidelity.

Local dependencies: Lucide, Papa Parse, DM Sans, SheetJS CE 0.20.3 (SheetJS-LICENSE.txt). Next: exercise round trips with representative files, cross-browser storage quotas and mobile downloads before publishing.
