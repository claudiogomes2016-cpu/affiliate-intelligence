-- Integration platforms include Google Ads (the enum keeps its historical name).
-- Kept in its own migration: a new enum value cannot be used in the transaction that adds it.
alter type public.affiliate_platform add value if not exists 'google_ads';
