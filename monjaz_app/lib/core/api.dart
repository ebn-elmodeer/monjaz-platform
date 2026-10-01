import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'config.dart';

class ApiException implements Exception {
  final String message;
  final int? status;
  ApiException(this.message, [this.status]);
  @override
  String toString() => message;
}

/// Single gateway to the backend (mirrors the website's ApiService).
class Api {
  static final Dio _dio = Dio(BaseOptions(
    baseUrl: AppConfig.apiBase,
    connectTimeout: const Duration(seconds: 15),
    receiveTimeout: const Duration(seconds: 15),
    headers: {'Accept': 'application/json'},
  ));

  static Future<String?> _token() async {
    final p = await SharedPreferences.getInstance();
    return p.getString(AppConfig.tokenKey);
  }

  static Future<Options> _opts({bool json = true}) async {
    final t = await _token();
    final h = <String, dynamic>{};
    if (json) h['Content-Type'] = 'application/json';
    if (t != null && t.isNotEmpty) h['Authorization'] = 'Bearer $t';
    return Options(headers: h);
  }

  static Never _throw(DioException e) {
    var msg = 'تعذر الاتصال بالسيرفر';
    int? st = e.response?.statusCode;
    try {
      final d = e.response?.data;
      if (d is Map && d['message'] != null) msg = d['message'].toString();
    } catch (_) {}
    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout) {
      msg = 'السيرفر لا يستجيب — تحقق من الاتصال';
    }
    throw ApiException(msg, st);
  }

  static Future<dynamic> get(String path, [Map<String, dynamic>? q]) async {
    try {
      final r = await _dio.get(path,
          queryParameters: q, options: await _opts(json: false));
      return r.data is Map ? r.data['data'] ?? r.data : r.data;
    } on DioException catch (e) {
      _throw(e);
    }
  }

  static Future<dynamic> getRaw(String path, [Map<String, dynamic>? q]) async {
    try {
      final r = await _dio.get(path,
          queryParameters: q, options: await _opts(json: false));
      return r.data;
    } on DioException catch (e) {
      _throw(e);
    }
  }

  static Future<dynamic> post(String path, [dynamic body]) async {
    try {
      final r = await _dio.post(path, data: body, options: await _opts());
      final d = r.data;
      return d is Map && d.containsKey('data') ? d['data'] : d;
    } on DioException catch (e) {
      _throw(e);
    }
  }

  static Future<dynamic> postForm(String path, FormData form) async {
    try {
      final r = await _dio.post(path, data: form,
          options: await _opts(json: false));
      final d = r.data;
      return d is Map && d.containsKey('data') ? d['data'] : d;
    } on DioException catch (e) {
      _throw(e);
    }
  }

  static Future<dynamic> patch(String path, [dynamic body]) async {
    try {
      final r = await _dio.patch(path, data: body, options: await _opts());
      final d = r.data;
      return d is Map && d.containsKey('data') ? d['data'] : d;
    } on DioException catch (e) {
      _throw(e);
    }
  }

  // ---------- Auth ----------
  static Future<Map<String, dynamic>> login(String phone, String pw) async {
    final d = await post('/auth/login', {'phone': phone, 'password': pw});
    return Map<String, dynamic>.from(d as Map);
  }

  static Future<Map<String, dynamic>> registerCustomer(
      String name, String phone, String pw) async {
    final d = await post('/auth/register/customer', {
      'name': name, 'phone': phone, 'password': pw, 'confirmPassword': pw
    });
    return Map<String, dynamic>.from(d as Map);
  }

  // ---------- Services / Providers ----------
  static Future<List> services() async =>
      List.from(await get('/services') as List? ?? []);

  static Future<Map<String, dynamic>> searchProviders(
      Map<String, dynamic> q) async {
    final raw = await getRaw('/providers', q);
    final m = Map<String, dynamic>.from(raw as Map);
    return {
      'items': List.from(m['data'] ?? []),
      'total': (m['pagination']?['total']) ?? (m['data']?.length ?? 0),
    };
  }

  static Future<Map<String, dynamic>> providerById(String id) async =>
      Map<String, dynamic>.from(await get('/providers/$id') as Map);

  // ---------- Requests ----------
  static Future<Map<String, dynamic>> createRequest({
    required String providerId,
    required String serviceId,
    required String description,
    required Map<String, dynamic> address,
    required Map<String, dynamic> preferredTime,
    required String paymentMethod,
    List<String> imagePaths = const [],
  }) async {
    final form = FormData.fromMap({
      'providerId': providerId,
      'serviceId': serviceId,
      'description': description,
      'address': jsonEncode(address),
      'preferredTime': jsonEncode(preferredTime),
      'paymentMethod': paymentMethod,
      for (var i = 0; i < imagePaths.length && i < 3; i++)
        'images': await MultipartFile.fromFile(imagePaths[i]),
    });
    final d = await postForm('/requests', form);
    return Map<String, dynamic>.from(d as Map);
  }

  static Future<List> myRequests() async =>
      List.from(await get('/requests/my') as List? ?? []);

  static Future<Map<String, dynamic>> requestById(String id) async =>
      Map<String, dynamic>.from(await get('/requests/$id') as Map);

  static Future<void> accept(String id) async =>
      await post('/requests/$id/accept');
  static Future<void> reject(String id, String reason) async =>
      await post('/requests/$id/reject', {'rejectionReason': reason});
  static Future<void> updateStatus(String id, String status) async =>
      await patch('/requests/$id/status', {'status': status});
  static Future<void> cancel(String id, String reason) async =>
      await patch('/requests/$id/cancel', {'reason': reason});
  static Future<void> rate(String id, int rating, String comment) async =>
      await post('/requests/$id/rating',
          {'rating': rating, 'comment': comment});

  // ---------- Chat ----------
  static Future<Map<String, dynamic>> getOrCreateConv(String reqId) async =>
      Map<String, dynamic>.from(
          await post('/conversations/$reqId') as Map);
  static Future<List> messages(String convId) async =>
      List.from(await get('/conversations/$convId/messages') as List? ?? []);
  static Future<void> sendMessage(String convId, String text) async =>
      await postForm('/conversations/$convId/messages',
          FormData.fromMap({'text': text}));

  // ---------- Notifications ----------
  static Future<List> notifications() async =>
      List.from(await get('/notifications') as List? ?? []);
  static Future<void> markRead(String id) async =>
      await patch('/notifications/$id/read');
  static Future<void> markAllRead() async =>
      await patch('/notifications/read-all');

  // ---------- Provider self ----------
  static Future<Map<String, dynamic>> myProviderProfile() async =>
      Map<String, dynamic>.from(await get('/providers/me') as Map);
  static Future<void> setAvailability(String v) async =>
      await patch('/providers/me/availability', {'availability': v});
  static Future<dynamic> providerStats() async =>
      await get('/providers/dashboard/stats');
  static Future<List> providerIncoming() async => List.from(
      await get('/providers/dashboard/requests/incoming') as List? ?? []);
  static Future<List> providerActive() async => List.from(
      await get('/providers/dashboard/requests/active') as List? ?? []);
  static Future<List> providerCompleted() async => List.from(
      await get('/providers/dashboard/requests/completed') as List? ?? []);

  // ---------- Session ----------
  static Future<void> saveSession(String token, Map user) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(AppConfig.tokenKey, token);
    await p.setString(AppConfig.userKey, jsonEncode(user));
  }

  static Future<void> clearSession() async {
    final p = await SharedPreferences.getInstance();
    await p.remove(AppConfig.tokenKey);
    await p.remove(AppConfig.userKey);
  }

  static Future<Map<String, dynamic>?> currentUser() async {
    final p = await SharedPreferences.getInstance();
    final s = p.getString(AppConfig.userKey);
    if (s == null) return null;
    try {
      return Map<String, dynamic>.from(jsonDecode(s) as Map);
    } catch (_) {
      return null;
    }
  }
}
