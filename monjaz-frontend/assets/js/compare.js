class CompareManager {
  static getSelectedProviders() {
    try { return JSON.parse(localStorage.getItem(CONFIG.COMPARE_KEY) || "[]"); }
    catch (e) { return []; }
  }
  static addProvider(p) {
    const list = this.getSelectedProviders();
    if (list.length >= 3) { toast("يمكن مقارنة 3 مقدمي خدمة كحد أقصى.", "error"); return false; }
    if (list.some((x) => String(x._id || x.id) === String(p._id || p.id))) { toast("هذا الفني موجود بالفعل في المقارنة.", "info"); return false; }
    list.push({ _id: String(p._id || p.id), name: p.name, experienceYears: p.experienceYears, inspectionFee: p.inspectionFee, rating: p.rating ?? p.averageRating ?? 0, reviewsCount: p.reviewsCount, availability: p.availability, serviceAreas: p.serviceAreas || [] });
    localStorage.setItem(CONFIG.COMPARE_KEY, JSON.stringify(list));
    toast("تمت إضافة " + p.name + " للمقارنة.");
    document.querySelectorAll("#compareCount").forEach((el) => (el.innerText = list.length));
    return true;
  }
  static removeProvider(id) {
    const list = this.getSelectedProviders().filter((x) => String(x._id) !== String(id));
    localStorage.setItem(CONFIG.COMPARE_KEY, JSON.stringify(list));
  }
  static clear() { localStorage.removeItem(CONFIG.COMPARE_KEY); }
}
