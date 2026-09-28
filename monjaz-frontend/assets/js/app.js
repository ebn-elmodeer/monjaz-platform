document.addEventListener("DOMContentLoaded", () => {
  const heroSearchForm = document.getElementById("heroSearchForm");

  if (heroSearchForm) {
    heroSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const service = document.getElementById("searchService").value;
      const area = document.getElementById("searchArea").value.trim();

      if (!service && !area) {
        alert("يرجى اختيار خدمة أو إدخال المنطقة للبحث");
        return;
      }

      const queryParams = new URLSearchParams();
      if (service) queryParams.append("service", service);
      if (area) queryParams.append("area", area);

      window.location.href = `pages/customer/providers.html?${queryParams.toString()}`;
    });
  }
});
