import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/api.dart';
import '../../widgets/common.dart';
import 'tracking.dart';

class RequestServiceScreen extends StatefulWidget {
  final Map tech;
  const RequestServiceScreen({super.key, required this.tech});
  @override
  State<RequestServiceScreen> createState() => _ReqState();
}

class _ReqState extends State<RequestServiceScreen> {
  List services = [];
  String? serviceId;
  final desc = TextEditingController();
  final gov = TextEditingController(text: 'القاهرة');
  final city = TextEditingController();
  final area = TextEditingController();
  final street = TextEditingController();
  final building = TextEditingController();
  final date = TextEditingController();
  String paym = 'cash';
  List<String> images = [];
  bool busy = false;
  bool review = false;

  @override
  void initState() {
    super.initState();
    Api.services().then((s) {
      if (!mounted) return;
      setState(() {
        services = s;
        final tids = widget.tech['serviceIds'];
        if (tids is List && tids.isNotEmpty) {
          serviceId = tids.first.toString();
        } else if (s.isNotEmpty) {
          serviceId = s.first['_id'].toString();
        }
      });
    }).catchError((e) {
      if (mounted) showErr(context, e);
    });
  }

  Future<void> _pick() async {
    if (images.length >= 3) return;
    final f = await ImagePicker()
        .pickImage(source: ImageSource.gallery, imageQuality: 70);
    if (f != null) setState(() => images.add(f.path));
  }

  Future<void> _send() async {
    if (serviceId == null ||
        desc.text.trim().isEmpty ||
        city.text.trim().isEmpty) {
      showErr(context, 'كمّل الوصف والعنوان والخدمة');
      return;
    }
    setState(() => busy = true);
    try {
      final r = await Api.createRequest(
        providerId: widget.tech['_id'].toString(),
        serviceId: serviceId!,
        description: desc.text.trim(),
        address: {
          'governorate': gov.text.trim(),
          'city': city.text.trim(),
          'area': area.text.trim(),
          'street': street.text.trim(),
          'building': building.text.trim(),
        },
        preferredTime: {
          'date': date.text.trim().isEmpty
              ? DateTime.now()
                  .add(const Duration(days: 1))
                  .toIso8601String()
              : date.text.trim(),
          'timeFrom': '10:00',
          'timeTo': '18:00',
        },
        paymentMethod: paym,
        imagePaths: images,
      );
      if (!mounted) return;
      Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(
              builder: (_) => TrackingScreen(id: r['_id'].toString(), fresh: true)),
          (x) => x.isFirst);
    } catch (e) {
      if (mounted) showErr(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('طلب خدمة')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (!review) ...[
          const Text('الخدمة',
              style: TextStyle(fontWeight: FontWeight.w800)),
          DropdownButton<String>(
            value: serviceId,
            isExpanded: true,
            items: services
                .map<DropdownMenuItem<String>>((s) =>
                    DropdownMenuItem(
                        value: s['_id'].toString(),
                        child: Text((s['name'] ?? '').toString())))
                .toList(),
            onChanged: (v) => setState(() => serviceId = v),
          ),
          const SizedBox(height: 8),
          TextField(
              controller: desc,
              maxLines: 3,
              decoration: const InputDecoration(
                  labelText: 'اوصف العطل *',
                  hintText: 'مثال: تسريب تحت حوض المطبخ')),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(
                child: TextField(
                    controller: gov,
                    decoration: const InputDecoration(
                        labelText: 'المحافظة'))),
            const SizedBox(width: 8),
            Expanded(
                child: TextField(
                    controller: city,
                    decoration: const InputDecoration(
                        labelText: 'المدينة *'))),
          ]),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(
                child: TextField(
                    controller: area,
                    decoration: const InputDecoration(
                        labelText: 'المنطقة'))),
            const SizedBox(width: 8),
            Expanded(
                child: TextField(
                    controller: street,
                    decoration: const InputDecoration(
                        labelText: 'الشارع'))),
          ]),
          const SizedBox(height: 8),
          TextField(
              controller: building,
              decoration: const InputDecoration(
                  labelText: 'العمارة / علامة مميزة')),
          const SizedBox(height: 8),
          TextField(
              controller: date,
              decoration: const InputDecoration(
                  labelText: 'المعاد المفضل',
                  hintText: 'YYYY-MM-DD')),
          const SizedBox(height: 8),
          const Text('الدفع',
              style: TextStyle(fontWeight: FontWeight.w800)),
          RadioListTile(
              value: 'cash',
              groupValue: paym,
              title: const Text('💵 كاش بعد المعاينة'),
              onChanged: (v) => setState(() => paym = v!)),
          RadioListTile(
              value: 'wallet',
              groupValue: paym,
              title: const Text('📱 محفظة بضمان المنصة (عمولة 10%)'),
              onChanged: (v) => setState(() => paym = v!)),
          const SizedBox(height: 8),
          const Text('صور العطل (حتى 3)',
              style: TextStyle(fontWeight: FontWeight.w800)),
          Wrap(spacing: 8, children: [
            ...images.map((p) => Chip(
                label: Text(p.split('/').last),
                onDeleted: () =>
                    setState(() => images.remove(p)))),
            ActionChip(
                label: const Text('+ صورة'),
                onPressed: _pick),
          ]),
          const SizedBox(height: 16),
          ElevatedButton(
              onPressed: () => setState(() => review = true),
              child: const Text('مراجعة ←')),
        ] else ...[
          Card(
              child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                      crossAxisAlignment:
                          CrossAxisAlignment.start,
                      children: [
                        Text('الفني: ${widget.tech['name'] ?? ''}',
                            style: const TextStyle(
                                fontWeight: FontWeight.w800)),
                        Text('الوصف: ${desc.text}'),
                        Text(
                            'العنوان: ${gov.text} - ${city.text} - ${area.text}'),
                        Text(
                            'الدفع: ${paym == 'wallet' ? 'محفظة بضمان' : 'كاش'}'),
                        Text('الصور: ${images.length}'),
                      ]))),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(
                child: OutlinedButton(
                    onPressed: () =>
                        setState(() => review = false),
                    child: const Text('تعديل'))),
            const SizedBox(width: 8),
            Expanded(
                child: ElevatedButton(
                    onPressed: busy ? null : _send,
                    child: busy
                        ? const CircularProgressIndicator(
                            color: Colors.white)
                        : const Text('تأكيد الإرسال'))),
          ]),
        ],
      ]),
    );
  }
}
