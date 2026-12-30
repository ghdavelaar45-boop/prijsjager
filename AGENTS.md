# KoopHelder change safety

For every change to website HTML or JavaScript, run `python3 scripts/update-security-policy.py` when reviewed scripts or inline code have changed, then `python3 scripts/update-security-policy.py --check`. Keep exact script hashes and SRI; never allow new external origins or scripts without review. Run all offline checks in .github/workflows/security-checks.yml before pushing a change. For action data changes, run node scripts/test-acties.cjs. For catalog changes, run the feed, freshness, match and retry tests before publication. Keep site layout, approved affiliate links, merchant identities and advertising agreements intact. Never invent prices or credentials. Prefer a single atomic commit, then check the actual GitHub Actions conclusion and verify published data where relevant. On failure, inspect logs, repair only the documented cause, rerun checks and preserve the last validated catalog. Never silence security checks or failure notifications to manufacture a success.

Before declaring a website UI change complete, verify the published page on desktop and at a smartphone-sized viewport, including navigation, readability, overflow, and controls. Record whether the mobile test was simulated or on a physical phone; do not claim a test that was not performed.


## Consistent editorial and design quality

- Before modifying any visible component, inspect its peers and reuse the approved shared markup, styles and interaction pattern. New guide cards must match existing card padding, width, colour, type, CTA placement and full-card click behaviour; comparable cards in a group must be visually aligned and equal height where appropriate. Avoid one-off shortcut buttons in a card grid.
- Check nearby and equivalent pages for the same issue; resolve common causes centrally, without changing unrelated approved layouts, routes, text or data.
- Use only real, permission-checked visual material or authorised original merchant/manufacturer product images; no AI-generated photos or video. Verify exact model, relevant image, price, availability and destination.
- Keep informative guide footers short (copyright plus direct contact/privacy and copyright links). Preserve the approved disclosure text exactly in the footer of commercial catalogue and offer pages and the homepage. No commercial copy elsewhere. Do not reintroduce removed guide-footnote paragraphs.
- For every user-facing link or control, test the actual destination/action, not only the URL. Compare a new card against its neighbours on narrow smartphone and desktop widths; check text wrapping, padding, alignment, accessible hit targets and overflow. Explicitly record the checks and distinguish verified live results from preview checks.
- Do not require Henri to spot predictable inconsistencies. Do not modify Instagram or Facebook, or other unrelated functionality, without specific approval.
