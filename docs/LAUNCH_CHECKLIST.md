# First campaign: launch checklist

Living document. Owner of each step in brackets: **[Claudio]** or **[Claude]**. Tick items as they are done.

## Rules of the first test
- One platform (ClickBank), one offer, one campaign, Google Search only.
- Daily cap US$ 15, monthly cap US$ 300 (already saved in Settings). Automation stays OFF.
- Stop rule: spend of 2x the commission with no sale pauses the campaign.
- Created PAUSED, activated only after review.

## A. Choose the offer
- [ ] **[Claudio]** Pick one niche from the shortlist (or name another).
- [ ] **[Claudio]** In the ClickBank Affiliate Marketplace, for that niche, send screenshots of 3 offers: name, Gravity,
      average $/sale, and the affiliate/JV page that lists the traffic rules (Google Ads allowed? brand keywords allowed?).
- [ ] **[Claude]** Score the 3 offers (commission, refund exposure, traffic rules, policy risk) and pick one.
- [ ] **[Claude]** Compute the maximum CPC that still leaves the target margin.
- [ ] **[Claudio]** Keyword Planner screenshots for the chosen offer (volume and CPC range) until the Google Ads API is connected.

## B. Page
- [x] Traffic-tracking pull request merged (pre-sell page and offer button). Claude now merges its own pull requests (authorized by Claudio).
- [ ] **[Claudio]** Send: public contact e-mail for the site (not a work address) and the site name to show.
- [ ] **[Claude]** Write the original page content (honest review, who it is for and who it is not for). Google rejects pages that only forward to the offer.
- [ ] **[Claude]** Write the privacy, terms and contact pages (Claudio to have them reviewed by a lawyer or accountant).
- [ ] **[Claudio]** Buy a domain (about R$ 40 per year). **[Claude]** guides the DNS setup.
- [ ] **[Claude]** Register the offer and page in the system and test the click all the way to ClickBank.

## C. Google Ads
- [ ] **[Claudio]** Advertiser verification with own document (can take days: start early).
- [ ] **[Claudio]** Payment: call 0800 724 8633 (Mon-Fri 9h-19h) and ask for prepaid by Pix on the account chosen for the test.
- [ ] **[Claudio]** Confirm ClickBank payment and tax details (W-8BEN) for nickname abundcon26.
- [ ] **[Claude]** Campaign on paper: structure, exact/phrase keywords, negatives, ad copy, location settings, budget and cut rules.
- [ ] **[Claudio]** Create the campaign from that script, left PAUSED. **[Claude]** reviews it from screenshots. **[Claudio]** activates.

## D. Connect Google Ads (so the system can read results and, with approval, run campaigns)
- [ ] **[Claudio]** Follow `docs/GOOGLE_ADS_SETUP.md` (Cloud project, enable the API, Explorer access, service account key,
      add the service account to the MCC) and paste the key in Settings > Google Ads.
- [x] **[Claude]** Daily results read into the dashboard (converted from BRL to USD with the stored rate).
- [ ] **[Claude]** Campaign creation behind the Approval Center (always created paused).

## Campaign settings that protect the budget
- Location option "Presence" (people physically in the chosen countries), not "Presence or interest".
- Turn off Search Partners and Display expansion.
- Exact and phrase match only at first; negative keywords from day one.
- Never block AdsBot and never show different pages to different visitors (cloaking).

## Niche shortlist (hypotheses to verify, not recommendations of a specific offer)
Chosen because they avoid the health and money-making claims that Google restricts and because honest reviews and
comparisons are natural content for them. Sources: Google Ads policy (insufficient original content, unreliable claims)
and WordStream 2026 benchmarks (median US search CPC by industry).
1. Hobby and sports skills (golf, fishing, guitar, woodworking plans).
2. Pet training.
3. Learning languages and skills.
Avoid for now: supplements and weight loss, money-making and trading systems, dating, legal and insurance.
