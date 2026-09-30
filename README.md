# Gov To Do

A personal-first task tracker, stored in the browser. The app opens on **Today** — your own list — instead of a spreadsheet of everything.

## What's new
- **Today** (default screen, key `1`)
  - Pick yourself once. Quick add assigns tasks to you, and the rail badge counts what's due for you.
  - Progress ring for today, a day streak, and a 4-month heatmap of completions.
  - **Focus**: star up to 3 things. Focus resets each day.
  - Overdue triage: "Move all to today" or "Spread over the week". Every action can be undone.
  - Next-7-days load bars (click one to jump to the calendar) and Up next.
  - Quick add syntax: `!` high, `!!` critical, `#cat` category, and a trailing `tomorrow` / weekday / `غداً`.
- **Matrix** (key `2`)
  - Per-person Eisenhower quadrants: Do now, Schedule, Knock out, Later.
  - Important = high or critical. Urgent = due within 2 days.
  - Drag between quadrants to change priority and date. Each quadrant has its own add box.
  - **Team grid** shows a heat table of each person's quadrant counts, overdue items and 7-day completions.
- **Calendar** (key `3`)
  - Month or week view, filtered by person. Drag chips to reschedule.
  - Click a day to see its agenda and add tasks straight to that day.
  - Unscheduled tray: drag in or out to remove or set a date.
  - Weekend is Fri/Sat. On phones, days show dots.
- Checking something off plays a small burst and shows a toast with how many items are left.

The original features are unchanged: All/category lists, branches, Insights, Team, import/export, Sheets sync, palette (Ctrl/⌘K), and undo.

## Entry
`index.html`. Optional hashes: `#today`, `#matrix`, `#calendar`, `#all`, `#team`, `#overview`.

## Data
- `localStorage.governance_tracker_v3` stores groups, staff and items (unchanged).
- `localStorage.govtodo_focus_v1` stores who "me" is, the daily focus stars, and calendar/matrix preferences.

## Ideas next
- Recurring tasks
- Time-of-day blocks in week view
- Browser notifications for items due today
