# Publishing to the Chrome Web Store

Mirrors the setup already working in `quitemailingyourself/deploy/publish_extension.py` —
a Google Cloud service account authenticates via a self-signed JWT, no OAuth
consent screen, no refresh token, no expiry to manage.

## One-time setup

1. In the Chrome Web Store Developer Dashboard, open the **Email This Page**
   listing → Publisher → Settings, and add the service account's
   `client_email` as a member. (Reusing the same service account already set
   up for another extension is fine — this step only grants it access to
   *this* listing; it doesn't change its access anywhere else.)
2. Create `.env` in this repo (gitignored) with:
   ```
   CWS_KEY_PATH=/absolute/path/to/service-account-key.json
   CWS_EXTENSION_ID=<this extension's Chrome Web Store item id>
   ```
   `CWS_KEY_PATH` can point directly at the key file already used for
   another extension — no need to copy it into this repo.

## Usage

```bash
pip install -r deploy/requirements.txt   # one time, into whatever python3 you're using
python3 deploy/publish_extension.py --dry-run     # package + auth only, uploads nothing
python3 deploy/publish_extension.py               # upload the current zip.sh build, then publish
python3 deploy/publish_extension.py --no-publish  # upload as a draft without submitting for review
```

## Known expiry

This relies on the Chrome Web Store **v1.1** API, which Google is sunsetting
**2026-10-15**. v2 requires a `publishers/PUBLISHER_ID` path that individual
(non-Workspace) developer dashboards don't currently expose — check whether
that's changed before the cutoff.
