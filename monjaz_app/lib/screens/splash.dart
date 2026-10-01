import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/theme.dart';
import '../state/app_state.dart';
import 'auth/login.dart';
import 'customer/home.dart';
import 'provider/dashboard.dart';
import 'admin/dashboard.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});
  @override
  State<SplashScreen> createState() => _SplashState();
}

class _SplashState extends State<SplashScreen> {
  @override
  void initState() {
    super.initState();
    _go();
  }

  Future<void> _go() async {
    final st = context.read<AppState>();
    await st.init();
    await Future.delayed(const Duration(milliseconds: 900));
    if (!mounted) return;
    Widget next = const LoginScreen();
    if (st.loggedIn) {
      next = st.role == 'provider'
          ? const ProviderDashboard()
          : st.role == 'admin'
              ? const AdminDashboard()
              : const CustomerHome();
    }
    Navigator.pushReplacement(
        context, MaterialPageRoute(builder: (_) => next));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: monjazGreenDark,
      body: Center(
        child: Column(mainAxisSize: MainAxisSize.min, children: const [
          Icon(Icons.handyman, size: 72, color: Colors.white),
          SizedBox(height: 12),
          Text('مُنجَز',
              style: TextStyle(
                  fontSize: 40,
                  fontWeight: FontWeight.w800,
                  color: Colors.white)),
          SizedBox(height: 6),
          Text('خدماتك المنزلية… أسهل وأسرع',
              style: TextStyle(color: Colors.white70)),
          SizedBox(height: 24),
          CircularProgressIndicator(color: Colors.white),
        ]),
      ),
    );
  }
}
