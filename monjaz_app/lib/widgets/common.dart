import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../core/config.dart';
import '../core/theme.dart';

class Stars extends StatelessWidget {
  final double value;
  final double size;
  const Stars({super.key, required this.value, this.size = 14});
  @override
  Widget build(BuildContext context) {
    return Row(mainAxisSize: MainAxisSize.min, children: [
      for (var i = 1; i <= 5; i++)
        Icon(i <= value.round() ? Icons.star : Icons.star_border,
            size: size,
            color: i <= value.round()
                ? Colors.amber.shade700
                : Colors.grey.shade400),
      const SizedBox(width: 4),
      Text(value.toStringAsFixed(1),
          style: const TextStyle(
              fontSize: 12, fontWeight: FontWeight.w700)),
    ]);
  }
}

class VerifiedBadge extends StatelessWidget {
  const VerifiedBadge({super.key});
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
      decoration: BoxDecoration(
          color: const Color(0xFFECFDF5),
          border: Border.all(color: const Color(0xFFA7F3D0)),
          borderRadius: BorderRadius.circular(999)),
      child: const Text('موثّق ✓',
          style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: Color(0xFF065F46))),
    );
  }
}

class TechAvatar extends StatelessWidget {
  final Map tech;
  final double radius;
  const TechAvatar({super.key, required this.tech, this.radius = 26});
  @override
  Widget build(BuildContext context) {
    final img = AppConfig.imgUrl(
        (tech['profileImage'] ?? tech['image'] ?? '').toString());
    final name = (tech['name'] ?? tech['userName'] ?? '?').toString();
    if (img.isEmpty) {
      return CircleAvatar(
          radius: radius,
          backgroundColor: monjazTeal.withOpacity(0.15),
          child: Text(name.isNotEmpty ? name[0] : '?',
              style: TextStyle(
                  fontWeight: FontWeight.w800,
                  color: monjazGreen,
                  fontSize: radius * 0.8)));
    }
    return CircleAvatar(
        radius: radius, backgroundImage: CachedNetworkImageProvider(img));
  }
}

class StatusChip extends StatelessWidget {
  final String status;
  const StatusChip({super.key, required this.status});
  @override
  Widget build(BuildContext context) {
    final label = statusAr[status] ?? status;
    Color bg = Colors.grey.shade200;
    Color fg = Colors.black87;
    if (status == 'COMPLETED' || status == 'RATED') {
      bg = const Color(0xFFECFDF5);
      fg = const Color(0xFF065F46);
    } else if (status == 'REJECTED' || status == 'CANCELLED') {
      bg = const Color(0xFFFEE2E2);
      fg = const Color(0xFF991B1B);
    } else if (status == 'PENDING') {
      bg = const Color(0xFFFEF3C7);
      fg = const Color(0xFF92400E);
    } else {
      bg = const Color(0xFFE0F2F1);
      fg = monjazGreenDark;
    }
    return Container(
        padding:
            const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
            color: bg, borderRadius: BorderRadius.circular(999)),
        child: Text(label,
            style: TextStyle(
                fontSize: 12, fontWeight: FontWeight.w700, color: fg)));
  }
}

void showErr(BuildContext ctx, Object e) {
  ScaffoldMessenger.of(ctx).showSnackBar(
      SnackBar(content: Text(e.toString()), backgroundColor: Colors.red.shade700));
}

Future<String?> askText(BuildContext ctx, String title,
    {String hint = '', int maxLines = 3}) async {
  final c = TextEditingController();
  return showDialog<String>(
    context: ctx,
    builder: (_) => AlertDialog(
      title: Text(title,
          style:
              const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
      content: TextField(
          controller: c,
          maxLines: maxLines,
          decoration: InputDecoration(hintText: hint)),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('إلغاء')),
        ElevatedButton(
            style: ElevatedButton.styleFrom(minimumSize: const Size(90, 40)),
            onPressed: () => Navigator.pop(ctx, c.text.trim()),
            child: const Text('تأكيد')),
      ],
    ),
  );
}
