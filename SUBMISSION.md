# Chrome Web Store submission — Email This Page v2.0

Upload package: run `./zip.sh` → `email-this-page.zip`

## Listing copy

**Name:** Email This Page

**Summary (≤132 chars, same as manifest description):**
Share the current page by email — opens your webmail compose window (Gmail, Outlook, Yahoo & more) with the title and link.

**Detailed description:**
One click on the toolbar icon opens an email compose window for the page
you're reading — composed right in your browser, not your desktop mail app.
No setup required.

Optionally save a default address in Options so it's always filled in for
you — handy for sending to yourself. When you click the icon, the extension
opens your webmail's compose window with the page title as the subject and
the link as the body, based on that address:

- Gmail / googlemail
- Outlook, Hotmail, Live, MSN
- Yahoo, Ymail, Rocketmail
- AOL / AIM
- Proton Mail
- Zoho Mail
- Fastmail
- Yandex Mail

Addresses the extension can't map to a webmail service (custom domains,
iCloud) fall back to your system's default mail app.

No accounts, no tracking, no data leaves your browser.

## Single-purpose statement

Shares the current tab (title + URL) by email via the user's webmail compose
page or system mail handler.

## Permission justifications

- **activeTab** — read the title and URL of the page the user is sharing, at
  the moment they click the toolbar icon. No background access to browsing.
- **storage** — save the user's Options settings (destination email
  address, mail service, Google account number, subject/message templates)
  in Chrome sync storage so they don't need re-entering.

No host permissions, no content scripts, no remote code.

## Data-use disclosure (privacy tab)

- Collects: the email address and settings the user enters in Options. Stored only in
  `chrome.storage.sync` (the user's own Chrome profile sync). Never
  transmitted to the developer or any third party.
- Page title/URL are placed into a compose URL opened in the user's own
  browser session; the extension itself sends nothing anywhere.
- Answers: does NOT sell data, does NOT use data for unrelated purposes,
  does NOT transfer data for creditworthiness/lending.
