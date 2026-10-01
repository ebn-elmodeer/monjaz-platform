import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/api.dart';
import '../../core/config.dart';
import '../../state/app_state.dart';
import '../../widgets/common.dart';
import '../auth/login.dart';

class ProviderDashboard extends StatefulWidget {
  const ProviderDashboard({super.key});
  @override
  State<ProviderDashboard> createState() => _DashState();
}

class _DashState extends State<ProviderDashboard>
    with SingleTickerProviderStateMixin {
  late TabController tab;
  Map? profile;
  dynamic stats;
  List incoming = [];
  List active = [];
  List completed = [];
  bool loading = true;

  @override
  void initState() {
    super.initState();
    tab = TabController(length: 3, vsync: this);
    _load();
  }

  Future<void> _load() async {
    try {
      final p = await Api.myProviderProfile();
      dynamic st;
      try {
        st = await Api.providerStats();
      } catch (_) {}
      final inc = await Api.providerIncoming();
      final act = await Api.providerActive();
      final comp = await Api.providerCompleted();
      if (!mounted) return;
      setState(() {
        profile = p;
        stats = st;
        incoming = inc;
        active = act;
        completed = comp;
        loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => loading = false);
      showErr(context, e);
    }
  }

  Future<void> _toggleAvail() async {
    final cur = (profile?['availability'] ?? 'available').toString();
    final next = cur == 'available' ? 'busy' : 'available';
    try {
      await Api.setAvailability(next);
      _load();
    } catch (e) {
      if (mounted) showErr(context, e);
    }
  }

  Widget _reqCard(Map r) {
    return Card(
      margin:
          const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      child: ListTile(
        title: Text((r['description'] ?? '').toString(),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style:
                const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(AppConfig.shortId(r['_id']?.toString())),
              const SizedBox(height: 4),
              StatusChip(
                  status: (r['status'] ?? '').toString()),
            ]),
        trailing:
            const Icon(Icons.arrow_back_ios, size: 16),
        onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
                builder: (_) => ProviderRequestScreen(
                    id: r['_id'].toString()))).then((_) => _load()),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('لوحة الفني'),
        actions: [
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
        bottom: TabBar(controller: tab, tabs: const [
          Tab(text: 'واردة'),
          Tab(text: 'نشطة'),
          Tab(text: 'مكتملة'),
        ]),
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : Column(children: [
              Padding(
                padding: const EdgeInsets.all(12),
                child: Card(
                    child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Row(children: [
                          Expanded(
                              child: Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.start,
                                  children: [
                                Text(
                                    (profile?['verificationStatus'] ??
                                            'pending') ==
                                            'approved'
                                        ? 'موثّق ✓'
                                        : 'قيد المراجعة ⏳',
                                    style: const TextStyle(
                                        fontWeight:
                                            FontWeight.w800)),
                                Text(
                                    'التقييم: ${(profile?['averageRating'] ?? '-')} (${profile?['reviewsCount'] ?? 0})'),
                              ])),
                          ElevatedButton(
                              style: ElevatedButton.styleFrom(
                                  minimumSize:
                                      const Size(110, 40)),
                              onPressed: _toggleAvail,
                              child: Text(
                                  (profile?['availability'] ??
                                              'available') ==
                                          'available'
                                      ? 'متاح 🟢'
                                      : 'مشغول 🔴')),
                        ]))),
              ),
              Expanded(
                child: TabBarView(controller: tab, children: [
                  RefreshIndicator(
                      onRefresh: _load,
                      child: incoming.isEmpty
                          ? const Center(
                              child: Text('لا توجد طلبات واردة'))
                          : ListView(
                              children:
                                  incoming.map((r) => _reqCard(r)).toList())),
                  active.isEmpty
                      ? const Center(
                          child: Text('لا توجد طلبات نشطة'))
                      : ListView(
                          children:
                              active.map((r) => _reqCard(r)).toList()),
                  completed.isEmpty
                      ? const Center(
                          child: Text('لا توجد طلبات مكتملة'))
                      : ListView(
                          children: completed
                              .map((r) => _reqCard(r))
                              .toList()),
                ]),
              ),
            ]),
    );
  }
}

class ProviderRequestScreen extends StatefulWidget {
  final String id;
  const ProviderRequestScreen({super.key, required this.id});
  @override
  State<ProviderRequestScreen> createState() => _PRState();
}

class _PRState extends State<ProviderRequestScreen> {
  Map? req;
  bool loading = true;

  // next status per current
  static const _next = {
    'ACCEPTED': 'ON_THE_WAY',
    'ON_THE_WAY': 'ARRIVED',
    'ARRIVED': 'STARTED',
    'STARTED': 'COMPLETED',
  };
  static const _nextLabel = {
    'ACCEPTED': 'أنا في الطريق 🛵',
    'ON_THE_WAY': 'وصلت 📍',
    'ARRIVED': 'بدء الشغل 🔧',
    'STARTED': 'إتمام ✅',
  };

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.requestById(widget.id);
      if (!mounted) return;
      setState(() {
        req = r;
        loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => loading = false);
      showErr(context, e);
    }
  }

  Future<void> _do(Future<void> Function() fn) async {
    try {
      await fn();
      _load();
    } catch (e) {
      if (mounted) showErr(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return Scaffold(
          appBar: AppBar(title: const Text('الطلب')),
          body:
              const Center(child: CircularProgressIndicator()));
    }
    if (req == null) {
      return Scaffold(
          appBar: AppBar(title: const Text('الطلب')),
          body: const Center(child: Text('تعذر التحميل')));
    }
    final st = (req!['status'] ?? '').toString();
    return Scaffold(
      appBar: AppBar(
          title: Text(AppConfig.shortId(req!['_id']?.toString()))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        StatusChip(status: st),
        const SizedBox(height: 8),
        Card(
            child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                    crossAxisAlignment:
                        CrossAxisAlignment.start,
                    children: [
                      Text((req!['description'] ?? '').toString(),
                          style: const TextStyle(
                              fontWeight: FontWeight.w700)),
                      const Divider(),
                      Text(
                          'الدفع: ${(req!['paymentMethod'] ?? 'cash') == 'wallet' ? '📱 محفظة' : '💵 كاش'}'),
                      if (req!['agreedPrice'] != null)
                        Text('السعر: ${req!['agreedPrice']} ج'),
                    ]))),
        const SizedBox(height: 12),
        if (st == 'PENDING') ...[
          Row(children: [
            Expanded(
                child: ElevatedButton(
                    onPressed: () =>
                        _do(() => Api.accept(widget.id)),
                    child: const Text('قبول ✓'))),
            const SizedBox(width: 8),
            Expanded(
                child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.red),
                    onPressed: () async {
                      final r = await askText(
                          context, 'سبب الرفض');
                      if (r != null && r.isNotEmpty) {
                        _do(() =>
                            Api.reject(widget.id, r));
                      }
                    },
                    child: const Text('رفض'))),
          ]),
        ],
        if (_next.containsKey(st))
          ElevatedButton(
              onPressed: () =>
                  _do(() => Api.updateStatus(widget.id, _next[st]!)),
              child: Text(_nextLabel[st]!)),
      ]),
    );
  }
}
