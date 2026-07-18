# Kyo & Xion Modal Review

## Xion
- Replaced centred-only modal positioning with viewport-safe top alignment.
- Added scrolling to the backdrop instead of clipping the form.
- Added sticky modal header and action controls.
- Improved behaviour on mobile and short-height windows.

## Kyo
- Confirmed the issue was CSS layout and overflow, not Supabase data.
- Added a modal-open body state to prevent competing page scrolling.
- Preserved all existing Project, Team and Task modal functions.
- app.js and storage.js passed syntax validation.
