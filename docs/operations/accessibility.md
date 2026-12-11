# Accessibility (WCAG 2.1 AA target)

- **Automated:** `eslint-plugin-jsx-a11y` recommended rules run in `npm run lint` and CI on every push.
- **Video:** narration captions are burned in, and `public/onboarding/medaudit-onboarding.en.vtt` provides a selectable caption track.
- **Manual checks before each release:** keyboard-only walk-through of sign-in, new audit, confirm lines, report, help paying and settings; screen reader (VoiceOver / NVDA) on the same flows; 200% zoom; colour contrast of any new colours (4.5:1 for text).
- **Known gaps to check manually:** charts on Metrics use text values next to bars; long tables on small screens scroll horizontally.
