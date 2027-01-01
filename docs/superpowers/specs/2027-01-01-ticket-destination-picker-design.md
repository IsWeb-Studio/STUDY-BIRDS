# Ticket Destination Picker Cue

## Goal

Make the destination field on the homepage boarding pass read as an interactive country picker.

## Design

- When no country is selected, show “اختر وجهتك” in Arabic and “Choose a destination” in English.
- Show a small downward chevron beside the prompt to signal that the field opens a menu.
- Keep the selected country name unchanged and hide the chevron after selection.
- Keep the existing native select and its accessible destination label.

## Verification

Run the client production build, then deploy the change and inspect the live homepage.
