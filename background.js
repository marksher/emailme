// Webmail compose deeplinks, keyed by the id the options page saves as
// "provider". With provider "auto" the saved address's domain picks one;
// domains ending in "." are prefix matches (e.g. "yahoo." covers yahoo.com,
// yahoo.co.uk, ...). p.to / p.subject / p.body are URI-encoded; p.mailto is
// a fully encoded mailto: URI for providers whose compose endpoint accepts one.
const PROVIDERS = {
  gmail: {
    domains: ["gmail.com", "googlemail.com"],
    // /u/N/ picks which signed-in Google account composes (0 = the first).
    compose: (p) =>
      `https://mail.google.com/mail/u/${p.googleAccount}/?view=cm&fs=1&to=${p.to}&su=${p.subject}&body=${p.body}`,
  },
  outlook: {
    domains: ["outlook.", "hotmail.", "live.", "msn.com"],
    compose: (p) =>
      `https://outlook.live.com/mail/deeplink/compose?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  "outlook-work": {
    // Microsoft 365 work/school accounts — custom domains, so never auto-picked.
    domains: [],
    compose: (p) =>
      `https://outlook.office.com/mail/deeplink/compose?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  yahoo: {
    domains: ["yahoo.", "ymail.com", "rocketmail.com"],
    compose: (p) =>
      `https://compose.mail.yahoo.com/?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  aol: {
    domains: ["aol.com", "aim.com"],
    compose: (p) =>
      `https://mail.aol.com/d/compose/?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  proton: {
    domains: ["proton.me", "protonmail.com", "protonmail.ch", "pm.me"],
    compose: (p) => `https://mail.proton.me/${p.mailto}`,
  },
  zoho: {
    domains: ["zoho.com", "zohomail.com"],
    compose: (p) =>
      `https://mail.zoho.com/mail/compose.do?extsrc=mailto&mode=compose&ct=${p.mailto}`,
  },
  fastmail: {
    domains: ["fastmail.com", "fastmail.fm"],
    compose: (p) =>
      `https://www.fastmail.com/action/compose/?to=${p.to}&subject=${p.subject}&body=${p.body}`,
  },
  yandex: {
    domains: ["yandex.", "ya.ru"],
    compose: (p) => `https://mail.yandex.com/compose?mailto=${p.mailto}`,
  },
};

const DEFAULTS = {
  emailAddress: "",
  provider: "auto",
  googleAccount: 0,
  subjectTemplate: "{title}",
  bodyTemplate: "{url}",
};

function providerForAddress(address) {
  const at = address.lastIndexOf("@");
  if (at < 1) return null;
  const domain = address.slice(at + 1).toLowerCase();
  return (
    Object.values(PROVIDERS).find((p) =>
      p.domains.some((d) => (d.endsWith(".") ? domain.startsWith(d) : domain === d))
    ) || null
  );
}

// null means "use the system mail handler".
function resolveProvider(settings) {
  if (settings.provider === "system") return null;
  if (settings.provider !== "auto" && PROVIDERS[settings.provider]) {
    return PROVIDERS[settings.provider];
  }
  return settings.emailAddress ? providerForAddress(settings.emailAddress) : null;
}

function fillTemplate(template, fallback, tab) {
  return (template.trim() ? template : fallback)
    .replaceAll("{title}", tab.title || "")
    .replaceAll("{url}", tab.url || "");
}

function composeUrl(provider, settings, subject, body) {
  const address = settings.emailAddress;
  const to = encodeURIComponent(address);
  const su = encodeURIComponent(subject);
  const bo = encodeURIComponent(body);
  return provider.compose({
    to: to,
    subject: su,
    body: bo,
    mailto: encodeURIComponent(`mailto:${address}?subject=${su}&body=${bo}`),
    googleAccount: Math.max(0, parseInt(settings.googleAccount, 10) || 0),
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

// Opens the compose window (or system mail handler) for one message.
function sendEmail(tab, settings, subject, body) {
  // No saved address is a normal, expected state — this is a quick
  // share, not an account you have to set up first. A chosen mail
  // service still opens its webmail compose with nobody filled in.
  const provider = resolveProvider(settings);
  if (provider) {
    chrome.tabs.create({
      url: composeUrl(provider, settings, subject, body),
      openerTabId: tab.id,
    });
  } else {
    // System mail app chosen, or "auto" with no matching webmail — hand
    // off to the system mail handler. Navigating the current tab to
    // mailto: launches the handler without leaving the page or creating
    // a blank tab; an empty recipient just opens compose with nobody
    // filled in, ready for whoever this quick share is going to.
    const mailto = `mailto:${settings.emailAddress}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    chrome.tabs.update(tab.id, { url: mailto });
  }
  flashBadge(tab.id);
}

function withSettings(callback) {
  chrome.storage.sync.get(DEFAULTS, function (settings) {
    settings.emailAddress = (settings.emailAddress || "").trim();
    callback(settings);
  });
}

chrome.action.onClicked.addListener(function (tab) {
  withSettings(function (settings) {
    const subject = fillTemplate(settings.subjectTemplate, DEFAULTS.subjectTemplate, tab);
    const body = fillTemplate(settings.bodyTemplate, DEFAULTS.bodyTemplate, tab);
    sendEmail(tab, settings, subject, body);
  });
});

// --- Right-click: email the highlighted text ---------------------------

const MENU_ID = "email-selection";
// Webmail compose links break at a few thousand characters of URL, so very
// long selections are cut rather than failing to open at all.
const MAX_BODY_CHARS = 6000;
const MAX_SUBJECT_CHARS = 60;

chrome.runtime.onInstalled.addListener(function () {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Email selection",
    contexts: ["selection"],
  });
});

// Subject for a selection on a page with no web URL: its first sentence,
// cut at a word boundary to about MAX_SUBJECT_CHARS.
function summarize(text) {
  const flat = text.replace(/\s+/g, " ").trim();
  const sentence = (flat.match(/^.*?[.!?](?=\s|$)/) || [flat])[0];
  if (sentence.length <= MAX_SUBJECT_CHARS) return sentence;
  const cut = sentence.slice(0, MAX_SUBJECT_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.-]+$/, "") + "…";
}

// Chrome's info.selectionText drops line breaks, so read the selection from
// the page itself when we're allowed to; fall back to selectionText on pages
// scripts can't run in (PDF viewer, chrome:// pages, the Web Store).
function readSelection(tab, info, callback) {
  chrome.scripting.executeScript(
    {
      target: { tabId: tab.id, frameIds: [info.frameId || 0] },
      func: () => window.getSelection().toString(),
    },
    function (results) {
      const fromPage = !chrome.runtime.lastError && results && results[0] && results[0].result;
      callback(fromPage && fromPage.trim() ? fromPage : info.selectionText || "");
    }
  );
}

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId !== MENU_ID || !tab) return;
  readSelection(tab, info, function (selection) {
    let body = selection.trim();
    if (!body) return;
    if (body.length > MAX_BODY_CHARS) body = body.slice(0, MAX_BODY_CHARS).trimEnd() + "…";
    const url = info.pageUrl || tab.url || "";
    const subject = /^https?:/i.test(url) && tab.title ? tab.title : summarize(body);
    withSettings(function (settings) {
      sendEmail(tab, settings, subject, body);
    });
  });
});
