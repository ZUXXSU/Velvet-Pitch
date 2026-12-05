import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/models/models.dart';
import '../../core/providers/providers.dart';
import '../../core/uploads/upload_helper.dart';
import '../../shared/theme/velvet_tokens.dart';
import '../../shared/util/feedback.dart';
import '../../shared/widgets/velvet/velvet.dart';
import '../../shared/widgets/common.dart';

class AddPortfolioSheet extends ConsumerStatefulWidget {
  final PortfolioItem? editing;
  const AddPortfolioSheet({super.key, this.editing});

  static Future<bool?> show(BuildContext c, {PortfolioItem? editing}) => showModalBottomSheet<bool>(
    context: c,
    backgroundColor: Colors.transparent,
    isScrollControlled: true,
    builder: (_) => AddPortfolioSheet(editing: editing),
  );

  @override
  ConsumerState<AddPortfolioSheet> createState() => _AddPortfolioSheetState();
}

class _AddPortfolioSheetState extends ConsumerState<AddPortfolioSheet> {
  late final _brand = TextEditingController(text: widget.editing?.brandName);
  late final _title = TextEditingController(text: widget.editing?.title);
  late final _link = TextEditingController(text: widget.editing?.link);
  late String _type = widget.editing?.type ?? 'reel';
  UploadedFile? _cover;
  bool _uploading = false;
  bool _saving = false;
  String? _error;

  static const _types = [('reel', 'Reel'), ('post', 'Post'), ('video', 'Video'), ('story', 'Story'), ('mixed', 'Mixed')];

  @override
  void dispose() {
    _brand.dispose();
    _title.dispose();
    _link.dispose();
    super.dispose();
  }

  Future<void> _pickCover() async {
    setState(() => _uploading = true);
    final f = await chooseAndUpload(context, ref, purpose: UploadPurpose.portfolioCover);
    if (mounted) {
      setState(() {
        _uploading = false;
        if (f != null) _cover = f;
      });
    }
  }

  Future<void> _save() async {
    final link = _link.text.trim();
    if (_brand.text.trim().isEmpty || _title.text.trim().isEmpty || link.isEmpty) {
      setState(() => _error = 'Brand, title and link are required.');
      return;
    }
    if (!(Uri.tryParse(link)?.hasScheme ?? false)) {
      setState(() => _error = 'Enter a full link starting with https://');
      return;
    }
    setState(() {
      _error = null;
      _saving = true;
    });
    final draft = PortfolioDraft(brandName: _brand.text.trim(), title: _title.text.trim(), type: _type, link: link, coverKey: _cover?.key);
    try {
      final repo = ref.read(portfolioRepositoryProvider);
      if (widget.editing == null) {
        await repo.add(draft);
      } else {
        await repo.update(widget.editing!.id, draft);
      }
      ref.invalidate(portfolioProvider);
      ref.invalidate(creatorProfileProvider);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() => _saving = false);
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    return VelvetSheet(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(widget.editing == null ? 'Add portfolio item' : 'Edit portfolio item', style: tt.headlineSmall),
          const SizedBox(height: 16),
          PillInput(controller: _brand, hint: 'Brand name', leadingIcon: LucideIcons.store, textCapitalization: TextCapitalization.words),
          const SizedBox(height: 10),
          PillInput(controller: _title, hint: 'Title', leadingIcon: LucideIcons.fileText, textCapitalization: TextCapitalization.sentences),
          const SizedBox(height: 10),
          PillInput(controller: _link, hint: 'Link to the post', leadingIcon: LucideIcons.link, keyboardType: TextInputType.url),
          const SizedBox(height: 12),
          FilterPills<String>(
            padding: EdgeInsets.zero,
            options: _types,
            isSelected: (t) => t == _type,
            onTap: (t) => setState(() => _type = t),
          ),
          const SizedBox(height: 12),
          GlassCard(
            padding: const EdgeInsets.all(12),
            blur: false,
            color: b.surfaceMuted,
            onTap: _uploading ? null : _pickCover,
            child: Row(
              children: [
                if (_cover != null)
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: Image.memory(_cover!.bytes, width: 48, height: 48, fit: BoxFit.cover),
                  )
                else
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(color: b.surfaceSolid, shape: BoxShape.circle),
                    child: _uploading
                        ? const Padding(padding: EdgeInsets.all(14), child: LoadingDots())
                        : Icon(LucideIcons.imagePlus, color: b.onSurface),
                  ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(_cover == null ? 'Add a cover image (optional)' : _cover!.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                ),
              ],
            ),
          ),
          if (_error != null) ...[const SizedBox(height: 10), Text(_error!, style: TextStyle(color: b.live))],
          const SizedBox(height: 16),
          PillButton(
            label: widget.editing == null ? 'Add to portfolio' : 'Save changes',
            trailingIcon: LucideIcons.check,
            loading: _saving,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}
