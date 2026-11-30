document.getElementById("saveButton").addEventListener("click", function () {
  var emailInput = document.getElementById("emailAddress");
  emailInput.value = emailInput.value.trim();
  // Blank is valid (no default recipient). No <form> wraps this input, so
  // the native type="email" format check never runs on its own — enforce
  // it manually for non-blank values before saving.
  if (!emailInput.checkValidity()) {
    emailInput.reportValidity();
    return;
  }
  chrome.storage.sync.set({ emailAddress: emailInput.value }, function () {
    alert(emailInput.value ? "Saved — that address will be filled in every time." : "Cleared — you'll fill in the recipient each time.");
  });
});

document.addEventListener("DOMContentLoaded", function () {
  chrome.storage.sync.get("emailAddress", function (data) {
    if (data.emailAddress) {
      document.getElementById("emailAddress").value = data.emailAddress;
    }
  });
});
