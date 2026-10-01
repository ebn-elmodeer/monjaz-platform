import 'package:flutter/foundation.dart';
import '../core/api.dart';

/// Global app state: session + cached lists.
class AppState extends ChangeNotifier {
  Map<String, dynamic>? user;
  bool ready = false;

  String get role => (user?['role'] ?? '').toString();
  bool get loggedIn => user != null;

  Future<void> init() async {
    user = await Api.currentUser();
    ready = true;
    notifyListeners();
  }

  Future<void> login(String phone, String pw) async {
    final d = await Api.login(phone, pw);
    final token = (d['token'] ?? '').toString();
    final u = Map<String, dynamic>.from(d['user'] as Map? ?? {});
    await Api.saveSession(token, u);
    user = u;
    notifyListeners();
  }

  Future<void> registerCustomer(
      String name, String phone, String pw) async {
    final d = await Api.registerCustomer(name, phone, pw);
    final token = (d['token'] ?? '').toString();
    final u = Map<String, dynamic>.from(d['user'] as Map? ?? {});
    await Api.saveSession(token, u);
    user = u;
    notifyListeners();
  }

  Future<void> logout() async {
    await Api.clearSession();
    user = null;
    notifyListeners();
  }
}
