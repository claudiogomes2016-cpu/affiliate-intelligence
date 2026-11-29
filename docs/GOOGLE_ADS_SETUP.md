# Connecting Google Ads (one-time, about 15 minutes)

The system signs in to Google Ads with a **service account**: a robot identity that belongs to the app. There is
no login to repeat and no token that expires. You grant it access once, from Google's own screens.

Use the Google account that owns the business (abundancia.constante2026@gmail.com). A computer is easier, but a phone
in "desktop site" mode works.

> Google retired developer tokens on 2026-09-09: API access is now granted per Google Cloud project.
> Source: https://developers.google.com/google-ads/api/docs/api-policy/access-levels

## 1. Google Cloud (console.cloud.google.com)
1. Create a project named `affiliate-intelligence`. Billing is not required; the Google Ads API itself is free.
2. **APIs & Services > Library**: search **Google Ads API** and click **Enable**.
3. Open **Google Ads API Overview** for the project, expand **Upgrade access level** and click **Apply for access**
   (this is the *Explorer* level, reviewed automatically in most cases; up to 2,880 operations per day on real accounts,
   plenty for the first campaigns).
4. **IAM & Admin > Service Accounts > Create service account** (name it `ads-robot`; no roles are needed).
5. Open the new service account > **Keys > Add key > Create new key > JSON**. A `.json` file downloads.
   Copy the service account e-mail (it ends in `.iam.gserviceaccount.com`).

## 2. Google Ads (ads.google.com), in the manager account (MCC 511-308-5247)
1. **Admin > Access and security > Users > +**.
2. Paste the service account e-mail and pick **Standard** access (service accounts cannot use "Email only").
3. Click **Add account**. Access is granted immediately; there is no invitation to accept.

## 3. In the system
**Settings > Google Ads**: type the manager id (511-308-5247), paste the whole contents of the `.json` file and tap
**Save and test**. A table with the accounts under the manager account means it works. Then delete the downloaded
file from your device.

## Notes
- Keyword research through the API (`KeywordPlanIdeaService`) needs the *Basic* level, which requires brand
  verification of the Cloud project. It is not needed for the first campaign.
- Third-party guides report authorization errors on real accounts for some projects since the change. If the test
  shows "Google denied access", the message says what to check; send it to Claude.
- If the key leaks: in Google Cloud delete that key and create a new one, then paste it again.
