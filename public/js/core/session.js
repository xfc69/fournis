window.AppSession = {
  getToken() {
    return localStorage.getItem("token") || "";
  },
  getRole() {
    return localStorage.getItem("role") || "";
  },
  setAuth(token, role) {
    localStorage.setItem("token", token);
    localStorage.setItem("role", role);
  },
  clear() {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
  },
  authHeaders() {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.getToken()}`,
    };
  },
};
