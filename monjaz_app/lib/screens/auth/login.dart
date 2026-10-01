import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../state/app_state.dart';
import '../../widgets/common.dart';
import '../customer/home.dart';
import '../provider/dashboard.dart';
import '../admin/dashboard.dart';
import 'register.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginState();
}

class _LoginState extends State<LoginScreen> {
  final phone = TextEditingController();
  final pw = TextEditingController();
  bool busy = false;

  Future<void> _submit() async {
    if (phone.text.trim().length < 11 || pw.text.isEmpty) {
      showErr(context, 'اكتب رقم الموبايل وكلمة المرور');
      return;
    }
    setState(() => busy = true);
    try {
      await context
          .read<AppState>()
          .login(phone.text.trim(), pw.text);
      if (!mounted) return;
      final role = context.read<AppState>().role;
      final next = role == 'provider'
          ? const ProviderDashboard()
          : role == 'admin'
              ? const AdminDashboard()
              : const CustomerHome();
      Navigator.pushAndRemoveUntil(context,
          MaterialPageRoute(builder: (_) => next), (_) => false);
    } catch (e) {
      if (mounted) showErr(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(20), children: [
          const SizedBox(height: 30),
          const Icon(Icons.handyman,
              size: 56, color: Color(0xFF00685F)),
          const SizedBox(height: 8),
          const Center(
              child: Text('مُنجَز',
                  style: TextStyle(
                      fontSize: 32, fontWeight: FontWeight.w800))),
          const SizedBox(height: 24),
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
                  : const Text('تسجيل الدخول')),
          TextButton(
              onPressed: () => Navigator.push(context,
                  MaterialPageRoute(
                      builder: (_) => const RegisterScreen())),
              child: const Text('معندكش حساب؟ سجل كعميل')),
        ]),
      ),
    );
  }
}
