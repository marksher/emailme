// Keep in sync with DEFAULTS in background.js.
var DEFAULTS = {
  emailAddress: "",
  provider: "auto",
  googleAccount: 0,
  subjectTemplate: "{title}",
  bodyTemplate: "{url}",
};

var PROVIDER_HINTS = {
  auto: "Gmail, Outlook, Yahoo, AOL, Proton, Zoho, Fastmail and Yandex addresses open that webmail. Other addresses, or no address, use your computer's mail app.",
  "outlook-work": "Opens outlook.office.com, for Microsoft 365 work and school accounts.",
  system: "Opens your computer's default mail app instead of webmail.",
};

var fields = {
  emailAddress: document.getElementById("emailAddress"),
  provider: document.getElementById("provider"),
  googleAccount: document.getElementById("googleAccount"),
  subjectTemplate: document.getElementById("subjectTemplate"),
  bodyTemplate: document.getElementById("bodyTemplate"),
};
var statusEl = document.getElementById("status");
var statusTimer;

function showStatus(text, isError) {
  clearTimeout(statusTimer);
  statusEl.textContent = text;
  statusEl.classList.toggle("error", !!isError);
  if (!isError) statusTimer = setTimeout(function () { statusEl.textContent = ""; }, 2000);
}

function updateProviderUi() {
  var provider = fields.provider.value;
  document.getElementById("providerHint").textContent = PROVIDER_HINTS[provider] || "";
  document.getElementById("googleAccountRow").hidden = provider !== "gmail" && provider !== "auto";
}

function save(key) {
  var field = fields[key];
  var value = field.value;
  if (key === "emailAddress") {
    value = value.trim();
    // Blank is valid (no default recipient); otherwise it must be an address.
    if (value && !field.checkValidity()) {
      showStatus("Not saved: enter a full email address, like you@example.com.", true);
      return;
    }
  }
  if (key === "googleAccount") {
    value = Math.max(0, parseInt(value, 10) || 0);
  }
  var update = {};
  update[key] = value;
  chrome.storage.sync.set(update, function () {
    showStatus(chrome.runtime.lastError ? "Not saved: " + chrome.runtime.lastError.message : "Saved", !!chrome.runtime.lastError);
  });
}

chrome.storage.sync.get(DEFAULTS, function (data) {
  Object.keys(fields).forEach(function (key) {
    fields[key].value = data[key];
    // Selects and number fields save on change; text fields once you pause
    // typing, so a fast typist doesn't hit sync storage's write quota.
    var timer;
    fields[key].addEventListener("input", function () {
      if (key === "provider") updateProviderUi();
      clearTimeout(timer);
      timer = setTimeout(function () { save(key); }, 400);
    });
  });
  updateProviderUi();
});
