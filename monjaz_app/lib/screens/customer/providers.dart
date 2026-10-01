import 'package:flutter/material.dart';
import '../../core/api.dart';
import '../../widgets/common.dart';
import 'provider_details.dart';

class ProvidersScreen extends StatefulWidget {
  final String? serviceId;
  final String? serviceName;
  final String? highlightId;
  const ProvidersScreen(
      {super.key, this.serviceId, this.serviceName, this.highlightId});
  @override
  State<ProvidersScreen> createState() => _ProvState();
}

class _ProvState extends State<ProvidersScreen> {
  List items = [];
  bool loading = true;
  String q = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => loading = true);
    try {
      final query = <String, dynamic>{'limit': 30, 'sort': 'rating'};
      if (widget.serviceId != null) {
        query['serviceId'] = widget.serviceId!;
      }
      if (q.trim().isNotEmpty) query['search'] = q.trim();
      final r = await Api.searchProviders(query);
      if (!mounted) return;
      setState(() {
        items = r['items'] as List;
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
    return Scaffold(
      appBar: AppBar(
          title: Text(widget.serviceName ?? 'الفنيون الموثّقون')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: TextField(
            decoration: const InputDecoration(
                hintText: 'ابحث باسم الفني أو المنطقة…',
                prefixIcon: Icon(Icons.search)),
            onSubmitted: (v) {
              q = v;
              _load();
            },
          ),
        ),
        Expanded(
          child: loading
              ? const Center(child: CircularProgressIndicator())
              : items.isEmpty
                  ? const Center(child: Text('لا يوجد فنيون حالياً'))
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.builder(
                          itemCount: items.length,
                          itemBuilder: (_, i) {
                            final t = items[i];
                            return Card(
                              margin: const EdgeInsets.symmetric(
                                  horizontal: 12, vertical: 6),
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
                                              fontWeight:
                                                  FontWeight.w700))),
                                  const VerifiedBadge(),
                                ]),
                                subtitle: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Stars(
                                          value: ((t['averageRating'] ??
                                                      0) as num)
                                              .toDouble()),
                                      Text(
                                          'خبرة ${t['experienceYears'] ?? '-'} سنين • كشف ${t['inspectionFee'] ?? '-'} ج',
                                          style: const TextStyle(
                                              fontSize: 12)),
                                    ]),
                                trailing: const Icon(
                                    Icons.arrow_back_ios,
                                    size: 16),
                                onTap: () => Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                        builder: (_) =>
                                            ProviderDetailsScreen(
                                                id: t['_id']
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
