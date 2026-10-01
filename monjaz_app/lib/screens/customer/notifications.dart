import 'package:flutter/material.dart';
import '../../core/api.dart';
import '../../widgets/common.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NtState();
}

class _NtState extends State<NotificationsScreen> {
  List items = [];
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Api.notifications();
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

  Future<void> _readAll() async {
    try {
      await Api.markAllRead();
      _load();
    } catch (e) {
      if (mounted) showErr(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('الإشعارات'), actions: [
        TextButton(
            onPressed: _readAll,
            child: const Text('قراءة الكل',
                style: TextStyle(color: Colors.white))),
      ]),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : items.isEmpty
              ? const Center(child: Text('لا توجد إشعارات'))
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView.builder(
                      itemCount: items.length,
                      itemBuilder: (_, i) {
                        final n = items[i];
                        final read =
                            (n['isRead'] ?? false) == true;
                        return Card(
                          color: read
                              ? null
                              : const Color(0xFFE0F2F1),
                          margin: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 6),
                          child: ListTile(
                            leading: Icon(
                                read
                                    ? Icons.notifications_outlined
                                    : Icons.notifications,
                                color:
                                    const Color(0xFF00685F)),
                            title: Text(
                                (n['title'] ?? '').toString(),
                                style: const TextStyle(
                                    fontWeight:
                                        FontWeight.w700)),
                            subtitle: Text(
                                (n['message'] ?? '').toString()),
                            onTap: () async {
                              try {
                                await Api.markRead(
                                    n['_id'].toString());
                                _load();
                              } catch (_) {}
                            },
                          ),
                        );
                      }),
                ),
    );
  }
}
