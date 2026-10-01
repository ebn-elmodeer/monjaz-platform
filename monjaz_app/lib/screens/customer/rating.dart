import 'package:flutter/material.dart';
import '../../core/api.dart';
import '../../widgets/common.dart';

class RatingScreen extends StatefulWidget {
  final String id;
  const RatingScreen({super.key, required this.id});
  @override
  State<RatingScreen> createState() => _RateState();
}

class _RateState extends State<RatingScreen> {
  int stars = 5;
  final comment = TextEditingController();
  bool busy = false;
  bool done = false;

  Future<void> _send() async {
    setState(() => busy = true);
    try {
      await Api.rate(widget.id, stars, comment.text.trim());
      if (mounted) setState(() => done = true);
    } catch (e) {
      if (mounted) showErr(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (done) {
      return Scaffold(
        appBar: AppBar(title: const Text('شكراً')),
        body: const Center(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(Icons.check_circle,
              size: 72, color: Colors.green),
          SizedBox(height: 12),
          Text('شكراً! تقييمك وصل للفني ⭐',
              style:
                  TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
        ])),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('قيّم الخدمة')),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        const Center(
            child: Text('إيه رأيك في الشغل؟',
                style: TextStyle(
                    fontSize: 18, fontWeight: FontWeight.w800))),
        const SizedBox(height: 12),
        Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var i = 1; i <= 5; i++)
                IconButton(
                    iconSize: 40,
                    icon: Icon(i <= stars
                        ? Icons.star
                        : Icons.star_border),
                    color: Colors.amber.shade700,
                    onPressed: () =>
                        setState(() => stars = i)),
            ]),
        const SizedBox(height: 12),
        TextField(
            controller: comment,
            maxLines: 4,
            maxLength: 500,
            decoration: const InputDecoration(
                labelText: 'تعليق (اختياري)',
                hintText: 'احكيلنا عن تجربتك…')),
        const SizedBox(height: 16),
        ElevatedButton(
            onPressed: busy ? null : _send,
            child: busy
                ? const CircularProgressIndicator(color: Colors.white)
                : const Text('إرسال التقييم')),
      ]),
    );
  }
}
