import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/api.dart';
import '../../state/app_state.dart';
import '../../widgets/common.dart';
import '../auth/login.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfState();
}

class _ProfState extends State<ProfileScreen> {
  Map? me;
  int total = 0;
  int active = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final m = await Api.get('/auth/me');
      List mine = [];
      try {
        mine = await Api.myRequests();
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        me = m is Map ? Map<String, dynamic>.from(m) : null;
        total = mine.length;
        active = mine
            .where((r) => !['COMPLETED', 'RATED', 'REJECTED', 'CANCELLED']
                .contains(r['status']))
            .length;
      });
    } catch (e) {
      if (mounted) showErr(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final u = me ?? context.watch<AppState>().user ?? {};
    return Scaffold(
      appBar: AppBar(title: const Text('حسابي')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Card(
            child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(children: [
                  CircleAvatar(
                      radius: 30,
                      backgroundColor:
                          const Color(0xFF00685F).withOpacity(0.15),
                      child: Text(
                          ((u['name'] ?? '?').toString().isNotEmpty
                                  ? (u['name'] as String)[0]
                                  : '?')
                              .toString(),
                          style: const TextStyle(
                              fontSize: 26,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF00685F)))),
                  const SizedBox(width: 12),
                  Expanded(
                      child: Column(
                          crossAxisAlignment:
                              CrossAxisAlignment.start,
                          children: [
                        Text((u['name'] ?? '').toString(),
                            style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800)),
                        Text((u['phone'] ?? '').toString(),
                            style: const TextStyle(
                                color: Colors.grey)),
                      ])),
                ]))),
        const SizedBox(height: 8),
        Row(children: [
          Expanded(
              child: Card(
                  child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(children: [
                        Text('$total',
                            style: const TextStyle(
                                fontSize: 22,
                                fontWeight: FontWeight.w800)),
                        const Text('كل طلباتي'),
                      ])))),
          Expanded(
              child: Card(
                  child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(children: [
                        Text('$active',
                            style: const TextStyle(
                                fontSize: 22,
                                fontWeight: FontWeight.w800)),
                        const Text('طلبات نشطة'),
                      ])))),
        ]),
        const SizedBox(height: 16),
        ElevatedButton(
            style: ElevatedButton.styleFrom(
                backgroundColor: Colors.red.shade700),
            onPressed: () async {
              await context.read<AppState>().logout();
              if (!context.mounted) return;
              Navigator.pushAndRemoveUntil(
                  context,
                  MaterialPageRoute(
                      builder: (_) => const LoginScreen()),
                  (_) => false);
            },
            child: const Text('تسجيل الخروج')),
      ]),
    );
  }
}
