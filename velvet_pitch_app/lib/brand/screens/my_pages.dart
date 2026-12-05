import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/network/api_exception.dart';
import '../../core/providers/providers.dart';
import '../../core/router/routes.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/feed_card.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/page_avatar.dart';
import '../../shared/store/store_widgets.dart';
import '../../social/posts_section.dart';
import '../../social/social_providers.dart';

class MyPagesScreen extends ConsumerWidget {
  const MyPagesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pages = ref.watch(myPagesProvider);
    final active = ref.watch(activePageProvider);
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: 'My pages',
        actions: [
          CircleIconButton(icon: LucideIcons.gitBranch, tooltip: 'Branch requests', onPressed: () => context.push(Routes.branchRequests)),
          CircleIconButton(icon: LucideIcons.plus, tooltip: 'New page', onPressed: () => context.push(Routes.newBrandPage)),
        ],
      ),
      body: GlassRefresh(
        onRefresh: () async {
          ref.invalidate(myPagesProvider);
          try {
            await ref.read(myPagesProvider.future);
          } catch (_) {}
        },
        child: AsyncView<List<BrandPage>>(
          value: pages,
          onRetry: () => ref.invalidate(myPagesProvider),
          loading: const SkeletonList(count: 3, itemHeight: 96),
          builder: (list) => list.isEmpty
              ? ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  children: [
                    EmptyState(
                      icon: LucideIcons.layoutGrid,
                      image: AppImages.emptySearch,
                      title: 'No pages yet',
                      subtitle: 'Create a public page so creators can follow you and see your opportunities.',
                      action: PrimaryButton(
                        label: 'Create page',
                        icon: LucideIcons.plus,
                        expand: false,
                        onPressed: () => context.push(Routes.newBrandPage),
                      ),
                    ),
                  ],
                )
              : ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.only(top: 8, bottom: 32),
                  children: [
                    const Padding(
                      padding: EdgeInsets.fromLTRB(4, 0, 4, 0),
                      child: SectionHeader(title: 'Active page'),
                    ),
                    const Padding(padding: EdgeInsets.symmetric(horizontal: 20), child: ActivePageSwitcher()),
                    if (postablePages(ref.watch(sessionProvider).session).firstOrNull case final pp?)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                        child: NewPostButton(source: pagePostsSource(pp.slug), asPageId: pp.id, label: 'Create post'),
                      ),
                    const Padding(
                      padding: EdgeInsets.fromLTRB(4, 16, 4, 0),
                      child: SectionHeader(title: 'Pages you manage'),
                    ),
                    for (var i = 0; i < list.length; i++)
                      StaggerIn(
                        index: i,
                        child: _ManagedPageCard(
                          page: list[i],
                          active: list[i].id == active?.id,
                          onTap: () => context.push(Routes.brandPage(list[i].id)),
                        ),
                      ),
                  ],
                ),
        ),
      ),
    );
  }
}

class _ManagedPageCard extends StatelessWidget {
  final BrandPage page;
  final bool active;
  final VoidCallback onTap;
  const _ManagedPageCard({required this.page, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return GlassCard(
      margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
      padding: const EdgeInsets.all(16),
      onTap: onTap,
      child: Row(
        children: [
          PageAvatar(
            url: page.logoUrl,
            name: page.name,
            seed: page.id,
            radius: 24,
            fallback: page.summary.avatarFallback,
            category: page.categoryKey,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(page.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleMedium),
                    ),
                    if (page.verified)
                      Padding(
                        padding: const EdgeInsets.only(left: 4),
                        child: Icon(LucideIcons.badgeCheck, size: 14, color: b.info),
                      ),
                  ],
                ),
                Text(
                  '@${page.slug} · ${compactCount(page.followersCount)} followers · ${page.campaignsCount} live',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    GlassBadge(label: page.isOwner ? 'Owner' : 'Editor', icon: page.isOwner ? LucideIcons.crown : LucideIcons.pencil),
                    if (page.accounts.length > 1) GlassBadge(label: '${page.accounts.length} brands', icon: LucideIcons.link),
                    if (active) const GlassBadge(label: 'Active', icon: LucideIcons.sparkles, rose: true),
                  ],
                ),
              ],
            ),
          ),
          Icon(LucideIcons.chevronRight, color: b.onSurfaceVariant),
        ],
      ),
    );
  }
}

class ActivePageSwitcher extends ConsumerWidget {
  final bool compact;
  const ActivePageSwitcher({super.key, this.compact = false});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pages = ref.watch(myPagesProvider).value ?? const <BrandPage>[];
    final active = ref.watch(activePageProvider);
    if (pages.isEmpty || active == null) return const SizedBox.shrink();
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return Pressable(
      key: const ValueKey('active-page-switcher'),
      onTap: () =>
          showPagePicker(context, ref, selectedId: active.id, onPicked: (p) => ref.read(activePageIdProvider.notifier).select(p.id)),
      borderRadius: BorderRadius.circular(999),
      semanticLabel: 'Active page ${active.name}. Change',
      child: GlassSurface(
        borderRadius: BorderRadius.circular(999),
        padding: EdgeInsets.symmetric(horizontal: compact ? 6 : 10, vertical: 6),
        child: Row(
          mainAxisSize: compact ? MainAxisSize.min : MainAxisSize.max,
          children: [
            PageAvatar(url: active.logoUrl, name: active.name, seed: active.id, radius: compact ? 14 : 18, category: active.categoryKey),
            const SizedBox(width: 8),
            if (compact)
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 120),
                child: Text(active.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.labelLarge),
              )
            else
              Expanded(
                child: Text(active.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
              ),
            const SizedBox(width: 4),
            Icon(LucideIcons.chevronsUpDown, size: 16, color: b.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

Future<void> showPagePicker(BuildContext context, WidgetRef ref, {String? selectedId, required ValueChanged<BrandPage> onPicked}) async {
  final pages = ref.read(myPagesProvider).value ?? const <BrandPage>[];
  final picked = await showModalBottomSheet<BrandPage>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (ctx) => _TitledSheet(
      title: 'Choose a page',
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < pages.length; i++)
            StaggerIn(
              index: i,
              child: PageAvatarTile(
                key: ValueKey('pick-${pages[i].id}'),
                page: pages[i].summary,
                onTap: () => Navigator.of(ctx).pop(pages[i]),
                trailing: GlassRadio(selected: pages[i].id == selectedId, onTap: () => Navigator.of(ctx).pop(pages[i])),
              ),
            ),
          const SizedBox(height: 8),
          TextButton.icon(
            onPressed: () {
              Navigator.of(ctx).pop();
              context.push(Routes.newBrandPage);
            },
            icon: const Icon(LucideIcons.plus),
            label: const Text('Create a new page'),
          ),
        ],
      ),
    ),
  );
  if (picked != null) onPicked(picked);
}

class EditBrandPageScreen extends ConsumerStatefulWidget {
  final String? pageId;
  const EditBrandPageScreen({super.key, this.pageId});
  @override
  ConsumerState<EditBrandPageScreen> createState() => _EditBrandPageScreenState();
}

class _EditBrandPageScreenState extends ConsumerState<EditBrandPageScreen> {
  final _name = TextEditingController();
  final _slug = TextEditingController();
  final _bio = TextEditingController();
  final _website = TextEditingController();
  final _instagram = TextEditingController();
  final _youtube = TextEditingController();
  String? _category;
  String? _nameError;
  String? _slugError;
  bool _saving = false;
  bool _filled = false;
  BrandPage? _page;

  bool get _isNew => widget.pageId == null;

  @override
  void dispose() {
    for (final c in [_name, _slug, _bio, _website, _instagram, _youtube]) {
      c.dispose();
    }
    super.dispose();
  }

  void _fill(BrandPage p) {
    if (_filled) return;
    _filled = true;
    _page = p;
    _name.text = p.name;
    _slug.text = p.slug;
    _bio.text = p.bio ?? '';
    _website.text = p.website ?? '';
    _instagram.text = p.socials.instagram ?? '';
    _youtube.text = p.socials.youtube ?? '';
    _category = p.categoryKey.isEmpty ? null : p.categoryKey;
  }

  String? _blank(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();

  Future<void> _save() async {
    final name = _name.text.trim();
    final slug = _slug.text.trim().toLowerCase();
    setState(() {
      _nameError = name.length < 2 ? 'Use at least 2 characters' : null;
      _slugError = slug.isEmpty || RegExp(r'^[a-z0-9-]{3,60}$').hasMatch(slug) ? null : 'Use 3-60 lowercase letters, numbers or dashes';
    });
    if (_nameError != null || _slugError != null) return;
    if (_category == null) {
      showSnack(context, 'Pick a category');
      return;
    }
    setState(() => _saving = true);
    final socials = PageSocials(instagram: _blank(_instagram), youtube: _blank(_youtube));
    final repo = ref.read(brandPagesRepositoryProvider);
    try {
      if (_isNew) {
        final p = await repo.create(
          PageDraft(
            name: name,
            slug: slug.isEmpty ? null : slug,
            categoryKey: _category!,
            bio: _blank(_bio),
            website: _blank(_website),
            socials: socials,
          ),
        );
        ref.read(activePageIdProvider.notifier).select(p.id);
      } else {
        await repo.update(widget.pageId!, {
          'name': name,
          if (slug.isNotEmpty) 'slug': slug,
          'categoryKey': _category,
          'bio': _blank(_bio),
          'website': _blank(_website),
          'socials': socials.toJson(),
        });
        ref.invalidate(managedPageProvider(widget.pageId!));
      }
      ref.invalidate(myPagesProvider);
      if (!mounted) return;
      showSuccess(context, _isNew ? 'Page created' : 'Page saved');
      context.pop();
    } catch (e) {
      if (!mounted) return;
      if (e is ApiException && e.code == 'SLUG_TAKEN') {
        setState(() => _slugError = 'That link is taken');
      } else if (e is ApiException && e.code == 'NAME_RESERVED') {
        setState(() => _nameError = 'That name belongs to a master page. Ask to join it as a branch instead.');
      } else if (!await maybePaywall(context, e)) {
        if (mounted) showError(context, e);
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_isNew) {
      final async = ref.watch(managedPageProvider(widget.pageId!));
      if (async.hasValue) _fill(async.requireValue);
      if (!async.hasValue) {
        return GradientScaffold(
          appBar: const VelvetAppBar(title: 'Edit page'),
          body: AsyncView<BrandPage>(
            value: async,
            onRetry: () => ref.invalidate(managedPageProvider(widget.pageId!)),
            loading: const SkeletonList(count: 4, itemHeight: 64),
            builder: (_) => const SizedBox.shrink(),
          ),
        );
      }
      _page = async.requireValue;
    }
    final categories = ref.watch(lookupsProvider).value?.categories ?? const <CategoryOption>[];
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GradientScaffold(
      appBar: VelvetAppBar(
        title: _isNew ? 'New page' : 'Edit page',
        actions: [
          if (!_isNew && _page != null)
            CircleIconButton(icon: LucideIcons.eye, tooltip: 'Preview', onPressed: () => _preview(context, _page!)),
          if (!_isNew && widget.pageId != null)
            CircleIconButton(icon: LucideIcons.chartColumn, tooltip: 'Analytics', onPressed: () => context.push(Routes.brandPageAnalytics(widget.pageId!))),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          ...StaggerIn.list([
            PillInput(
              key: const ValueKey('page-name'),
              controller: _name,
              label: 'Page name',
              leadingIcon: LucideIcons.store,
              errorText: _nameError,
            ),
            const SizedBox(height: 12),
            PillInput(
              key: const ValueKey('page-slug'),
              controller: _slug,
              label: 'Page link',
              hint: 'auto from name',
              prefixText: '@',
              leadingIcon: LucideIcons.link,
              errorText: _slugError,
            ),
            const SizedBox(height: 16),
            Text('Category', style: tt.titleSmall),
            const SizedBox(height: 8),
            FilterPills<String>(
              padding: EdgeInsets.zero,
              options: [for (final c in categories) (c.key, '${c.emoji} ${c.label}'.trim())],
              isSelected: (k) => _category == k,
              onTap: (k) => setState(() => _category = k),
            ),
            const SizedBox(height: 16),
            PillInput(controller: _bio, label: 'Bio', maxLines: 4, maxLength: 1000, leadingIcon: LucideIcons.feather),
            const SizedBox(height: 12),
            PillInput(
              controller: _website,
              label: 'Website',
              hint: 'https://',
              keyboardType: TextInputType.url,
              leadingIcon: LucideIcons.globe,
            ),
            const SizedBox(height: 12),
            PillInput(controller: _instagram, label: 'Instagram', hint: '@handle', leadingIcon: LucideIcons.camera),
            const SizedBox(height: 12),
            PillInput(controller: _youtube, label: 'YouTube', hint: '@channel', leadingIcon: LucideIcons.play),
            const SizedBox(height: 20),
            PillButton(
              key: const ValueKey('page-save'),
              label: _isNew ? 'Create page' : 'Save changes',
              trailingIcon: _isNew ? LucideIcons.sparkles : LucideIcons.check,
              loading: _saving,
              onPressed: _save,
            ),
          ]),
          if (!_isNew && _page != null) ...[
            const SizedBox(height: 24),
            Row(
              children: [
                Expanded(child: Text('Managed by', style: tt.titleMedium)),
                if (_page!.isOwner)
                  TextButton.icon(
                    key: const ValueKey('link-account'),
                    onPressed: () => _link(context),
                    icon: const Icon(LucideIcons.link),
                    label: const Text('Link brand'),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            PillButton(
              key: const ValueKey('boost-page'),
              label: 'Boost this page',
              secondary: true,
              trailingIcon: LucideIcons.rocket,
              onPressed: () => context.push(Routes.newBoost(kind: 'page_boost', targetId: _page!.id, name: _page!.name)),
            ),
            if (_page!.isOwner && _page!.kind == 'independent') ...[
              const SizedBox(height: 8),
              PillButton(
                key: const ValueKey('request-branch'),
                label: 'Request branch page',
                secondary: true,
                trailingIcon: LucideIcons.gitBranch,
                onPressed: () => showRequestBranchSheet(context, pageId: _page!.id),
              ),
            ],
            if (_page!.isBranch && _page!.parent != null) ...[
              const SizedBox(height: 8),
              GlassBadge(label: 'Branch of ${_page!.parent!.name}', icon: LucideIcons.gitBranch),
            ],
            const SizedBox(height: 8),
            for (final a in _page!.accounts)
              GlassCard(
                margin: const EdgeInsets.symmetric(vertical: 4),
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    PageAvatar(url: a.logoUrl, name: a.name, seed: a.brandId, radius: 20, category: ''),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(a.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                          Text(a.isOwner ? 'Owner' : 'Editor', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
                        ],
                      ),
                    ),
                    if (_page!.isOwner && _page!.accounts.length > 1)
                      CircleIconButton(icon: LucideIcons.unlink, tooltip: 'Remove ${a.name}', size: 40, onPressed: () => _unlink(a)),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }

  void _preview(BuildContext context, BrandPage p) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _TitledSheet(
        title: 'How creators see it',
        child: PageAvatarTile(page: p.summary, trailing: const SizedBox.shrink()),
      ),
    );
  }

  Future<void> _link(BuildContext context) async {
    final res = await showModalBottomSheet<(String, String)>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const LinkAccountSheet(),
    );
    if (res == null || !mounted) return;
    try {
      final p = await ref.read(brandPagesRepositoryProvider).linkAccount(widget.pageId!, brandId: res.$1, role: res.$2);
      ref.invalidate(managedPageProvider(widget.pageId!));
      ref.invalidate(myPagesProvider);
      if (!mounted) return;
      setState(() => _page = p);
      showSuccess(this.context, 'Brand linked');
    } catch (e) {
      if (mounted) showError(this.context, e);
    }
  }

  Future<void> _unlink(PageAccount a) async {
    try {
      final p = await ref.read(brandPagesRepositoryProvider).unlinkAccount(widget.pageId!, a.brandId);
      ref.invalidate(managedPageProvider(widget.pageId!));
      ref.invalidate(myPagesProvider);
      if (mounted) setState(() => _page = p);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }
}

class _TitledSheet extends StatelessWidget {
  final String title;
  final Widget child;
  const _TitledSheet({required this.title, required this.child});

  @override
  Widget build(BuildContext context) => VelvetSheet(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(title, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 12),
        child,
      ],
    ),
  );
}

class LinkAccountSheet extends StatefulWidget {
  const LinkAccountSheet({super.key});
  @override
  State<LinkAccountSheet> createState() => _LinkAccountSheetState();
}

class _LinkAccountSheetState extends State<LinkAccountSheet> {
  final _id = TextEditingController();
  String _role = 'editor';
  String? _error;

  @override
  void dispose() {
    _id.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    return _TitledSheet(
      title: 'Link another brand account',
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Ask the other brand for their account ID from their Brand settings. They will be able to manage this page.',
            style: TextStyle(color: b.onSurfaceVariant),
          ),
          const SizedBox(height: 12),
          PillInput(
            key: const ValueKey('link-brand-id'),
            controller: _id,
            label: 'Brand account ID',
            leadingIcon: LucideIcons.store,
            errorText: _error,
          ),
          const SizedBox(height: 12),
          SegmentedPills<String>(
            segments: const [('editor', 'Editor'), ('owner', 'Owner')],
            value: _role,
            onChanged: (r) => setState(() => _role = r),
          ),
          const SizedBox(height: 16),
          PillButton(
            key: const ValueKey('link-submit'),
            label: 'Link brand',
            trailingIcon: LucideIcons.link,
            onPressed: () {
              final id = _id.text.trim();
              if (id.isEmpty) {
                setState(() => _error = 'Enter a brand account ID');
                return;
              }
              Navigator.of(context).pop((id, _role));
            },
          ),
        ],
      ),
    );
  }
}

class PagePickerField extends ConsumerWidget {
  final String? selectedId;
  final ValueChanged<String> onChanged;
  const PagePickerField({super.key, this.selectedId, required this.onChanged});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pages = ref.watch(myPagesProvider).value ?? const <BrandPage>[];
    final fallback = ref.watch(activePageProvider);
    final current = pages.where((p) => p.id == selectedId).firstOrNull ?? fallback;
    if (current == null) return const SizedBox.shrink();
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return GlassCard(
      key: const ValueKey('page-picker'),
      padding: const EdgeInsets.all(12),
      onTap: () => showPagePicker(context, ref, selectedId: current.id, onPicked: (p) => onChanged(p.id)),
      child: Row(
        children: [
          PageAvatar(url: current.logoUrl, name: current.name, seed: current.id, radius: 20, category: current.categoryKey),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(current.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
                Text('@${current.slug}', style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
              ],
            ),
          ),
          Icon(LucideIcons.chevronsUpDown, color: b.onSurfaceVariant),
        ],
      ),
    );
  }
}

Future<void> showRequestBranchSheet(BuildContext context, {required String pageId}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  backgroundColor: Colors.transparent,
  builder: (_) => RequestBranchSheet(pageId: pageId),
);

class RequestBranchSheet extends ConsumerStatefulWidget {
  final String pageId;
  const RequestBranchSheet({super.key, required this.pageId});

  @override
  ConsumerState<RequestBranchSheet> createState() => _RequestBranchSheetState();
}

class _RequestBranchSheetState extends ConsumerState<RequestBranchSheet> {
  final _q = TextEditingController();
  final _msg = TextEditingController();
  List<PageSummary> _masters = const [];
  PageSummary? _picked;
  bool _searching = false;
  bool _busy = false;
  bool _sent = false;

  @override
  void dispose() {
    _q.dispose();
    _msg.dispose();
    super.dispose();
  }

  Future<void> _search(String v) async {
    if (v.trim().length < 2) return;
    setState(() => _searching = true);
    try {
      final r = await ref.read(feedRepositoryProvider).search(v.trim(), type: 'pages', limit: 20);
      if (mounted) setState(() => _masters = r.pages.where((p) => p.isMaster).toList());
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _searching = false);
    }
  }

  Future<void> _submit() async {
    if (_picked == null || _busy) return;
    setState(() => _busy = true);
    try {
      await ref
          .read(trustRepositoryProvider)
          .requestBranch(widget.pageId, masterPageId: _picked!.id, message: _msg.text.trim().isEmpty ? null : _msg.text.trim());
      ref.invalidate(branchRequestsProvider);
      if (mounted) setState(() => _sent = true);
    } catch (e) {
      if (!mounted) return;
      if (!await maybePaywall(context, e) && mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    return _TitledSheet(
      title: _sent ? 'Request sent' : 'Request branch page',
      child: AnimatedSwitcher(
        duration: VelvetMotion.enterLarge,
        child: _sent
            ? Column(
                key: const ValueKey('branch-sent'),
                mainAxisSize: MainAxisSize.min,
                children: [
                  PopIn(child: DrawCheck(size: 64, color: b.success)),
                  const SizedBox(height: 8),
                  Text(
                    'The Velvet Pitch team reviews branch requests. You will get a notification.',
                    textAlign: TextAlign.center,
                    style: tt.bodyMedium,
                  ),
                  const SizedBox(height: 12),
                  PillButton(label: 'Done', trailingIcon: LucideIcons.check, onPressed: () => Navigator.of(context).pop()),
                ],
              )
            : Column(
                key: const ValueKey('branch-form'),
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Join a master page as one of its branches.', style: tt.bodyMedium?.copyWith(color: b.onSurfaceVariant)),
                  const SizedBox(height: 8),
                  PillInput(
                    key: const ValueKey('master-search'),
                    controller: _q,
                    hint: 'Search master pages',
                    leadingIcon: LucideIcons.search,
                    textInputAction: TextInputAction.search,
                    onSubmitted: _search,
                    trailingIcon: LucideIcons.arrowRight,
                    onTrailing: () => _search(_q.text),
                  ),
                  const SizedBox(height: 8),
                  if (_searching) const Padding(padding: EdgeInsets.all(8), child: ShimmerSkeleton(height: 56)),
                  for (final m in _masters)
                    PageAvatarTile(
                      key: ValueKey('master-${m.id}'),
                      page: m,
                      onTap: () => setState(() => _picked = m),
                      trailing: GlassRadio(selected: _picked?.id == m.id, onTap: () => setState(() => _picked = m)),
                    ),
                  const SizedBox(height: 8),
                  PillInput(controller: _msg, hint: 'Message for the reviewers (optional)', maxLines: 3, maxLength: 500),
                  const SizedBox(height: 8),
                  PillButton(
                    key: const ValueKey('branch-submit'),
                    label: 'Send request',
                    trailingIcon: LucideIcons.send,
                    loading: _busy,
                    onPressed: _picked == null ? null : _submit,
                  ),
                ],
              ),
      ),
    );
  }
}

class BranchRequestsScreen extends ConsumerWidget {
  const BranchRequestsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(branchRequestsProvider);
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Branch requests'),
      body: GlassRefresh(
        onRefresh: () async {
          ref.invalidate(branchRequestsProvider);
          try {
            await ref.read(branchRequestsProvider.future);
          } catch (_) {}
        },
        child: AsyncView<List<BranchRequest>>(
          value: list,
          onRetry: () => ref.invalidate(branchRequestsProvider),
          loading: const SkeletonList(count: 3, itemHeight: 88),
          builder: (items) => items.isEmpty
              ? ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  children: const [
                    EmptyState(
                      icon: LucideIcons.gitBranch,
                      title: 'No branch requests',
                      subtitle: 'Ask to join a master page from a page you own.',
                    ),
                  ],
                )
              : ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.only(top: 8, bottom: 32),
                  children: [
                    for (var i = 0; i < items.length; i++)
                      StaggerIn(
                        index: i,
                        child: _RequestTile(r: items[i]),
                      ),
                  ],
                ),
        ),
      ),
    );
  }
}

class _RequestTile extends StatelessWidget {
  final BranchRequest r;
  const _RequestTile({required this.r});

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final (label, icon) = switch (r.status) {
      'approved' => ('Approved', LucideIcons.checkCircle2),
      'rejected' => ('Declined', LucideIcons.xCircle),
      _ => ('Waiting for review', LucideIcons.hourglass),
    };
    return GlassCard(
      margin: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              PageAvatar(
                url: r.page.logoUrl,
                name: r.page.name,
                seed: r.page.id,
                radius: 18,
                fallback: r.page.avatarFallback,
                category: r.page.categoryKey,
              ),
              const SizedBox(width: 6),
              Icon(LucideIcons.arrowRight, size: 16, color: b.onSurfaceVariant),
              const SizedBox(width: 6),
              PageAvatar(
                url: r.master.logoUrl,
                name: r.master.name,
                seed: r.master.id,
                radius: 18,
                fallback: r.master.avatarFallback,
                category: r.master.categoryKey,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text('${r.page.name} → ${r.master.name}', maxLines: 2, overflow: TextOverflow.ellipsis, style: tt.titleSmall),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              GlassBadge(label: label, icon: icon, rose: r.isPending),
              const Spacer(),
              Text(fmtAgo(r.createdAt), style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant)),
            ],
          ),
          if (r.reason != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(r.reason!, style: tt.bodySmall),
            ),
        ],
      ),
    );
  }
}
