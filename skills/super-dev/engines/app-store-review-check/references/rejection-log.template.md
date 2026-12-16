# Rejection log (your copy)

Copy this file to `rejection-log.md` (which is gitignored) and keep your own history
here. Every time an app is rejected, add a row: the specifics are what make the next
submission pass. The skill reads this file when it exists, so your own past rejections
feed back into Mode A.

> Keep it private. Do not commit `rejection-log.md` with real app names, IDs or reviewer
> text if you plan to make your fork public.

## How to use it

- After each rejection, add a row below and, if it revealed a new rule, a line under
  "Standing rules".
- Before each submission, skim the table for the category you are shipping.

## Rejection history

| Date | App | Guideline | What Apple said (short) | Root cause | Fix | Resubmit result |
|------|-----|-----------|-------------------------|------------|-----|-----------------|
|      |     |           |                         |            |     |                 |

## Standing rules (lessons you never want to repeat)

- (example) Localize the display name per language so it shares a word with the store name (2.3.8).
- (example) Never ship with a dormant feature flag; remove the code or turn it on (2.5.19).
-
