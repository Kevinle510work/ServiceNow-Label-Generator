(function () {
  "use strict";

  var settingsLink = document.getElementById("settings-link");

  settingsLink.addEventListener("click", function (e) {
    e.preventDefault();
    var current = localStorage.getItem("sdlg_bulk_sn_base") || "https://nvidia.service-now.com";
    var newUrl = prompt("Enter your ServiceNow instance URL:", current);
    if (newUrl && newUrl.trim()) {
      newUrl = newUrl.trim().replace(/\/+$/, "");
      localStorage.setItem("sdlg_bulk_sn_base", newUrl);
      alert("ServiceNow URL updated to:\n" + newUrl);
    }
  });
}());
