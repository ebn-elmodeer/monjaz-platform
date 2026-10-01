import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/api.dart';
import '../../core/config.dart';
import '../../state/app_state.dart';
import '../../widgets/common.dart';
import 'providers.dart';
import 'history.dart';
import 'notifications.dart';
import 'profile.dart';
import '../auth/login.dart';

class CustomerHome extends StatefulWidget {
  const CustomerHome({super.key});
  @override
  State<CustomerHome> createState() => _HomeState();
}

class _HomeState extends State<CustomerHome> {
  List services = [];
  List nearby = [];
  List myActive = [];
  int unread = 0;
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final s = await Api.services();
      final n = await Api.searchProviders(
          {'limit': 6, 'availability': 'available', 'sort': 'rating'});
      List mine = [];
      try {
        mine = await Api.myRequests();
      } catch (_) {}
      int un = 0;
      try {
        final nt = await Api.notifications();
        un = nt
            .where((x) => (x['isRead'] ?? false) == false)
            .length;
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        services = s;
        nearby = (n['items'] as List);
        myActive = mine
            .where((r) => !['COMPLETED', 'RATED', 'REJECTED', 'CANCELLED']
                .contains(r['status']))
            .toList();
        unread = un;
        loading = false;
      });
    } catch (e) {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AppState>().user ?? {};
    return Scaffold(
      appBar: AppBar(
        title: Text('أهلاً ${user['name'] ?? ''} 👋'),
        actions: [
          Stack(children: [
            IconButton(
                icon: const Icon(Icons.notifications_outlined),
                onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                        builder: (_) =>
                            const NotificationsScreen()))),
            if (unread > 0)
              Positioned(
                  left: 8,
                  top: 8,
                  child: CircleAvatar(
                      radius: 9,
                      backgroundColor: Colors.red,
                      child: Text('$unread',
                          style: const TextStyle(
                              fontSize: 10, color: Colors.white)))),
          ]),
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
        ],
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                if (myActive.isNotEmpty)
                  Card(
                      color: const Color(0xFFE0F2F1),
                      child: ListTile(
                          leading: const Icon(Icons.timelapse,
                              color: Color(0xFF00685F)),
                          title: Text(
                              'عندك ${myActive.length} طلب نشط',
                              style: const TextStyle(
                                  fontWeight: FontWeight.w800)),
                          subtitle: Text(AppConfig.shortId(
                              myActive.first['_id']?.toString())),
                          trailing: const Icon(Icons.arrow_back_ios,
                              size: 16),
                          onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute(
                                  builder: (_) =>
                                      const HistoryScreen())))),
                const SizedBox(height: 8),
                const Text('الخدمات',
                    style: TextStyle(
                        fontSize: 17, fontWeight: FontWeight.w800)),
                const SizedBox(height: 8),
                GridView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 4,
                            childAspectRatio: 0.85,
                            crossAxisSpacing: 8,
                            mainAxisSpacing: 8),
                    itemCount: services.length,
                    itemBuilder: (_, i) {
                      final s = services[i];
                      return InkWell(
                        onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                                builder: (_) => ProvidersScreen(
                                    serviceId:
                                        s['_id']?.toString(),
                                    serviceName:
                                        (s['name'] ?? '').toString()))),
                        child: Card(
                            child: Column(
                                mainAxisAlignment:
                                    MainAxisAlignment.center,
                                children: [
                              Text((s['icon'] ?? '🔧').toString(),
                                  style: const TextStyle(fontSize: 26)),
                              const SizedBox(height: 4),
                              Text((s['name'] ?? '').toString(),
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700)),
                            ])),
                      );
                    }),
                const SizedBox(height: 14),
                Row(
                    mainAxisAlignment:
                        MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('فنيون موثّقون',
                          style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800)),
                      TextButton(
                          onPressed: () => Navigator.push(
                              context,
                              MaterialPageRoute(
                                  builder: (_) =>
                                      const ProvidersScreen())),
                          child: const Text('عرض الكل ←')),
                    ]),
                ...nearby.map((t) => Card(
                        child: ListTile(
                      leading: TechAvatar(tech: t),
                      title: Row(children: [
                        Expanded(
                            child: Text(
                                (t['name'] ??
                                        t['userName'] ??
                                        'فني')
                                    .toString(),
                                style: const TextStyle(
                                    fontWeight: FontWeight.w700))),
                        const VerifiedBadge(),
                      ]),
                      subtitle: Stars(
                          value:
                              ((t['averageRating'] ?? 0) as num)
                                  .toDouble()),
                      trailing: const Icon(Icons.arrow_back_ios,
                          size: 16),
                      onTap: () => Navigator.push(
                          context,
                          MaterialPageRoute(
                              builder: (_) => ProvidersScreen(
                                  highlightId:
                                      t['_id']?.toString()))),
                    ))),
              ])),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: 0,
        onTap: (i) {
          if (i == 1) {
            Navigator.push(
                context,
                MaterialPageRoute(
                    builder: (_) => const HistoryScreen()));
          } else if (i == 2) {
            Navigator.push(
                context,
                MaterialPageRoute(
                    builder: (_) => const ProfileScreen()));
          }
        },
        items: const [
          BottomNavigationBarItem(
              icon: Icon(Icons.home), label: 'الرئيسية'),
          BottomNavigationBarItem(
              icon: Icon(Icons.receipt_long), label: 'طلباتي'),
          BottomNavigationBarItem(
              icon: Icon(Icons.person), label: 'حسابي'),
        ],
      ),
    );
  }
}
