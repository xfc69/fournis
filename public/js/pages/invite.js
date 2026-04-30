const token = new URLSearchParams(window.location.search).get("token");
const inviteInfo = document.getElementById("inviteInfo");
const form = document.getElementById("activateForm");
const message = document.getElementById("message");
const errorEl = document.getElementById("error");

async function loadInvite() {
  if (!token) {
    inviteInfo.textContent = "Missing invite token.";
    form.style.display = "none";
    return;
  }
  const { response, data } = await window.AppApi.json(`/api/invites/details?token=${encodeURIComponent(token)}`);
  if (!response.ok) {
    inviteInfo.textContent = data.error || "Invalid invite.";
    form.style.display = "none";
    return;
  }
  inviteInfo.innerHTML = `Invite for <strong>${data.email}</strong>.`;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.hidden = true;
  errorEl.hidden = true;
  message.textContent = "";
  errorEl.textContent = "";

  const payload = {
    token,
    name: document.getElementById("name").value,
    password: document.getElementById("password").value,
    category: document.getElementById("category").value,
    city: document.getElementById("city").value,
    phone: document.getElementById("phone").value,
    lat: Number(document.getElementById("lat").value) || null,
    lng: Number(document.getElementById("lng").value) || null,
    description: document.getElementById("description").value,
  };

  const { response, data } = await window.AppApi.json("/api/invites/activate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    errorEl.textContent = data.error || "Activation failed.";
    errorEl.hidden = false;
    return;
  }
  message.textContent = "Account activated. Redirecting to login...";
  message.hidden = false;
  setTimeout(() => {
    window.location.href = "/login.html";
  }, 1200);
});

loadInvite();
