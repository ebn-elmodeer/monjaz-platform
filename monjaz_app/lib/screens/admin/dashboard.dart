import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/api.dart';
import '../../state/app_state.dart';
import '../auth/login.dart';

class AdminDashboard extends StatefulWidget {
  const AdminDashboard({super.key});
  @override
  State<AdminDashboard> createState() => _AdmState();
}

class _AdmState extends State<AdminDashboard> {
  dynamic stats;
  List pending = [];
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final s = await Api.get('/admin/dashboard/stats');
      List p = [];
      try {
        final r = await Api.getRaw('/admin/providers',
            {'verificationStatus': 'pending', 'limit': 50});
        final m = Map<String, dynamic>.from(r as Map);
        final d = m['data'];
        p = d is Map && d['providers'] is List
            ? d['providers'] as List
            : (d is List ? d : []);
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        stats = s;
        pending = p;
        loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => loading = false);
    }
  }

  Widget _kpi(String v, String label) => Expanded(
          child: Card(
              child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(children: [
                    Text(v,
                        style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF00685F))),
                    Text(label,
                        style:
                            const TextStyle(fontSize: 12)),
                  ]))));

  @override
  Widget build(BuildContext context) {
    final m = stats is Map
        ? Map<String, dynamic>.from(stats)
        : <String, dynamic>{};
    final users = m['users'] is Map ? m['users'] : {};
    final reqs = m['requests'] is Map ? m['requests'] : {};
    return Scaffold(
      appBar: AppBar(title: const Text('لوحة الإدارة'), actions: [
        IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () async {
              await context.read<AppState>().logout();
              if (!context.mounted) return;
              Navigator.pushAndRemoveUntil(
                  context,
                  MaterialPageRoute(
                      builder: (_) => const LoginScreen()),
                  (_) => false);
            }),
      ]),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                  padding: const EdgeInsets.all(14),
                  children: [
                    Row(children: [
                      _kpi('${users['total'] ?? '-'}',
                          'مستخدمين'),
                      _kpi('${users['providers'] ?? '-'}',
                          'فنيون'),
                      _kpi('${reqs['total'] ?? '-'}', 'طلبات'),
                    ]),
                    const SizedBox(height: 8),
                    const Text('طابور التوثيق',
                        style: TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w800)),
                    if (pending.isEmpty)
                      const Padding(
                          padding: EdgeInsets.all(12),
                          child: Text('لا يوجد طلبات توثيق معلقة ✅')),
                    ...pending.map((p) => Card(
                            child: ListTile(
                          title: Text(
                              (p['name'] ??
                                      p['userName'] ??
                                      'فني')
                                  .toString(),
                              style: const TextStyle(
                                  fontWeight:
                                      FontWeight.w700)),
                          subtitle: Text(
                              'قومي: ${p['nationalId'] ?? '—'}'),
                          trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                IconButton(
                                    icon: const Icon(
                                        Icons.check,
                                        color: Colors.green),
                                    onPressed: () async {
                                      try {
                                        await Api.patch(
                                            '/admin/providers/${p['_id']}/verification',
                                            {
                                              'verificationStatus':
                                                  'approved'
                                            });
                                        _load();
                                      } catch (_) {}
                                    }),
                                IconButton(
                                    icon: const Icon(
                                        Icons.close,
                                        color: Colors.red),
                                    onPressed: () async {
                                      try {
                                        await Api.patch(
                                            '/admin/providers/${p['_id']}/verification',
                                            {
                                              'verificationStatus':
                                                  'rejected'
                                            });
                                        _load();
                                      } catch (_) {}
                                    }),
                              ]),
                        ))),
                  ])),
    );
  }
}
