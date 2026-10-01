import 'package:flutter/material.dart';
import '../../core/api.dart';
import '../../widgets/common.dart';
import 'request_service.dart';

class ProviderDetailsScreen extends StatefulWidget {
  final String id;
  const ProviderDetailsScreen({super.key, required this.id});
  @override
  State<ProviderDetailsScreen> createState() => _DetState();
}

class _DetState extends State<ProviderDetailsScreen> {
  Map? tech;
  List reviews = [];
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final t = await Api.providerById(widget.id);
      List rv = [];
      try {
        final r = await Api.get('/providers/${widget.id}/reviews');
        rv = r is List ? r : (r['data'] is List ? r['data'] : []);
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        tech = t;
        reviews = rv;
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
      appBar: AppBar(title: const Text('ملف الفني')),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : tech == null
              ? const Center(child: Text('تعذر التحميل'))
              : ListView(padding: const EdgeInsets.all(16), children: [
                  Row(children: [
                    TechAvatar(tech: tech!, radius: 34),
                    const SizedBox(width: 12),
                    Expanded(
                        child: Column(
                            crossAxisAlignment:
                                CrossAxisAlignment.start,
                            children: [
                          Row(children: [
                            Expanded(
                                child: Text(
                                    (tech!['name'] ??
                                            tech!['userName'] ??
                                            'فني')
                                        .toString(),
                                    style: const TextStyle(
                                        fontSize: 19,
                                        fontWeight:
                                            FontWeight.w800))),
                            const VerifiedBadge(),
                          ]),
                          Stars(
                              value: ((tech!['averageRating'] ??
                                          0) as num)
                                      .toDouble(),
                              size: 16),
                          Text(
                              'خبرة ${tech!['experienceYears'] ?? '-'} سنين • ${(tech!['reviewsCount'] ?? 0)} تقييم',
                              style: const TextStyle(
                                  color: Colors.grey)),
                        ])),
                  ]),
                  const SizedBox(height: 12),
                  Card(
                      child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                              crossAxisAlignment:
                                  CrossAxisAlignment.start,
                              children: [
                                Text(
                                    (tech!['bio'] ?? 'فني موثّق بالبطاقة والسيلفي')
                                        .toString()),
                                const Divider(),
                                Text(
                                    'مناطق العمل: ${((tech!['serviceAreas'] ?? []) as List).join('، ')}'),
                                Text(
                                    'رسوم الكشف: ${tech!['inspectionFee'] ?? '-'} ج'),
                              ]))),
                  const SizedBox(height: 8),
                  const Text('آراء العملاء',
                      style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800)),
                  ...reviews.take(10).map((r) => Card(
                          child: ListTile(
                        title: Stars(
                            value:
                                ((r['rating'] ?? 5) as num).toDouble()),
                        subtitle:
                            Text((r['comment'] ?? '').toString()),
                      ))),
                  if (reviews.isEmpty)
                    const Padding(
                        padding: EdgeInsets.all(8),
                        child: Text('لا توجد تقييمات بعد',
                            style: TextStyle(color: Colors.grey))),
                  const SizedBox(height: 80),
                ]),
      bottomSheet: tech == null
          ? null
          : Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                  color: Colors.white,
                  boxShadow: [
                    BoxShadow(
                        color: Colors.black.withOpacity(0.08),
                        blurRadius: 10,
                        offset: const Offset(0, -2))
                  ]),
              child: ElevatedButton(
                  onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                          builder: (_) => RequestServiceScreen(
                              tech: tech!))),
                  child: const Text('اطلب الفني ده ←'))),
    );
  }
}
