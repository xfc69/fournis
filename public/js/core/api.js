window.AppApi = {
  async json(url, options = {}) {
    const response = await fetch(url, options);
    const data = await response.json();
    return { response, data };
  },
};
