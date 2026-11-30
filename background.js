// Maps the saved address's domain to a webmail compose deeplink so mail is
// written in the browser, not the OS mail app. Domains ending in "." are
// prefix matches (e.g. "yahoo." covers yahoo.com, yahoo.co.uk, ...).
// p.to / p.subject / p.body are URI-encoded; p.mailto is a fully encoded
// mailto: URI for providers whose compose endpoint accepts one.
const PROVIDERS = [
  {
    domains: ["gmail.com", "googlemail.com"],
    compose: (p) =>
      `https://mail.google.com/mail/?view=cm&fs=1&to=${p.to}&su=${p.subject}&body=${p.body}`,
  },
  {
    domains: ["outlook.", "hotmail.", "live.", "msn.com"],
    compose: (p) =>
      `https://outlook.live.com/mail/deeplink/compose?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  {
    domains: ["yahoo.", "ymail.com", "rocketmail.com"],
    compose: (p) =>
      `https://compose.mail.yahoo.com/?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  {
    domains: ["aol.com", "aim.com"],
    compose: (p) =>
      `https://mail.aol.com/d/compose/?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  {
    domains: ["proton.me", "protonmail.com", "protonmail.ch", "pm.me"],
    compose: (p) => `https://mail.proton.me/${p.mailto}`,
  },
  {
    domains: ["zoho.com", "zohomail.com"],
    compose: (p) =>
      `https://mail.zoho.com/mail/compose.do?extsrc=mailto&mode=compose&ct=${p.mailto}`,
  },
  {
    domains: ["fastmail.com", "fastmail.fm"],
    compose: (p) =>
      `https://www.fastmail.com/action/compose/?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  {
    domains: ["yandex.", "ya.ru"],
    compose: (p) => `https://mail.yandex.com/compose?mailto=${p.mailto}`,
  },
];

function composeUrl(emailAddress, subject, body) {
  const address = emailAddress.trim();
  const at = address.lastIndexOf("@");
  if (at < 1) return null;
  const domain = address.slice(at + 1).toLowerCase();
  const provider = PROVIDERS.find((p) =>
    p.domains.some((d) => (d.endsWith(".") ? domain.startsWith(d) : domain === d))
  );
  if (!provider) return null;

  const to = encodeURIComponent(address);
  const su = encodeURIComponent(subject);
  const bo = encodeURIComponent(body);
  return provider.compose({
    to: to,
    subject: su,
    body: bo,
    mailto: encodeURIComponent(`mailto:${address}?subject=${su}&body=${bo}`),
  });
}

// Brief badge flash on the toolbar icon so a click gets an answer without
// opening anything extra — same instant-feedback idea as QEY's save button.
function flashBadge(tabId) {
  const target = { tabId };
  chrome.action.setBadgeText({ text: "✓", ...target });
  chrome.action.setBadgeBackgroundColor({ color: "#3B8F5C", ...target });
  setTimeout(() => chrome.action.setBadgeText({ text: "", ...target }), 1500);
}

chrome.action.onClicked.addListener(function (tab) {
  chrome.storage.sync.get("emailAddress", function (data) {
    const emailAddress = (data.emailAddress || "").trim();
    const subject = tab.title || "";
    const body = tab.url || "";
    // No saved address is a normal, expected state now — this is a quick
    // share, not an account you have to set up first.
    const url = emailAddress ? composeUrl(emailAddress, subject, body) : null;
    if (url) {
      chrome.tabs.create({ url: url, openerTabId: tab.id });
    } else {
      // No webmail mapping for this domain (or no address at all) — hand
      // off to the system mail handler. Navigating the current tab to
      // mailto: launches the handler without leaving the page or creating
      // a blank tab; an empty recipient just opens compose with nobody
      // filled in, ready for whoever this quick share is going to.
      const mailto = `mailto:${emailAddress}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(body)}`;
      chrome.tabs.update(tab.id, { url: mailto });
    }
    flashBadge(tab.id);
  });
});
