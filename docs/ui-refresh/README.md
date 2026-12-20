# Atelier UI refresh (branch `ui-atelier`)

Screenshots at 1280 px and 390 px, taken from a local copy with the seed data:
landing, login, portal overview, portal events list, portal guests, admin orders and the
public RSVP form (Minimal template).

## What changed

- **Tokens** (`src/app/globals.css`): paper, card, band, rule, burgundy, deep burgundy, nav hover,
  wax seal, gold, gold on dark, ink, muted, plus status tones. The old landing and dashboard colour
  blocks are gone; the older sage token names now point at this palette.
- **Shared components** (`src/components/atelier/ui.tsx`): Button (primary, outline, text link),
  StatusPill, ProgressBar, PageHeader, LedgerSection, Panel, inputs, Notice, WaxSeal, Loading.
- **Customer portal**: deep burgundy bar with the gold YIDO mark, event tabs and the account;
  tabs scroll on phones. New overview with countdown, publish strip and ledger sections
  (next steps, answers, package, details, tools), all from existing endpoints. The other
  portal pages use the tokens, Garamond titles and square hairline surfaces.
- **Auth, help, legal, admin, invitation shell, landing leftovers**: as in the commit messages.
- `npm run lint` now passes (the 28 old errors are fixed; 3 old warnings remain).
- The e2e tests can run on other ports (`E2E_WEB_PORT`, `E2E_API_PORT`, `E2E_SMTP_PORT`,
  `E2E_INBOX_PORT`); defaults are unchanged.

## Left alone

- The invitation templates and their sections, template previews and template accent colours.
  These are the only places with raw hex outside `globals.css`.
- API contracts, entitlements and server code.
- The services queue and PDF upload from the admin mockup (backlog §2.4, §9).
- A "Made with YIDO" footer: none exists yet, and showing it correctly needs the public
  invitation response to say whether branding is removed (an API change).
