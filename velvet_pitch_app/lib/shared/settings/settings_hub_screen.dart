import 'package:flutter/material.dart';

import '../theme/velvet_tokens.dart';
import '../widgets/velvet/velvet.dart';
import 'color_tokens_tab.dart';
import 'contrast_audit_tab.dart';
import 'theme_studio_tab.dart';

class SettingsHubScreen extends StatelessWidget {
  const SettingsHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: GradientScaffold(
        appBar: VelvetAppBar(
          title: 'Appearance',
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(58),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(color: context.velvet.surfaceMuted, borderRadius: BorderRadius.circular(999)),
                child: const TabBar(
                  isScrollable: false,
                  tabs: [
                    Tab(text: 'Theme', height: 40),
                    Tab(text: 'Contrast', height: 40),
                    Tab(text: 'Tokens', height: 40),
                  ],
                ),
              ),
            ),
          ),
        ),
        body: const TabBarView(children: [ThemeStudioTab(), ContrastAuditTab(), ColorTokensTab()]),
      ),
    );
  }
}
