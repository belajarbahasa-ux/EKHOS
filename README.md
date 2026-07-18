# EKH OS HTML Prototype v0.6.1.9

## Corporate Language, Font & Responsive Layout Fix

### Confirmed issues

- A late CSS rule made the `body` inherit the browser default font, producing serif text.
- Task and Team tables were too wide for narrow screens and appeared cut off.
- Several Malay interface strings remained in Team badges, statistics and confirmation messages.
- Directory email addresses added visual clutter in compact views.

### Fixes

- Restored a consistent Inter/system sans-serif font across all interface elements.
- Converted Task and Team tables into responsive cards on screens below 760px.
- Added controlled panel and table padding.
- Translated remaining identified interface copy into corporate English.
- Replaced `3 ahli` with `3 members`.
- Replaced `Organisasi` with `Structure`.
- Removed email addresses from the main Team list; email remains available inside Manage Profile.
- No SQL migration is required.
