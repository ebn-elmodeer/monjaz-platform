import 'package:flutter/material.dart';
import '../../core/api.dart';
import '../../core/config.dart';
import '../../widgets/common.dart';
import 'tracking.dart';

class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});
  @override
  State<HistoryScreen> createState() => _HistState();
}

class _HistState extends State<HistoryScreen> {
  List items = [];
  bool loading = true;
  String filter = 'all';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.myRequests();
      if (!mounted) return;
      setState(() {
        items = r;
        loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => loading = false);
      showErr(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final shown = filter == 'all'
        ? items
        : items.where((x) {
            final s = (x['status'] ?? '').toString();
            if (filter == 'active') {
              return !['COMPLETED', 'RATED', 'REJECTED', 'CANCELLED']
                  .contains(s);
            }
            return s == filter;
          }).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('طلباتي')),
      body: Column(children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.all(8),
          child: Row(children: [
            for (final f in [
              ['all', 'الكل'],
              ['active', 'نشطة'],
              ['COMPLETED', 'مكتملة'],
              ['CANCELLED', 'ملغية'],
            ])
              Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 4),
                child: ChoiceChip(
                    label: Text(f[1]),
                    selected: filter == f[0],
                    onSelected: (_) =>
                        setState(() => filter = f[0])),
              ),
          ]),
        ),
        Expanded(
          child: loading
              ? const Center(child: CircularProgressIndicator())
              : shown.isEmpty
                  ? const Center(
                      child: Text('لا توجد طلبات'))
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.builder(
                          itemCount: shown.length,
                          itemBuilder: (_, i) {
                            final r = shown[i];
                            return Card(
                              margin:
                                  const EdgeInsets.symmetric(
                                      horizontal: 12,
                                      vertical: 6),
                              child: ListTile(
                                title: Text(
                                    (r['description'] ?? '')
                                        .toString(),
                                    maxLines: 1,
                                    overflow:
                                        TextOverflow.ellipsis,
                                    style: const TextStyle(
                                        fontWeight:
                                            FontWeight.w700)),
                                subtitle: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(AppConfig.shortId(
                                          r['_id']?.toString())),
                                      const SizedBox(height: 4),
                                      StatusChip(
                                          status: (r['status'] ??
                                                  '')
                                              .toString()),
                                    ]),
                                trailing: const Icon(
                                    Icons.arrow_back_ios,
                                    size: 16),
                                onTap: () => Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                        builder: (_) =>
                                            TrackingScreen(
                                                id: r['_id']
                                                    .toString()))),
                              ),
                            );
                          }),
                    ),
        ),
      ]),
    );
  }
}
