import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/uploads/upload_helper.dart';
import '../../shared/assets/app_images.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/async_view.dart';
import '../../shared/widgets/velvet/velvet.dart';

class EditProfileScreen extends ConsumerWidget {
  const EditProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return GradientScaffold(
      appBar: const VelvetAppBar(title: 'Edit profile'),
      body: AsyncView<CreatorProfile>(
        value: ref.watch(creatorProfileProvider),
        onRetry: () => ref.invalidate(creatorProfileProvider),
        builder: (c) => _EditProfileForm(creator: c),
      ),
    );
  }
}

class _EditProfileForm extends ConsumerStatefulWidget {
  final CreatorProfile creator;
  const _EditProfileForm({required this.creator});
  @override
  ConsumerState<_EditProfileForm> createState() => _EditProfileFormState();
}

class _EditProfileFormState extends ConsumerState<_EditProfileForm> {
  late final _name = TextEditingController(text: widget.creator.name);
  late final _bio = TextEditingController(text: widget.creator.bio ?? '');
  late final _city = TextEditingController(text: widget.creator.city);
  late final _rate = TextEditingController(text: widget.creator.ratePaise == null ? '' : '${(widget.creator.ratePaise! / 100).round()}');
  late String _category = widget.creator.category;
  late final Set<String> _languages = {...widget.creator.languages};

  String? _avatarKey;
  Uint8List? _avatarBytes;
  bool _uploading = false;
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _bio.dispose();
    _city.dispose();
    _rate.dispose();
    super.dispose();
  }

  Future<void> _changeAvatar() async {
    setState(() => _uploading = true);
    try {
      final f = await chooseAndUpload(context, ref, purpose: UploadPurpose.avatar);
      if (f != null && mounted) {
        setState(() {
          _avatarKey = f.key;
          _avatarBytes = f.bytes;
        });
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _save(Lookups? lookups) async {
    final name = _name.text.trim();
    if (name.isEmpty) {
      showSnack(context, 'Name is required');
      return;
    }
    final rupees = int.tryParse(_rate.text.trim());
    final city = _city.text.trim();
    String? state;
    for (final o in lookups?.cities ?? const <CityOption>[]) {
      if (o.name.toLowerCase() == city.toLowerCase()) {
        state = o.state;
        break;
      }
    }
    setState(() => _saving = true);
    try {
      await ref
          .read(creatorProfileRepositoryProvider)
          .update(
            CreatorProfilePatch(
              name: name,
              bio: _bio.text.trim(),
              category: _category.isEmpty ? null : _category,
              city: city.isEmpty ? null : city,
              state: state,
              languages: _languages.toList(),
              ratePaise: rupees == null ? null : rupees * 100,
              avatarKey: _avatarKey,
            ),
          );
      ref.invalidate(creatorProfileProvider);
      await ref.read(sessionProvider.notifier).refreshMe();
      if (!mounted) return;
      showSuccess(context, 'Profile updated');
      context.pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final b = context.velvet;
    final lookups = ref.watch(lookupsProvider).value;
    final categories = lookups?.categories ?? const <CategoryOption>[];
    final languages = lookups?.languages ?? const <LanguageOption>[];
    bool isCategory(CategoryOption o) => o.key.toLowerCase() == _category.toLowerCase() || o.label.toLowerCase() == _category.toLowerCase();

    return Scaffold(
      backgroundColor: Colors.transparent,
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          Center(
            child: GestureDetector(
              onTap: _uploading ? null : _changeAvatar,
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  ClipOval(
                    child: SizedBox(
                      width: 96,
                      height: 96,
                      child: _avatarBytes != null
                          ? Image.memory(_avatarBytes!, fit: BoxFit.cover, alignment: Alignment.topCenter)
                          : VelvetImage(
                              url: widget.creator.avatarUrl,
                              fallback: AppImages.avatarCreatorDefault,
                              alignment: Alignment.topCenter,
                            ),
                    ),
                  ),
                  if (_uploading)
                    const Positioned.fill(
                      child: DecoratedBox(
                        decoration: BoxDecoration(color: Colors.black38, shape: BoxShape.circle),
                        child: Center(child: LoadingDots(size: 5)),
                      ),
                    ),
                  Positioned(
                    right: -4,
                    bottom: -4,
                    child: CircleIconButton(
                      icon: LucideIcons.camera,
                      ink: true,
                      size: 36,
                      iconSize: 16,
                      tooltip: 'Change photo',
                      onPressed: _uploading ? null : _changeAvatar,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 24),
          PillInput(controller: _name, label: 'Full name', leadingIcon: LucideIcons.user, textCapitalization: TextCapitalization.words),
          const SizedBox(height: 12),
          PillInput(controller: _bio, label: 'Bio', maxLines: 3, maxLength: 280, textCapitalization: TextCapitalization.sentences),
          const SizedBox(height: 12),
          PillInput(controller: _city, label: 'City', leadingIcon: LucideIcons.mapPin, textCapitalization: TextCapitalization.words),
          const SizedBox(height: 12),
          PillInput(
            controller: _rate,
            label: 'Base rate per collab',
            prefixText: '₹ ',
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          ),
          const SizedBox(height: 20),
          Text('Category', style: tt.titleLarge),
          const SizedBox(height: 8),
          if (categories.isEmpty)
            Text(_category.isEmpty ? '—' : _category, style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))
          else
            FilterPills<CategoryOption>(
              padding: EdgeInsets.zero,
              options: [for (final o in categories) (o, o.emoji.isEmpty ? o.label : '${o.emoji} ${o.label}')],
              isSelected: isCategory,
              onTap: (o) => setState(() => _category = o.key),
            ),
          const SizedBox(height: 20),
          Text('Languages', style: tt.titleLarge),
          const SizedBox(height: 8),
          if (languages.isEmpty)
            Text(_languages.isEmpty ? '—' : _languages.join(', '), style: tt.bodySmall?.copyWith(color: b.onSurfaceVariant))
          else
            FilterPills<String>(
              padding: EdgeInsets.zero,
              options: [for (final l in languages) (l.code, l.label)],
              isSelected: _languages.contains,
              onTap: (code) => setState(() {
                if (!_languages.remove(code)) _languages.add(code);
              }),
            ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
          child: PillButton(
            label: 'Save changes',
            trailingIcon: LucideIcons.check,
            loading: _saving,
            onPressed: _saving || _uploading ? null : () => _save(lookups),
          ),
        ),
      ),
    );
  }
}
