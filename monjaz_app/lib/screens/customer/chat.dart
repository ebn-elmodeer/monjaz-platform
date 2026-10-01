import 'package:flutter/material.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:shared_preferences/shared_preferences.dart';
import '../../core/api.dart';
import '../../core/config.dart';
import '../../widgets/common.dart';

class ChatScreen extends StatefulWidget {
  final String requestId;
  const ChatScreen({super.key, required this.requestId});
  @override
  State<ChatScreen> createState() => _ChatState();
}

class _ChatState extends State<ChatScreen> {
  String? convId;
  List msgs = [];
  final input = TextEditingController();
  io.Socket? socket;
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      final conv = await Api.getOrCreateConv(widget.requestId);
      convId = conv['_id'].toString();
      final m = await Api.messages(convId!);
      final p = await SharedPreferences.getInstance();
      final token = p.getString(AppConfig.tokenKey) ?? '';
      socket = io.io(
          AppConfig.serverBase,
          io.OptionBuilder()
              .setTransports(['websocket'])
              .setAuth({'token': token})
              .build());
      socket!.on('connect', (_) {
        socket!.emit('conversation:join', {'conversationId': convId});
      });
      socket!.on('message:new', (_) => _reload());
      if (!mounted) return;
      setState(() {
        msgs = m;
        loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => loading = false);
      showErr(context, e);
    }
  }

  Future<void> _reload() async {
    if (convId == null) return;
    try {
      final m = await Api.messages(convId!);
      if (mounted) setState(() => msgs = m);
    } catch (_) {}
  }

  Future<void> _send() async {
    final t = input.text.trim();
    if (t.isEmpty || convId == null) return;
    input.clear();
    try {
      await Api.sendMessage(convId!, t);
      _reload();
    } catch (e) {
      if (mounted) showErr(context, e);
    }
  }

  @override
  void dispose() {
    try {
      if (convId != null) {
        socket?.emit('conversation:leave',
            {'conversationId': convId});
      }
      socket?.disconnect();
    } catch (_) {}
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('شات الطلب')),
      body: Column(children: [
        Expanded(
          child: loading
              ? const Center(child: CircularProgressIndicator())
              : msgs.isEmpty
                  ? const Center(
                      child: Text('ابدأ الكلام مع الفني 👋'))
                  : ListView.builder(
                      reverse: true,
                      padding: const EdgeInsets.all(12),
                      itemCount: msgs.length,
                      itemBuilder: (_, i) {
                        final m = msgs[msgs.length - 1 - i];
                        final mine = m['isMine'] == true;
                        return Align(
                          alignment: mine
                              ? Alignment.centerLeft
                              : Alignment.centerRight,
                          child: Container(
                            margin: const EdgeInsets.symmetric(
                                vertical: 4),
                            padding: const EdgeInsets.symmetric(
                                horizontal: 14, vertical: 10),
                            constraints: BoxConstraints(
                                maxWidth:
                                    MediaQuery.of(context)
                                            .size
                                            .width *
                                        0.75),
                            decoration: BoxDecoration(
                              color: mine
                                  ? const Color(0xFF00685F)
                                  : Colors.grey.shade200,
                              borderRadius: BorderRadius.circular(
                                  14),
                            ),
                            child: Text(
                                (m['text'] ?? '').toString(),
                                style: TextStyle(
                                    color: mine
                                        ? Colors.white
                                        : Colors.black87)),
                          ),
                        );
                      },
                    ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(8),
            child: Row(children: [
              Expanded(
                  child: TextField(
                      controller: input,
                      decoration: const InputDecoration(
                          hintText: 'اكتب رسالة…',
                          border: OutlineInputBorder(
                              borderRadius: BorderRadius.all(
                                  Radius.circular(24)))),
                      onSubmitted: (_) => _send())),
              const SizedBox(width: 8),
              CircleAvatar(
                  backgroundColor: const Color(0xFF00685F),
                  child: IconButton(
                      icon: const Icon(Icons.send,
                          color: Colors.white, size: 18),
                      onPressed: _send)),
            ]),
          ),
        ),
      ]),
    );
  }
}
