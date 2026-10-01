import 'package:flutter/material.dart';
import '../../core/api.dart';
import '../../core/config.dart';
import '../../widgets/common.dart';
import 'chat.dart';
import 'rating.dart';

const _flow = [
  'PENDING',
  'ACCEPTED',
  'ON_THE_WAY',
  'ARRIVED',
  'STARTED',
  'COMPLETED'
];

class TrackingScreen extends StatefulWidget {
  final String id;
  final bool fresh;
  const TrackingScreen({super.key, required this.id, this.fresh = false});
  @override
  State<TrackingScreen> createState() => _TrackState();
}

class _TrackState extends State<TrackingScreen> {
  Map? req;
  bool loading = true;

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

  Future<void> _cancel() async {
    final reason =
        await askText(context, 'سبب الإلغاء', hint: 'اكتب السبب…');
    if (reason == null || reason.isEmpty) return;
    try {
      await Api.cancel(widget.id, reason);
      _load();
    } catch (e) {
      if (mounted) showErr(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return Scaffold(
          appBar: AppBar(title: const Text('تتبع الطلب')),
          body: const Center(child: CircularProgressIndicator()));
    }
    if (req == null) {
      return Scaffold(
          appBar: AppBar(title: const Text('تتبع الطلب')),
          body: const Center(child: Text('تعذر التحميل')));
    }
    final st = (req!['status'] ?? '').toString();
    final idx = _flow.indexOf(st);
    final tech = req!['providerId'] is Map ? req!['providerId'] : null;
    final canCancel =
        ['PENDING', 'ACCEPTED', 'ON_THE_WAY'].contains(st);

    return Scaffold(
      appBar: AppBar(
          title: Text(AppConfig.shortId(req!['_id']?.toString()))),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(16), children: [
          if (widget.fresh)
            const Card(
                color: Color(0xFFECFDF5),
                child: Padding(
                    padding: EdgeInsets.all(12),
                    child: Text('✅ تم إرسال طلبك بنجاح',
                        style: TextStyle(
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF065F46))))),
          Row(children: [
            StatusChip(status: st),
            const Spacer(),
            if (canCancel)
              TextButton(
                  onPressed: _cancel,
                  child: const Text('إلغاء الطلب',
                      style: TextStyle(color: Colors.red))),
          ]),
          const SizedBox(height: 12),
          // Stepper
          Row(
            children: List.generate(_flow.length * 2 - 1, (i) {
              if (i.isOdd) {
                final done = idx >= (i + 1) ~/ 2;
                return Expanded(
                    child: Container(
                        height: 3,
                        color: done
                            ? Colors.green
                            : Colors.grey.shade300));
              }
              final si = i ~/ 2;
              final done = idx >= si;
              final active = idx == si;
              return CircleAvatar(
                  radius: 13,
                  backgroundColor: done
                      ? Colors.green
                      : active
                          ? const Color(0xFF00685F)
                          : Colors.grey.shade300,
                  child: Text('${si + 1}',
                      style: const TextStyle(
                          fontSize: 11, color: Colors.white)));
            }),
          ),
          const SizedBox(height: 6),
          Text(statusAr[st] ?? st,
              textAlign: TextAlign.center,
              style:
                  const TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 12),
          if (tech != null)
            Card(
                child: ListTile(
                    leading: TechAvatar(
                        tech: Map<String, dynamic>.from(tech)),
                    title: Text(
                        (tech['name'] ?? 'الفني').toString(),
                        style: const TextStyle(
                            fontWeight: FontWeight.w700)),
                    subtitle: const Text('فني موثّق ✓'))),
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
                            'الدفع: ${(req!['paymentMethod'] ?? 'cash') == 'wallet' ? '📱 محفظة بضمان' : '💵 كاش'}'),
                        if (req!['agreedPrice'] != null)
                          Text(
                              'السعر المتفق: ${req!['agreedPrice']} ج',
                              style: const TextStyle(
                                  fontWeight: FontWeight.w800)),
                        if (req!['rejectionReason'] != null)
                          Text(
                              'سبب الرفض: ${req!['rejectionReason']}',
                              style: const TextStyle(
                                  color: Colors.red)),
                      ]))),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(
                child: OutlinedButton.icon(
                    icon: const Icon(Icons.chat),
                    label: const Text('الشات'),
                    onPressed: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                            builder: (_) =>
                                ChatScreen(requestId: widget.id))))),
            const SizedBox(width: 8),
            if (st == 'COMPLETED')
              Expanded(
                  child: ElevatedButton(
                      onPressed: () => Navigator.push(
                          context,
                          MaterialPageRoute(
                              builder: (_) => RatingScreen(
                                  id: widget.id))).then((_) => _load()),
                      child: const Text('قيّم الخدمة ⭐'))),
          ]),
        ]),
      ),
    );
  }
}
