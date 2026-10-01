import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../state/app_state.dart';
import '../../widgets/common.dart';
import '../customer/home.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});
  @override
  State<RegisterScreen> createState() => _RegState();
}

class _RegState extends State<RegisterScreen> {
  final name = TextEditingController();
  final phone = TextEditingController();
  final pw = TextEditingController();
  bool busy = false;

  Future<void> _submit() async {
    if (name.text.trim().isEmpty ||
        phone.text.trim().length < 11 ||
        pw.text.length < 6) {
      showErr(context, 'الاسم + موبايل صحيح + كلمة مرور 6 حروف على الأقل');
      return;
    }
    setState(() => busy = true);
    try {
      await context
          .read<AppState>()
          .registerCustomer(name.text.trim(), phone.text.trim(), pw.text);
      if (!mounted) return;
      Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (_) => const CustomerHome()),
          (_) => false);
    } catch (e) {
      if (mounted) showErr(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('حساب جديد')),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        TextField(
            controller: name,
            decoration: const InputDecoration(labelText: 'الاسم')),
        const SizedBox(height: 12),
        TextField(
            controller: phone,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(
                labelText: 'رقم الموبايل', hintText: '01xxxxxxxxx')),
        const SizedBox(height: 12),
        TextField(
            controller: pw,
            obscureText: true,
            decoration:
                const InputDecoration(labelText: 'كلمة المرور')),
        const SizedBox(height: 20),
        ElevatedButton(
            onPressed: busy ? null : _submit,
            child: busy
                ? const CircularProgressIndicator(color: Colors.white)
                : const Text('إنشاء الحساب')),
      ]),
    );
  }
}
