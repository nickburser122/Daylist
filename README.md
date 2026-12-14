# Daylist

Open `/index.html` on HTTPS or localhost. No build required. Not deployed; no public URL. Source reference: https://github.com/nickburser122/To-Do (snapshot in `original/`, HTML stored as text). Daylist is a new implementation, not a migration of Gov To Do. The source repository does not contain the old browser's saved tasks.

Today shows tasks by due day, a week picker and daily completion. Search, Upcoming, Starred, All tasks, Completed, conditional Overdue and editable lists are in the sidebar. Click a title to edit ownership, notes, dates, time and subtasks. An owner is a label, not an account. Settings renames the default owner and can remove unedited examples. N adds; / or Ctrl/Cmd K searches; Ctrl/Cmd Z undoes up to 30 recent operations in the current tab.

`app.js` renders 80 records initially per view. `worker.js` handles IndexedDB (`daylist` v1, `items` store: config with lists/name/version and tasks by id), filtering, sorting, undo and file processing. Records are local to each browser origin. Concurrent changes require reloading stale tabs. Keep JSON backups before clearing browser data or moving sites. No live sync, accounts, notifications or external APIs.

Import & export accepts Daylist JSON task/list backups (adds missing IDs, merges lists by name, does not restore preferences) or flat CSV up to 20 MB. Unzip Notion exports first. CSV adds rows including duplicates. Use Title/Name/Task, Owner, Status, List, Notes, Start date and Due date (YYYY-MM-DD), Time (HH:mm), Starred, Subtasks (semicolon-separated titles or JSON array). Notion views, formulas, relations, pages and attachments are not recreated. Export CSV for spreadsheets. Libraries: Lucide, Papa Parse, DM Sans (local copies).

Next: verify browser workflows, storage quotas, accessibility and Web Vitals with representative data before publishing. A Gov To Do data converter would require checking the actual backup format and mapping assignments.
