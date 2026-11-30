#!/usr/bin/env python3
"""Package and publish the "Email This Page" extension to the Chrome Web Store.

Authenticates a Google Cloud service account (no consent screen, no 7-day
refresh-token expiry like OAuth-playground credentials) — same approach as
quitemailingyourself/deploy/publish_extension.py, which this mirrors.

Uses the v1.1 endpoints, which key off the extension id alone. Google is
sunsetting v1.1 on 2026-10-15; revisit before then (see the sibling script's
docstring for why v2 doesn't work yet for individual-publisher accounts).

Setup (one time):
  1. The service account must already be added under Publisher → Settings
     on this extension's Chrome Web Store Developer Dashboard listing.
     (Reusing an existing service account from another extension is fine —
     granting it access here doesn't affect its access elsewhere.)
  2. Point CWS_KEY_PATH at that service account's JSON key — this can be
     the same key file used for another extension; no need to copy it.

Config (repo .env, gitignored):
  CWS_KEY_PATH       path to the service-account JSON key
  CWS_EXTENSION_ID   this extension's Chrome Web Store item id (required)

Usage:
  python3 deploy/publish_extension.py --dry-run     # package + auth only
  python3 deploy/publish_extension.py               # upload, then publish
  python3 deploy/publish_extension.py --no-publish  # upload as draft
"""

import argparse
import json
import os
import pathlib
import subprocess
import sys
import time

import jwt
import requests

REPO = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://www.googleapis.com/chromewebstore/v1.1"
UPLOAD_BASE = "https://www.googleapis.com/upload/chromewebstore/v1.1"
SCOPE = "https://www.googleapis.com/auth/chromewebstore"


def fail(message: str) -> None:
    print(f"error: {message}", file=sys.stderr)
    raise SystemExit(1)


def load_env() -> None:
    """Read the repo .env without requiring python-dotenv semantics."""
    env_path = REPO / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def key_path() -> pathlib.Path:
    configured = os.environ.get("CWS_KEY_PATH")
    if not configured:
        fail("set CWS_KEY_PATH to the service-account JSON key (can point at another project's key file)")
    return pathlib.Path(configured).expanduser()


def extension_id() -> str:
    configured = os.environ.get("CWS_EXTENSION_ID")
    if not configured:
        fail("set CWS_EXTENSION_ID to this extension's Chrome Web Store item id")
    return configured


def access_token() -> str:
    """Self-signed JWT -> OAuth access token for the service account."""
    path = key_path()
    if not path.exists():
        fail(f"service-account key not found: {path}")
    key = json.loads(path.read_text())
    now = int(time.time())
    assertion = jwt.encode(
        {
            "iss": key["client_email"],
            "scope": SCOPE,
            "aud": "https://oauth2.googleapis.com/token",
            "iat": now,
            "exp": now + 3600,
        },
        key["private_key"],
        algorithm="RS256",
    )
    response = requests.post(
        "https://oauth2.googleapis.com/token",
        data={
            "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
            "assertion": assertion,
        },
        timeout=30,
    )
    if response.status_code != 200:
        fail(f"token exchange failed ({response.status_code}): {response.text[:300]}")
    print(f"authenticated as {key['client_email']}")
    return response.json()["access_token"]


def package() -> pathlib.Path:
    """Rebuild the upload package via the repo's own zip.sh (single source of truth for what ships)."""
    subprocess.run(["./zip.sh"], cwd=REPO, check=True)
    archive = REPO / "email-this-page.zip"
    if not archive.exists():
        fail("zip.sh did not produce email-this-page.zip")
    version = json.loads((REPO / "manifest.json").read_text())["version"]
    print(f"packaged v{version}: {archive} ({archive.stat().st_size // 1024}K)")
    return archive


def call(method: str, url: str, token: str, **kwargs) -> requests.Response:
    headers = {
        "Authorization": f"Bearer {token}",
        "x-goog-api-version": "2",
        **kwargs.pop("headers", {}),
    }
    response = requests.request(method, url, headers=headers, timeout=300, **kwargs)
    if response.status_code == 403:
        fail(
            "403 from the Chrome Web Store. Add the service account's "
            "client_email under Publisher → Settings in the Developer Dashboard "
            "for this specific extension."
        )
    return response


def fetch_version(ext: str, token: str, projection: str) -> str | None:
    response = call("GET", f"{BASE}/items/{ext}?projection={projection}", token)
    if response.status_code != 200:
        fail(f"fetch failed ({response.status_code}): {response.text[:300]}")
    return response.json().get("crxVersion")


def upload(ext: str, token: str, archive: pathlib.Path) -> dict:
    print("uploading…")
    response = call("PUT", f"{UPLOAD_BASE}/items/{ext}", token, data=archive.read_bytes())
    body = response.json() if response.content else {}
    state = body.get("uploadState")
    if state == "FAILURE" and any(
        e.get("error_code") == "ITEM_NOT_UPDATABLE" for e in body.get("itemError", [])
    ):
        fail(
            "the previous submission is still pending Chrome Web Store review "
            "(ITEM_NOT_UPDATABLE) — wait for it to clear, then run this again."
        )
    if response.status_code != 200 or state not in ("SUCCESS", "IN_PROGRESS"):
        fail(f"upload failed ({response.status_code}, {state}): {response.text[:500]}")
    print(f"upload {state}")
    return body


def publish(ext: str, token: str) -> dict:
    print("submitting for review…")
    response = call("POST", f"{BASE}/items/{ext}/publish", token, headers={"Content-Length": "0"})
    body = response.json() if response.content else {}
    if response.status_code != 200:
        fail(f"publish failed ({response.status_code}): {response.text[:500]}")
    print(f"submitted: {', '.join(body.get('status') or ['OK'])}")
    return body


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="package and authenticate, upload nothing")
    parser.add_argument("--no-publish", action="store_true", help="upload as a draft without submitting for review")
    args = parser.parse_args()

    load_env()
    archive = package()
    token = access_token()

    if args.dry_run:
        print("dry run: nothing uploaded")
        return

    ext = extension_id()
    print("draft version before:", fetch_version(ext, token, "DRAFT"))
    upload(ext, token, archive)
    if not args.no_publish:
        publish(ext, token)
    print("draft version now   :", fetch_version(ext, token, "DRAFT"))


if __name__ == "__main__":
    main()
