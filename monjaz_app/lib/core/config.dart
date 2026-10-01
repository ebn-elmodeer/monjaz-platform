// ===== Monjaz App Config =====
// Local (laptop): http://10.0.2.2:5000 for Android emulator, LAN IP for real device.
// Production: Render backend (same API the website uses).
class AppConfig {
  static const String prodApi = 'https://monjaz-platform.onrender.com/api';
  static const String prodServer = 'https://monjaz-platform.onrender.com';

  // Change to `true` when running against your laptop backend.
  static const bool useLocal = false;
  // Emulator loopback. For a REAL device on same Wi-Fi use your laptop LAN IP, e.g. 192.168.1.5
  static const String localApi = 'http://10.0.2.2:5000/api';
  static const String localServer = 'http://10.0.2.2:5000';

  static String get apiBase => useLocal ? localApi : prodApi;
  static String get serverBase => useLocal ? localServer : prodServer;

  static const String tokenKey = 'monjaz_token';
  static const String userKey = 'monjaz_user';

  static String imgUrl(String? path) {
    if (path == null || path.isEmpty) return '';
    if (path.startsWith('http')) return path;
    return '$serverBase$path';
  }

  static String shortId(String? id) {
    if (id == null || id.length < 6) return '#MNZ-?';
    return '#MNZ-${id.substring(id.length - 6).toUpperCase()}';
  }
}

const statusAr = {
  'PENDING': 'في انتظار القبول',
  'ACCEPTED': 'تم القبول',
  'ON_THE_WAY': 'الفني في الطريق',
  'ARRIVED': 'الفني وصل',
  'STARTED': 'الشغل بدأ',
  'COMPLETED': 'اكتمل',
  'RATED': 'تم التقييم',
  'REJECTED': 'مرفوض',
  'CANCELLED': 'ملغي',
};
